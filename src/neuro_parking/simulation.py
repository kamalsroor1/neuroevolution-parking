"""Low-speed car physics, sensors and collisions for a whole population at once.

Author: Kamal Sroor (https://github.com/kamalsroor1)
"""

from __future__ import annotations

from collections.abc import Sequence

import numpy as np

from .levels import CAR_LENGTH, CAR_WIDTH, Level
from .network import Population

DT = 1 / 30
LAYERS = (13, 9, 2)
SENSOR_ANGLES = np.radians([0, 40, 90, 140, 180, -140, -90, -40])
SENSOR_RANGE = 8.0
INPUT_NAMES = (
    "Front", "Front-right", "Right", "Rear-right", "Rear", "Rear-left", "Left", "Front-left",
    "Bay ahead", "Bay to the side", "Tilt", "Direction", "Speed",
)  # fmt: skip

AXLE = 1.3  # distance from the centre of the car to each axle
MAX_STEER, STEER_RATE = np.radians(36), 2.4
FORWARD, BACKWARD, ACCELERATION = 3.2, 2.4, 4.5
AREA_LIMIT = (18.0, 12.0)

# A car is parked once it rests inside these limits for HOLD_TIME seconds.
OK_ALONG, OK_SIDE, OK_TILT, OK_SPEED = 0.5, 0.35, np.radians(8), 0.25
HOLD_TIME, IDLE_TIME = 0.4, 1.5
PARKED_SCORE = 1.5  # every parked car scores at least this much


def _squash(value: np.ndarray, scale: float = 2.5) -> np.ndarray:
    """Map any distance to [0, 1], with the most detail around zero."""
    return (value / (np.abs(value) + scale) + 1) / 2


def parking_accuracy(along: float, side: float, tilt: float) -> float:
    """Share of the car's footprint that covers the ideal parked footprint, 0 to 1.

    The car's rectangle is clipped by the bay's rectangle (Sutherland-Hodgman)
    and the area that is left is compared with the full footprint.
    """
    if abs(tilt) > np.pi / 2:
        return 0.0  # facing the wrong way
    half = (CAR_LENGTH / 2, CAR_WIDTH / 2)
    cos, sin = np.cos(tilt), np.sin(tilt)
    corners = [(half[0] * a, half[1] * b) for a, b in ((1, 1), (-1, 1), (-1, -1), (1, -1))]
    shape = [(along + x * cos - y * sin, side + x * sin + y * cos) for x, y in corners]
    for axis, sign in ((0, 1), (0, -1), (1, 1), (1, -1)):
        clipped = []
        for p, q in zip(shape, shape[1:] + shape[:1], strict=True):
            a, b = p[axis] * sign - half[axis], q[axis] * sign - half[axis]
            if a <= 0:
                clipped.append(p)
            if a * b < 0:
                t = a / (a - b)
                clipped.append((p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t))
        shape = clipped
        if not shape:
            return 0.0
    area = sum(p[0] * q[1] - q[0] * p[1] for p, q in zip(shape, shape[1:] + shape[:1], strict=True))
    return float(min(1.0, abs(area) / 2 / (CAR_LENGTH * CAR_WIDTH)))


