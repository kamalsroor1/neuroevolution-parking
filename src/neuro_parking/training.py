"""Curriculum training: learn a level, pass an exam, move on to the next one.

Author: Kamal Sroor (https://github.com/kamalsroor1)
"""

from __future__ import annotations

import json
from dataclasses import dataclass, field
from pathlib import Path

import numpy as np

from .evolution import Evolution
from .levels import LEVELS, Level
from .network import genome_size
from .simulation import LAYERS, PARKED_SCORE, Rollout

TRIES = 3  # random starts per genome in every generation


def success_rate(level: Level, genome: np.ndarray, rng: np.random.Generator, tests: int = 200):
    """Share of random starts that end parked, and the mean accuracy of those."""
    cars = Rollout(level, genome, level.sample(rng, tests)).run().cars
    accuracy = float(cars.accuracy[cars.parked].mean()) if cars.parked.any() else 0.0
    return float(cars.parked.mean()), accuracy


@dataclass
class Report:
    """What happened in one generation."""

    generation: int
    level: str
    best: float  # percent of the score that means "parked every time"
    mean: float
    parked: int
    exam_parked: int | None = None  # cars that parked, or None if no exam was held
    passed: bool = False


@dataclass
class Trainer:
    """Evolves one population through the levels in order of difficulty."""

    seed: int = 1
    size: int = 80
    levels: list[str] = field(default_factory=lambda: list(LEVELS))
    exam_cars: int = 5  # unseen random starts in every exam
    pass_rate: float = 1.0  # share of them that must end parked

    def __post_init__(self) -> None:
        self.rng = np.random.default_rng(self.seed)
        self.evolution = Evolution(self.size, genome_size(LAYERS), self.rng)
        self.champions: dict[str, np.ndarray] = {}
        self.history: list[Report] = []
        self.champion = self.evolution.genomes[0]
        self._mistakes = np.empty((0, 3))

    @property
    def level(self) -> Level | None:
        """The level being learned, or None once every exam is passed."""
        return next((LEVELS[k] for k in self.levels if k not in self.champions), None)

    def new_round(self) -> Rollout:
        """A rollout for the current generation, mixing failed exam starts with new ones."""
        starts = np.vstack([self._mistakes[: TRIES - 1], self.level.sample(self.rng, TRIES)])
        self._mistakes = np.empty((0, 3))
        return Rollout(self.level, self.evolution.genomes, starts[:TRIES])

    def new_exam(self, level: Level) -> Rollout:
        """An exam: the champion must park from random starts it has never seen."""
        return Rollout(level, self.champion, level.sample(self.rng, self.exam_cars))

    def finish_round(self, rollout: Rollout) -> Report:
        """Score a finished rollout and breed the next generation."""
        scores = rollout.scores()
        points = np.minimum(100, scores / PARKED_SCORE * 100)
        self.champion = self.evolution.genomes[scores.argmax()].copy()
        report = Report(
            self.evolution.generation, rollout.level.key, float(points.max()),
            float(points.mean()), int(rollout.cars.parked.sum()),
        )  # fmt: skip
        self.history.append(report)
        self.evolution.evolve(scores)
        return report

    def ready_for_exam(self, report: Report) -> bool:
        return report.best >= 100

    def finish_exam(self, rollout: Rollout) -> bool:
        """Record the exam. Failed starts are practised in the next generation."""
        parked = rollout.cars.parked
        passed = bool(parked.mean() >= self.pass_rate)
        self.history[-1].exam_parked, self.history[-1].passed = int(parked.sum()), passed
        if passed:
            self.champions[rollout.level.key] = self.champion
        else:
            self._mistakes = rollout.cars.starts[~parked]
        return passed

    def generation(self) -> Report:
        """Run one full generation, including the exam when the champion is ready."""
        level = self.level
        report = self.finish_round(self.new_round().run())
        if self.ready_for_exam(report):
            self.finish_exam(self.new_exam(level).run())
        return report


def save_champions(path: Path, trainer: Trainer) -> None:
    """Write every champion and the training history to a JSON file."""
    path.parent.mkdir(parents=True, exist_ok=True)
    data = {
        "layers": LAYERS,
        "seed": trainer.seed,
        "champions": {k: [round(float(g), 5) for g in v] for k, v in trainer.champions.items()},
        "history": [
            [r.generation, r.level, round(r.best, 1), round(r.mean, 1), r.parked, r.passed] for r in trainer.history
        ],
    }
    path.write_text(json.dumps(data) + "\n")


def load_champions(path: Path) -> dict[str, np.ndarray]:
    """Read the champions written by :func:`save_champions`."""
    data = json.loads(path.read_text())
    if tuple(data["layers"]) != LAYERS:
        raise ValueError(f"{path} was trained for layers {data['layers']}, expected {LAYERS}")
    return {key: np.array(genome) for key, genome in data["champions"].items()}
