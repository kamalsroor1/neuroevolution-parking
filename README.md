# Neuroevolution Parking

[![tests](https://github.com/kamalsroor1/neuroevolution-parking/actions/workflows/tests.yml/badge.svg)](https://github.com/kamalsroor1/neuroevolution-parking/actions/workflows/tests.yml)
![python](https://img.shields.io/badge/python-3.11%2B-blue)

Cars that teach themselves to park, from driving straight into a bay to tight parallel parking. A small neural network
drives each car and a genetic algorithm improves the networks over generations. Every result is measured: how often the
car parks from starts it has never seen, and how precisely it sits in the bay.

The network, the genetic algorithm, the car physics and the 3D scenes are written from scratch in Python, with NumPy
for the maths and Panda3D for rendering. No machine-learning framework and no downloaded assets.

![A trained network parallel parking](docs/champion.webp)

## Highlights

- **Tested on unseen starts.** The bundled networks park in 97% to 100% of 1,000 new random starts per level.
- **Measured precision.** Accuracy is the share of the car's footprint that covers the ideal position.
- **Explainable.** The side panel shows live activations, the action in plain words, and how much each input influenced
  it, measured by replacing one input at a time with its typical value.
- **Vectorised.** All 240 cars of a generation are simulated together in NumPy arrays: sensors, network, physics and
  collisions.

![A generation in training](docs/training.webp)

## Quick start

```bash
git clone https://github.com/kamalsroor1/neuroevolution-parking.git
cd neuroevolution-parking
python -m venv .venv && source .venv/bin/activate   # Windows: .venv\Scripts\activate
pip install -e .

neuro-parking view                                  # watch training live
neuro-parking view --mode demo --level tight        # watch a trained champion
neuro-parking view --mode park --level garage       # park against it
neuro-parking train                                 # train without a window
neuro-parking evaluate                              # print the results table
```

| Key | Action | Key | Action |
|---|---|---|---|
| `1` `2` `3` | Train, demo, park yourself | `+` `-` | Simulation speed |
| `N` `P` | Next or previous level | `Space` | Pause |
| `C` | Change the camera | `R` | Restart |
| Arrows | Drive in park mode | `Esc` | Quit |

## Results

Success rate and mean accuracy over 1,000 random starts per level that were not used in training.

| Level | Generations | Parked | Accuracy |
|---|---:|---:|---:|
| 1. Straight In | 26 | 100.0% | 94.9% |
| 2. Between Two Cars | 63 | 98.7% | 93.4% |
| 3. Turn In | 60 | 100.0% | 82.6% |
| 4. Angled Bay | 25 | 97.3% | 87.9% |
| 5. Garage | 39 | 100.0% | 84.5% |
| 6. Reverse In | 50 | 97.6% | 91.7% |
| 7. Parallel Parking | 35 | 99.5% | 93.5% |
| 8. Tight Parallel | 253 | 98.1% | 88.1% |

| | |
|---|---|
| ![Angled Bay](docs/angled.png) | ![Garage](docs/garage.png) |
| ![Tight Parallel from above](docs/tight.png) | ![Turn In](docs/turn.png) |

## How it works

1. **Sense.** Eight distance sensors, the position and angle of the bay relative to the car, and the speed give 13
   inputs.
2. **Decide.** A fully connected `13-9-2` network with tanh activations outputs steering and pedal, forward or reverse.
   It has 146 weights.
3. **Score.** Getting closer to the bay earns up to about 1 point and parking earns 1.5 to 2, more for precision and
   speed. Each network's score is its average over three random starts.
4. **Evolve.** The best 5% survive unchanged. The rest are bred with tournament selection, uniform crossover and
   Gaussian mutation, plus 5% new random networks for diversity.
5. **Examine.** To move on, a champion must park from at least 97% of 200 new starts. Starts it fails are practised in
   the next generation.

The exam size matters. With only five cars per exam, some champions passed by luck and later parked in barely half of
new starts. Raising it to 200 made training longer but the results reliable.

```
src/neuro_parking/
├── network.py      a population of networks evaluated in one batch
├── evolution.py    the genetic algorithm
├── levels.py       the eight car parks and their random starts
├── simulation.py   sensors, bicycle-model physics, collisions, accuracy and scoring
├── training.py     curriculum, exams, saving and loading
├── cli.py          view, train and evaluate commands
└── viewer/         3D scenes, shaders, cameras and the decision panel
```

## Limitations

- Each level has its own champion. There is no single network for all of them.
- On most levels a few starts in a hundred still fail.
- The surroundings are static and the sensors are noise-free.
- The live view uses a quick five-car exam so that levels change often. `neuro-parking train` uses the strict one.

## Development

```bash
pip install -e ".[dev]"
pytest
ruff check .
python scripts/render_media.py   # rebuild the images on this page
```

## Author

**Kamal Sroor** · [github.com/kamalsroor1](https://github.com/kamalsroor1)

See also [Neuroevolution Racing](https://github.com/kamalsroor1/neuroevolution-racing), where the same approach learns to
drive ten race tracks.
