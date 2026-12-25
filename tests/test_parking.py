"""Author: Kamal Sroor (https://github.com/kamalsroor1)"""

import numpy as np
import pytest

from neuro_parking.cli import MODEL
from neuro_parking.levels import LEVELS, Box, Level, Pose
from neuro_parking.simulation import SENSOR_RANGE, Cars, parking_accuracy
from neuro_parking.training import Trainer, load_champions, save_champions, success_rate


def wall_level() -> Level:
    """One wall whose near side is 4.5 m ahead of the origin."""
    nowhere = Pose(0, 0, 0)
    return Level("wall", "", "", "", nowhere, nowhere, nowhere, 10, (Box("wall", 5, 0, 0, 1, 6),))


@pytest.mark.parametrize("level", LEVELS.values(), ids=LEVELS)
def test_level_is_solvable(level):
    target = level.target
    assert not Cars(level, [[target.x, target.y, target.angle]]).hits()[0], "the bay is blocked"
    starts = level.sample(np.random.default_rng(7), 500)
    assert not Cars(level, starts).hits().any(), "a start touches an obstacle"


def test_sensors_and_collisions_agree():
    cars = Cars(wall_level(), [[0, 0, 0], [2.5, 0, 0], [2.3, 0, 0], [3.5, 0, np.pi / 2]])
    assert cars.cast()[0, 0] == pytest.approx(4.5)
    assert cars.cast()[0, 4] == SENSOR_RANGE  # nothing behind
    assert cars.hits().tolist() == [False, True, False, False]


def test_parked_only_when_resting_inside_the_bay():
    level = LEVELS["straight"]
    x, y, angle = level.target.x, level.target.y, level.target.angle
    cars = Cars(level, [[x, y, angle], [x + 0.6, y, angle], [x, y, angle + 0.3], [x, y, angle + np.pi]])
    for _ in range(30):
        who = np.flatnonzero(cars.alive)
        cars.step(who, np.zeros(len(who)), np.zeros(len(who)))
    assert cars.parked.tolist() == [True, False, False, False]


def test_accuracy_is_the_overlapping_area():
    assert parking_accuracy(0, 0, 0) == pytest.approx(1)
    assert parking_accuracy(0, 0.45, 0) == pytest.approx(0.75)  # 45 of 180 cm
    assert parking_accuracy(1.05, 0, 0) == pytest.approx(0.75)  # 105 of 420 cm
    assert parking_accuracy(0, 3, 0) == 0
    assert parking_accuracy(0, 0, np.pi) == 0  # facing the wrong way
    assert parking_accuracy(0, 0, np.pi / 2 - 1e-9) == pytest.approx(1.8 / 4.2)
    assert 0.85 < parking_accuracy(0, 0, 0.1) < 0.95


def test_bundled_champions_park_from_unseen_starts():
    champions, rng = load_champions(MODEL), np.random.default_rng(2026)
    assert list(champions) == list(LEVELS)
    for key, genome in champions.items():
        rate, _ = success_rate(LEVELS[key], genome, rng, 300)
        assert rate >= 0.92, key


def test_learns_the_first_level_from_scratch(tmp_path):
    trainer = Trainer(seed=1, levels=["straight"])
    while trainer.level and trainer.evolution.generation < 120:
        trainer.generation()
    assert trainer.level is None
    save_champions(tmp_path / "model.json", trainer)
    loaded = load_champions(tmp_path / "model.json")
    np.testing.assert_allclose(loaded["straight"], trainer.champions["straight"], atol=1e-5)
