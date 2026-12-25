"""Command line: train, evaluate or open the 3D viewer.

Author: Kamal Sroor (https://github.com/kamalsroor1)
"""

from __future__ import annotations

import argparse
from pathlib import Path

import numpy as np

from .levels import LEVELS
from .training import TRIES, Trainer, load_champions, save_champions, success_rate

MODEL = Path(__file__).parent / "data" / "champions.json"


def train(args: argparse.Namespace) -> None:
    """Train without a window and save the champions."""
    trainer = Trainer(args.seed, args.population, exam_cars=args.exam_cars, pass_rate=args.pass_rate)
    while trainer.level and trainer.evolution.generation <= args.generations:
        report = trainer.generation()
        exam_result = "" if report.exam_parked is None else f"  exam {report.exam_parked}/{args.exam_cars}"
        print(
            f"gen {report.generation:4}  {LEVELS[report.level].name:17}  best {report.best:5.1f}"
            f"  mean {report.mean:5.1f}  parked {report.parked:3}/{args.population * TRIES}{exam_result}"
        )
    save_champions(args.output, trainer)
    print(f"passed {len(trainer.champions)} of {len(LEVELS)} levels, saved to {args.output}")


def evaluate(args: argparse.Namespace) -> None:
    """Measure every saved champion on random starts it has never seen."""
    rng = np.random.default_rng(args.seed)
    print(f"{'level':17}  {'parked':>7}  {'accuracy':>8}")
    for key, genome in load_champions(args.model).items():
        rate, accuracy = success_rate(LEVELS[key], genome, rng, args.tests)
        print(f"{LEVELS[key].name:17}  {rate:7.1%}  {accuracy:8.1%}")


def view(args: argparse.Namespace) -> None:
    """Open the 3D viewer."""
    from .viewer.app import Viewer  # imported late so training works without a display

    champions = load_champions(args.model) if args.model.exists() else {}
    Viewer(champions, args.mode, args.level, args.seed).start()


def main(argv: list[str] | None = None) -> None:
    """Entry point."""
    parser = argparse.ArgumentParser(prog="neuro-parking", description=__doc__.splitlines()[0])
    commands = parser.add_subparsers(dest="command", required=True)

    command = commands.add_parser("view", help="open the 3D viewer")
    command.add_argument("--mode", choices=("train", "demo", "park"), default="train")
    command.add_argument("--level", choices=tuple(LEVELS), help="level for demo and park modes")
    command.add_argument("--seed", type=int, help="repeat a training run")
    command.add_argument("--model", type=Path, default=MODEL)
    command.set_defaults(run=view)

    command = commands.add_parser("train", help="train from scratch without a window")
    command.add_argument("--seed", type=int, default=1)
    command.add_argument("--population", type=int, default=80)
    command.add_argument("--generations", type=int, default=1500, help="stop after this many")
    command.add_argument("--exam-cars", type=int, default=200, help="unseen starts in each exam")
    command.add_argument("--pass-rate", type=float, default=0.97, help="share that must park")
    command.add_argument("--output", type=Path, default=Path("champions.json"))
    command.set_defaults(run=train)

    command = commands.add_parser("evaluate", help="test the saved champions")
    command.add_argument("--model", type=Path, default=MODEL)
    command.add_argument("--tests", type=int, default=1000, help="random starts per level")
    command.add_argument("--seed", type=int, default=12345)
    command.set_defaults(run=evaluate)

    args = parser.parse_args(argv)
    args.run(args)