class Cars:
    """The state of ``n`` independent cars on one level, stored as arrays."""

    def __init__(self, level: Level, starts: np.ndarray):
        starts = np.atleast_2d(np.asarray(starts, dtype=float))
        self.level, self.starts, n = level, starts, len(starts)
        self.x, self.y, self.angle = starts.T.copy()
        self.speed, self.wheel, self.pedal, self.time = (np.zeros(n) for _ in range(4))
        self._hold, self._idle = np.zeros(n), np.zeros(n)
        self.accuracy = np.zeros(n)
        self.alive = np.ones(n, dtype=bool)
        self.parked, self.crashed = np.zeros(n, dtype=bool), np.zeros(n, dtype=bool)
        boxes = level.obstacles
        self._box = np.array([(b.x, b.y, b.angle) for b in boxes]).T
        self._half = np.array([(b.length / 2, b.width / 2) for b in boxes]).T
        self.first_miss = self.miss()
        self.best_miss = self.first_miss.copy()

    def __len__(self) -> int:
        return len(self.x)

    def error(self, who: np.ndarray | slice = slice(None)) -> tuple[np.ndarray, ...]:
        """The bay as seen by each car: metres ahead, metres to the right, and tilt."""
        target, angle = self.level.target, self.angle[who]
        cos, sin = np.cos(angle), np.sin(angle)
        dx, dy = target.x - self.x[who], target.y - self.y[who]
        tilt = target.angle - angle
        return dx * cos + dy * sin, -dx * sin + dy * cos, np.arctan2(np.sin(tilt), np.cos(tilt))

    def miss(self, who: np.ndarray | slice = slice(None)) -> np.ndarray:
        """One number for how far a car is from being parked. Tilt matters more up close."""
        ahead, right, tilt = self.error(who)
        far = np.hypot(ahead, right)
        return far + 2.2 * np.abs(tilt) * np.minimum(1, 3 / (far + 1))

    def cast(self, who: np.ndarray | slice = slice(None)) -> np.ndarray:
        """Distance from each car's centre to the nearest obstacle along every sensor."""
        bx, by, ba = self._box
        x, y = self.x[who, None] - bx, self.y[who, None] - by
        cos, sin = np.cos(ba), np.sin(ba)
        px, py = (x * cos + y * sin)[:, None], (-x * sin + y * cos)[:, None]
        ray = (self.angle[who, None] + SENSOR_ANGLES)[:, :, None] - ba
        with np.errstate(divide="ignore", invalid="ignore"):  # rays parallel to a side
            inv_x, inv_y = 1 / np.cos(ray), 1 / np.sin(ray)
            ax, bx = (-self._half[0] - px) * inv_x, (self._half[0] - px) * inv_x
            ay, by = (-self._half[1] - py) * inv_y, (self._half[1] - py) * inv_y
        near = np.maximum(np.minimum(ax, bx), np.minimum(ay, by))
        far = np.minimum(np.maximum(ax, bx), np.maximum(ay, by))
        hit = (near <= far) & (near > 0)
        return np.minimum(np.where(hit, near, SENSOR_RANGE).min(axis=2), SENSOR_RANGE)

    def sense(self, who: np.ndarray | slice = slice(None)) -> np.ndarray:
        """Network inputs in [0, 1]: eight distances, the bay's position and the speed."""
        ahead, right, tilt = self.error(who)
        return np.column_stack([
            self.cast(who) / SENSOR_RANGE, _squash(ahead), _squash(right),
            (np.sin(tilt) + 1) / 2, (np.cos(tilt) + 1) / 2, (self.speed[who] / FORWARD + 1) / 2,
        ])  # fmt: skip

    def step(self, who: np.ndarray, steer: np.ndarray, pedal: np.ndarray) -> None:
        """Advance the selected cars by one time step."""
        self.time[who] += DT
        pedal = np.where(np.abs(pedal) < 0.08, 0, pedal)
        turn, push = STEER_RATE * DT, ACCELERATION * DT
        wheel = self.wheel[who] + np.clip(steer * MAX_STEER - self.wheel[who], -turn, turn)
        goal = pedal * np.where(pedal > 0, FORWARD, BACKWARD)
        speed = self.speed[who] + np.clip(goal - self.speed[who], -push, push)
        # Bicycle model: the car pivots around its rear axle.
        angle = self.angle[who]
        travel = speed * DT - AXLE
        rear_x, rear_y = self.x[who] + np.cos(angle) * travel, self.y[who] + np.sin(angle) * travel
        angle = angle + speed / (2 * AXLE) * np.tan(wheel) * DT
        self.x[who], self.y[who] = rear_x + np.cos(angle) * AXLE, rear_y + np.sin(angle) * AXLE
        self.angle[who], self.speed[who] = angle, speed
        self.wheel[who], self.pedal[who] = wheel, pedal
        self._check_parked(who)

    def inside(self, who: np.ndarray | slice = slice(None)) -> np.ndarray:
        """Whether each car is within the parking tolerances."""
        ahead, right, tilt = self.error(who)
        return (np.abs(ahead) < OK_ALONG) & (np.abs(right) < OK_SIDE) & (np.abs(tilt) < OK_TILT)

    def _check_parked(self, who: np.ndarray) -> None:
        self.best_miss[who] = np.minimum(self.best_miss[who], self.miss(who))
        inside, speed = self.inside(who), np.abs(self.speed[who])
        self._hold[who] = np.where(inside & (speed < OK_SPEED), self._hold[who] + DT, 0)
        self._idle[who] = np.where(~inside & (speed < 0.12), self._idle[who] + DT, 0)
        for i in who[self._hold[who] >= HOLD_TIME]:
            self.parked[i], self.alive[i] = True, False
            self.accuracy[i] = self.live_accuracy(i)

    def live_accuracy(self, i: int) -> float:
        """Current parking accuracy of car ``i``."""
        return parking_accuracy(*(float(v[0]) for v in self.error(np.array([i]))))

    def idle(self, who: np.ndarray) -> np.ndarray:
        """Whether each car has given up away from the bay."""
        return self._idle[who] > IDLE_TIME

    def hits(self, who: np.ndarray | slice = slice(None)) -> np.ndarray:
        """Whether each car overlaps an obstacle (separating axis test)."""
        bx, by, ba = self._box
        x, y, angle = self.x[who, None], self.y[who, None], self.angle[who, None]
        dx, dy = bx - x, by - y
        cos, sin = np.cos(angle), np.sin(angle)
        box_cos, box_sin = np.cos(ba), np.sin(ba)
        same, cross = np.abs(np.cos(angle - ba)), np.abs(np.sin(angle - ba))
        half_l, half_w = CAR_LENGTH / 2, CAR_WIDTH / 2
        box_l, box_w = self._half
        apart = np.abs(dx * cos + dy * sin) > half_l + box_l * same + box_w * cross
        apart |= np.abs(-dx * sin + dy * cos) > half_w + box_l * cross + box_w * same
        apart |= np.abs(dx * box_cos + dy * box_sin) > box_l + half_l * same + half_w * cross
        apart |= np.abs(-dx * box_sin + dy * box_cos) > box_w + half_l * cross + half_w * same
        outside = (np.abs(x[:, 0]) > AREA_LIMIT[0]) | (np.abs(y[:, 0]) > AREA_LIMIT[1])
        return outside | ~apart.all(axis=1)

    def scores(self) -> np.ndarray:
        """Up to about 1 for getting close, and 1.5 to 2 for parking.

        Among parked cars the most accurate wins, then the fastest.
        """

        def grade(miss: np.ndarray) -> np.ndarray:
            return 0.6 * (1 - np.minimum(1, miss / self.first_miss)) + 0.4 / (1 + miss * 1.5)

        close = grade(self.miss()) * 0.7 + grade(self.best_miss) * 0.3
        close = close * np.where(self.crashed, 0.75, 1)
        speed = 1 - self.time / self.level.time
        return np.where(self.parked, PARKED_SCORE + 0.35 * self.accuracy + 0.15 * speed, close)


