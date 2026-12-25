"""Parking scenarios, from an empty bay to tight parallel parking.

Author: Kamal Sroor (https://github.com/kamalsroor1)

Distances are in metres. The map's y axis points down and an angle of 0 faces
right, so positive angles turn clockwise when seen from above.
"""

from __future__ import annotations

from dataclasses import dataclass, field

import numpy as np

CAR_LENGTH, CAR_WIDTH = 4.2, 1.8
EAST, SOUTH, NORTH = 0.0, np.pi / 2, -np.pi / 2


@dataclass(frozen=True)
class Box:
    """A rectangular obstacle."""

    kind: str  # car, wall, column or curb
    x: float
    y: float
    angle: float = 0.0
    length: float = CAR_LENGTH
    width: float = CAR_WIDTH


@dataclass(frozen=True)
class Pose:
    x: float
    y: float
    angle: float


@dataclass(frozen=True)
class Level:
    """One scenario: where to park, what is in the way and where cars start."""

    key: str
    name: str
    hint: str
    layout: str  # how the bays are painted: perpendicular, angled, garage or parallel
    target: Pose
    start: Pose
    spread: Pose  # how far a random start may be from `start`
    time: float
    obstacles: tuple[Box, ...] = field(repr=False)
    bay_gap: float = 2.7
    bay_shift: float = 0.0
    evening: bool = False

    def sample(self, rng: np.random.Generator, count: int) -> np.ndarray:
        """Random starting poses, one ``(x, y, angle)`` row each."""
        middle = np.array([self.start.x, self.start.y, self.start.angle])
        spread = np.array([self.spread.x, self.spread.y, self.spread.angle])
        return middle + rng.uniform(-1, 1, (count, 3)) * spread


def _row(y: float, angle: float, empty: tuple[int, ...] = ()) -> tuple[Box, ...]:
    return tuple(Box("car", i * 2.7, y, angle) for i in range(-6, 7) if i not in empty)


def _spread(x: float, y: float, degrees: float) -> Pose:
    return Pose(x, y, np.radians(degrees))


_SLANT = np.radians(-50)
_CURB = Box("curb", 0, -6.45, 0, 36, 0.5)

LEVELS: dict[str, Level] = {
    level.key: level
    for level in (
        Level("straight", "Straight In", "An empty bay straight ahead", "perpendicular",
              Pose(0, -6, NORTH), Pose(0, 5, NORTH), _spread(1.6, 1, 12), 10,
              _row(-6, NORTH, (-2, -1, 0, 1, 2))),
        Level("between", "Between Two Cars", "A car on each side", "perpendicular",
              Pose(0, -6, NORTH), Pose(0, 5, NORTH), _spread(3, 1, 22), 11,
              _row(-6, NORTH, (0,))),
        Level("turn", "Turn In", "A 90 degree turn from the aisle", "perpendicular",
              Pose(2.7, -6.2, NORTH), Pose(-7, 1.2, EAST), _spread(1.6, 0.7, 8), 12,
              _row(-6.2, NORTH, (1,)) + _row(7.6, SOUTH)),
        Level("angled", "Angled Bay", "Bays slanted at 50 degrees", "angled",
              Pose(1.6, -5.6, _SLANT), Pose(-9, 1.2, EAST), _spread(1.6, 0.8, 8), 12,
              tuple(Box("car", 1.6 + i * 3.5, -5.6, _SLANT) for i in range(-4, 5) if i)
              + _row(7.6, SOUTH), bay_gap=3.5, bay_shift=1.6, evening=True),
        Level("garage", "Garage", "Around a column and in between two walls", "garage",
              Pose(9.4, -6.4, NORTH), Pose(-5, 4.2, EAST), _spread(1, 0.7, 7), 16,
              (Box("wall", 0, -10.2, 0, 36, 0.5), Box("wall", 0, 10.2, 0, 36, 0.5),
               Box("wall", -14.8, 0, 0, 0.5, 21), Box("wall", 14.8, 0, 0, 0.5, 21),
               Box("wall", 7.6, -7.4, 0, 0.35, 5.2), Box("wall", 11.2, -7.4, 0, 0.35, 5.2),
               Box("column", 1.6, -1.8, 0, 0.9, 0.9), Box("column", 1.6, 7.4, 0, 0.9, 0.9),
               Box("column", -6.4, 0.4, 0, 0.9, 0.9),
               Box("car", 4.6, -7.4, NORTH), Box("car", 1.7, -7.4, SOUTH),
               Box("car", -1.2, -7.4, NORTH), Box("car", -7, -7.4, NORTH),
               Box("car", 8.4, 7.6, SOUTH), Box("car", 11.4, 7.6, NORTH))),
        Level("reverse", "Reverse In", "Back into the bay", "perpendicular",
              Pose(-1.35, -6.2, SOUTH), Pose(4.6, 0.2, EAST), _spread(0.9, 0.6, 7), 14,
              tuple(Box("car", -1.35 + i * 2.7, -6.2, SOUTH if i % 2 else NORTH)
                    for i in range(-6, 7) if i) + _row(7.6, SOUTH), bay_shift=-1.35),
        Level("parallel", "Parallel Parking", "Along the curb, with room to spare", "parallel",
              Pose(0, -5, EAST), Pose(6, -2.2, EAST), _spread(0.8, 0.25, 4), 14,
              (*(Box("car", x, -5) for x in (-11.3, -5.9, 5.9, 11.3)), _CURB), bay_gap=7.4),
        Level("tight", "Tight Parallel", "Only 1.7 m longer than the car", "parallel",
              Pose(0, -5, EAST), Pose(5.4, -2.3, EAST), _spread(0.6, 0.2, 3), 16,
              (*(Box("car", x, -5) for x in (-10.3, -5.05, 5.05, 10.3)), _CURB), bay_gap=5.9),
    )
}  # fmt: skip
