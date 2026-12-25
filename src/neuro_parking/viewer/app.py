"""The interactive viewer: watch the population learn, watch a champion, or park next to it.

Author: Kamal Sroor (https://github.com/kamalsroor1)
"""

from __future__ import annotations

import time

import numpy as np
from panda3d.core import NodePath

from ..levels import LEVELS, Level
from ..network import Population, explain
from ..simulation import DT, INPUT_NAMES, LAYERS, SENSOR_ANGLES, SENSOR_RANGE, Cars, Rollout
from ..training import TRIES, Trainer
from . import scenery
from .meshes import Mesh, box, car_mesh, cone
from .panel import HIGHLIGHT, NEGATIVE, POSITIVE, Panel, PanelState
from .stage import Stage

SPEEDS = (0.25, 0.5, 1, 2, 4, 8)
CAMERAS = ("angle", "top", "chase")
OUTPUTS = (("Steering", "right", "left"), ("Pedal", "forward", "reverse"))
REST = 1.8  # seconds a finished car stays on screen
HELP = "1 Train  2 Demo  3 Park  N/P Level  C Camera  +/- Speed  Space Pause  R Restart"


class Viewer(Stage):
    """Window and game loop."""

    def __init__(
        self,
        champions: dict[str, np.ndarray],
        mode: str = "train",
        level: str | None = None,
        seed: int | None = None,
        **window,
    ):
        super().__init__("Neuroevolution Parking", **window)
        self.champions = champions
        self.trainer = Trainer(seed if seed is not None else int(time.time()))
        self.rng = np.random.default_rng(self.trainer.seed)
        self.speed, self.paused, self.camera_mode = 1.0, False, "angle"
        self.browse = level or next(iter(LEVELS))
        self.rollout: Rollout | None = None
        self.solo: Cars | None = None
        self.player: Cars | None = None
        self.message = ""
        self.tries, self.accuracies = 0, []
        self._built, self._clock, self._panel_age = "", 0.0, 1.0
        self._last_camera = ""
        self._baseline = np.full(len(INPUT_NAMES), 0.5)
        self._side = Panel(self.PANEL, self.size[1])
        self._keys: dict[str, bool] = {}
        self._make_cars()
        for key, action, args in (
            ("1", self.set_mode, ["train"]), ("2", self.set_mode, ["demo"]), ("3", self.set_mode, ["park"]),
            ("n", self.change_level, [1]), ("p", self.change_level, [-1]), ("c", self.next_camera, []),
            ("+", self.change_speed, [1]), ("=", self.change_speed, [1]), ("-", self.change_speed, [-1]),
            ("space", self.toggle_pause, []), ("r", self.begin, []), ("escape", self.userExit, []),
        ):  # fmt: skip
            self.accept(key, action, args)
        for key in ("arrow_up", "arrow_down", "arrow_left", "arrow_right"):
            self.accept(key, self._keys.__setitem__, [key, True])
            self.accept(f"{key}-up", self._keys.__setitem__, [key, False])
        self.set_mode(mode)

    # ----- Scene objects -----

    def _make_cars(self) -> None:
        self.ghosts: list[NodePath] = []
        first = self.attach(car_mesh("#ffffff", detailed=False), self.render)
        for _ in range(self.trainer.size * TRIES):
            node = first.copyTo(self.render)
            self.make_ghost(node, 0.1)
            self.ghosts.append(node)
        first.removeNode()
        self.team = [self.attach(car_mesh(HIGHLIGHT), self.render, gloss=1.0) for _ in range(self.trainer.exam_cars)]
        self.human = self.attach(car_mesh("#e02f2f"), self.render, gloss=1.0)
        for node in (*self.team, self.human):
            node.setBin("fixed", 20)  # drawn after the ghosts, so they never cover it
        self.rays, self.tips = [], []
        for _ in SENSOR_ANGLES:
            ray = self.attach(Mesh().add(box(1, 0.05, 0.02, 0.5), "#ffffff"), self.render, unlit=True)
            self.make_ghost(ray, 0.85)
            self.rays.append(ray)
            self.tips.append(self.attach(Mesh().add(cone(0.1, 0.1, 0.04), "#ffffff"), self.render, unlit=True))

    @staticmethod
    def _place(node: NodePath, cars: Cars, i: int) -> None:
        node.setPos(float(cars.x[i]), -float(cars.y[i]), 0.02)
        node.setH(-float(np.degrees(cars.angle[i])))
        node.show()

    # ----- Modes and controls -----

    @property
    def level(self) -> Level:
        """The level on screen."""
        return self.rollout.level if self.mode == "train" else LEVELS[self.browse]

    def genome(self) -> np.ndarray:
        """The best brain for the level: trained in this session, or a saved one."""
        return self.trainer.champions.get(self.browse, self.champions.get(self.browse, self.trainer.champion))

    def set_mode(self, mode: str) -> None:
        self.mode = mode
        self.begin()

    def change_level(self, step: int) -> None:
        if self.mode != "train":
            keys = list(LEVELS)
            self.browse = keys[(keys.index(self.browse) + step) % len(keys)]
            self.begin()

    def change_speed(self, step: int) -> None:
        self.speed = SPEEDS[int(np.clip(SPEEDS.index(self.speed) + step, 0, len(SPEEDS) - 1))]

    def next_camera(self) -> None:
        self.camera_mode = CAMERAS[(CAMERAS.index(self.camera_mode) + 1) % len(CAMERAS)]

    def toggle_pause(self) -> None:
        self.paused = not self.paused

    def begin(self) -> None:
        """Begin the current mode again."""
        self.message = ""
        self.player = None
        if self.mode == "train":
            if self.trainer.level is None:  # graduated: start over with new brains
                self.trainer = Trainer(self.trainer.seed + 1)
            if self.rollout is None or self.rollout.done:
                self.rollout, self.examining = self.trainer.new_round(), False
        else:
            self.tries, self.accuracies = 0, []
            self._next_try()
        if self.level.key != self._built:
            scenery.build(self, self.level)
            self._built = self.level.key

    def _next_try(self) -> None:
        level = LEVELS[self.browse]
        start = level.sample(self.rng, 1)
        self.solo = Cars(level, start)
        self.brain = Population(self.genome(), LAYERS)
        self.player = Cars(level, start) if self.mode == "park" else None
        self.tries += 1
        self._rest = 0.0

    # ----- Simulation -----

    def _step_training(self) -> None:
        self.rollout.step()
        if not self.rollout.done:
            return
        if self.examining:
            passed = self.trainer.finish_exam(self.rollout)
            parked, name = self.trainer.history[-1].exam_parked, self.rollout.level.name
            total = self.trainer.exam_cars
            self.message = f"Passed the {name} exam" if passed else f"Exam: {parked} of {total}, back to training"
            if self.trainer.level is None:
                self.browse = self.rollout.level.key
                self.set_mode("demo")
                return
        else:
            report = self.trainer.finish_round(self.rollout)
            if self.trainer.ready_for_exam(report):
                self.rollout, self.examining = self.trainer.new_exam(self.rollout.level), True
                self.message = f"Exam: one brain, {self.trainer.exam_cars} new starts"
                return
        self.rollout, self.examining = self.trainer.new_round(), False
        if self.level.key != self._built:
            scenery.build(self, self.level)
            self._built = self.level.key

    @staticmethod
    def _drive(cars: Cars, steer: np.ndarray, pedal: np.ndarray) -> None:
        """Step a single car and end its run if it hits something."""
        who = np.array([0])
        cars.step(who, steer, pedal)
        if cars.alive[0] and cars.hits(who)[0]:
            cars.alive[0], cars.crashed[0] = False, True

    def _step_solo(self) -> None:
        solo, player = self.solo, self.player
        if player is not None:
            held = {k: float(self._keys.get(k, False)) for k in ("arrow_up", "arrow_down", "arrow_left", "arrow_right")}
            if player.time[0] == 0 and not (held["arrow_up"] or held["arrow_down"]):
                return  # both cars wait for the player to move
            if player.alive[0]:
                steer = np.array([held["arrow_right"] - held["arrow_left"]])
                self._drive(player, steer, np.array([held["arrow_up"] - held["arrow_down"]]))
                if player.parked[0]:
                    self.message = f"Parked: {player.accuracy[0]:.0%} accurate in {player.time[0]:.1f} s. R to retry"
                elif player.crashed[0]:
                    self.message = "Crashed. Press R to try again"
        if solo.alive[0]:
            self._drive(solo, *self.brain.think(solo.sense()).T)
            if solo.idle(np.array([0]))[0] or solo.time[0] > solo.level.time:
                solo.alive[0] = False
            if solo.parked[0]:
                self.accuracies.append(float(solo.accuracy[0]))
        elif player is None:
            self._rest += DT
            if self._rest > REST:
                self._next_try()

    def advance(self, dt: float) -> None:
        """Move the simulation forward by ``dt`` seconds of screen time."""
        if self.paused:
            return
        self._clock += dt * (1 if self.mode == "park" else self.speed)
        deadline = time.perf_counter() + 0.04
        while self._clock >= DT:
            self._clock -= DT
            if self.mode == "train":
                self._step_training()
            else:
                self._step_solo()
            if time.perf_counter() > deadline:  # slow computer: run slower instead of freezing
                self._clock = 0.0

    # ----- Drawing -----

    def _leader(self) -> tuple[Cars, int, np.ndarray]:
        """The car whose thoughts are on the panel, and its genome."""
        if self.mode != "train":
            return self.solo, 0, self.genome()
        cars = self.rollout.cars
        i = int(np.where(cars.alive, cars.miss(), 1e6).argmin()) if cars.alive.any() else 0
        if self.examining:
            return cars, i, self.trainer.champion
        return cars, i, self.trainer.evolution.genomes[self.rollout.owner[i]]

    def draw(self, dt: float, ease: float | None = None) -> None:
        """Update every node, the camera and the side panel."""
        cars, lead, genome = self._leader()
        for node in (*self.ghosts, *self.team, self.human):
            node.hide()
        if self.mode == "train" and self.examining:
            for i in range(len(cars)):
                self._place(self.team[i], cars, i)
        else:
            if self.mode == "train":
                for i in np.flatnonzero(cars.alive | cars.parked):
                    if i != lead:
                        self._place(self.ghosts[i], cars, i)
            self._place(self.team[0], cars, lead)
        if self.player is not None:
            self._place(self.human, self.player, 0)
        self._ghost_rival(self.player is not None)

        inputs = cars.sense(np.array([lead]))[0]
        influence = explain(genome, LAYERS, inputs, self._baseline)
        self._baseline += (inputs - self._baseline) * 0.01
        self._draw_rays(cars, lead, inputs, influence)
        self._move_camera(cars, lead, dt, ease)
        self._panel_age += dt
        if self._panel_age > 0.1:
            self._panel_age = 0.0
            self.show_panel(self._side.draw(self._panel_state(cars, lead, genome, inputs, influence)))

    def _ghost_rival(self, ghost: bool) -> None:
        """Make the AI translucent while a human parks in the same bay."""
        if ghost:
            self.make_ghost(self.team[0], 0.35)
        else:
            self.team[0].clearTransparency()
            self.team[0].clearColorScale()
            self.team[0].clearDepthWrite()
            self.team[0].setBin("fixed", 20)

    def _draw_rays(self, cars: Cars, i: int, inputs: np.ndarray, influence: np.ndarray) -> None:
        x, y = float(cars.x[i]), -float(cars.y[i])
        for k, (ray, tip) in enumerate(zip(self.rays, self.tips, strict=True)):
            angle, reach = float(cars.angle[i] + SENSOR_ANGLES[k]), float(inputs[k]) * SENSOR_RANGE
            push = float(influence[k, 0])
            ray.setPosHpr(x, y, 0.4, -float(np.degrees(angle)), 0, 0)
            ray.setScale(max(reach, 0.01), 1 + min(2, abs(push) * 4), 1)
            color = "#ffffff" if abs(push) < 0.08 else POSITIVE if push > 0 else NEGATIVE
            ray.setColorScale(*(int(color[c : c + 2], 16) / 255 for c in (1, 3, 5)), 0.85)
            tip.setPos(x + float(np.cos(angle)) * reach, y - float(np.sin(angle)) * reach, 0.39)

    def _move_camera(self, cars: Cars, i: int, dt: float, ease: float | None) -> None:
        if self.camera_mode == "chase":
            who, k = (self.player, 0) if self.player is not None else (cars, i)
            self.focus = np.array([float(who.x[k]), -float(who.y[k]), 0.8])
            self.orbit[:] = float(np.degrees(who.angle[k])) + 90, 30, 13
        elif self._last_camera != self.camera_mode:
            self.orbit[:] = (-24, 42, 37) if self.camera_mode == "angle" else (0, 89, 42)
            self.focus = np.array([1.0, 1.2, 0.0])
        self._last_camera = self.camera_mode
        self.aim(1 - np.exp(-dt * 5) if ease is None else ease)

    # ----- Panel -----

    def _panel_state(self, cars, i, genome, inputs, influence) -> PanelState:
        brain = Population(genome, LAYERS)
        layers = [layer[0] for layer in brain.activations(inputs[None])]
        steer, pedal = layers[-1]
        shown, k = (self.player, 0) if self.player is not None else (cars, i)
        accuracy = ("Accuracy", f"{shown.live_accuracy(k):.0%}")
        if self.mode == "train":
            subtitle = self.message or "Live training: every brain tries three starts"
            stats = [
                ("Generation", str(self.trainer.evolution.generation)),
                ("Parked", f"{int(cars.parked.sum())} of {len(cars)}"), accuracy,
            ]  # fmt: skip
        elif self.mode == "demo":
            finished = self.tries - int(self.solo.alive[0])
            subtitle = "Champion parking alone"
            if self.accuracies:
                subtitle += f", average accuracy {np.mean(self.accuracies):.0%}"
            stats = [("Attempt", str(self.tries)), ("Parked", f"{len(self.accuracies)} of {finished}"), accuracy]
        else:
            subtitle = self.message or f"{self.level.hint}. Park with the arrow keys"
            rival = f"{self.solo.accuracy[0]:.0%}" if self.solo.parked[0] else "parking"
            stats = [("Your time", f"{self.player.time[0]:.1f} s"), ("AI", rival), accuracy]
        ahead, right, tilt = (float(v[i]) for v in cars.error())
        readings = [f"{v * SENSOR_RANGE:.1f} m" if v < 1 else "clear" for v in inputs[: len(SENSOR_ANGLES)]]
        readings += [
            f"{abs(ahead):.1f} m {'ahead' if ahead >= 0 else 'behind'}",
            f"{abs(right):.1f} m {'right' if right >= 0 else 'left'}",
            f"{abs(np.degrees(tilt)):.0f}°", "aligned" if abs(tilt) < np.pi / 2 else "opposite",
            f"{cars.speed[i] * 3.6:.0f} km/h",
        ]  # fmt: skip
        number = list(LEVELS).index(self.level.key) + 1
        return PanelState(
            title=f"{number}. {self.level.name}", subtitle=subtitle, stats=stats,
            decision="Parked" if cars.parked[i] else self._decision(steer, pedal),
            reason=self._reason(cars, i, steer, pedal, influence, readings),
            inputs=INPUT_NAMES, outputs=OUTPUTS, readings=readings,
            layers=layers, weights=[w[0] for w in brain.weights], influence=influence,
            history=[(r.best, r.mean) for r in self.trainer.history],
            history_label="Training: score per generation (100 = always parked)", keys=HELP,
        )  # fmt: skip

    @staticmethod
    def _decision(steer: float, pedal: float) -> str:
        side = "right" if steer > 0 else "left"
        wheel = "wheels straight" if abs(steer) < 0.15 else f"steering {side}" if abs(steer) < 0.6 else f"hard {side}"
        move = "Stopping" if abs(pedal) < 0.08 else "Driving forward" if pedal > 0 else "Reversing"
        return f"{move}, {wheel}"

    @staticmethod
    def _reason(cars, i, steer, pedal, influence, readings) -> str:
        if cars.parked[i]:
            return f"{cars.accuracy[i]:.0%} accurate after {cars.time[i]:.1f} s"
        output = 0 if abs(steer) >= 0.15 else 1
        push = influence[:, output] * np.sign((steer, pedal)[output])
        k = int(push.argmax())
        if push[k] < 0.06:
            return "No single input stands out, all readings are near normal"
        return f"Mostly because of {INPUT_NAMES[k]}: {readings[k]}"

    # ----- Loop -----

    def start(self) -> None:
        """Open the window and run until it is closed."""

        def tick(task):
            dt = self.frame_time()
            self.advance(dt)
            self.draw(dt)
            return task.cont

        self.taskMgr.add(tick, "viewer")
        self.run()