class Rollout:
    """Runs every genome from every start until all cars have parked, crashed or given up."""

    def __init__(self, level: Level, genomes: np.ndarray, starts: np.ndarray | Sequence):
        genomes, starts = np.atleast_2d(genomes), np.atleast_2d(starts)
        self.level, self.tries = level, len(starts)
        self.cars = Cars(level, np.tile(starts, (len(genomes), 1)))
        self.owner = np.repeat(np.arange(len(genomes)), self.tries)  # genome of each car
        self.brains = Population(genomes[self.owner], LAYERS)
        self.time = 0.0

    @property
    def done(self) -> bool:
        return not self.cars.alive.any() or self.time >= self.level.time

    def step(self) -> None:
        """Advance every running car by one time step."""
        cars, who = self.cars, np.flatnonzero(self.cars.alive)
        self.time += DT
        steer, pedal = self.brains.take(who).think(cars.sense(who)).T
        cars.step(who, steer, pedal)
        who = who[cars.alive[who]]
        if who.size:
            cars.crashed[who] = cars.hits(who)
            cars.alive[who] = ~(cars.crashed[who] | cars.idle(who))

    def run(self) -> Rollout:
        """Step until every car is done."""
        while not self.done:
            self.step()
        return self

    def scores(self) -> np.ndarray:
        """Average score of each genome over all its starts."""
        return self.cars.scores().reshape(-1, self.tries).mean(axis=1)
