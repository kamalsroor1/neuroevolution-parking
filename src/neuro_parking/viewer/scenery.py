"""Turns a level into a 3D scene: painted ground, parked cars and surroundings.

Author: Kamal Sroor (https://github.com/kamalsroor1)
"""

from __future__ import annotations

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

from ..levels import Level
from .meshes import Mesh, add_building, add_tree, box, car_mesh, cone, rgb
from .stage import Stage

LENGTH, WIDTH, PIXELS = 46, 34, 56  # painted area in metres, and pixels per metre
PAINTS = (
    "#d8dde3", "#2d5f9e", "#8b1e24", "#3b4048", "#f1f3f5",
    "#5f7f6b", "#b9642a", "#20242b", "#a9b3bd", "#6a4a7a",
)  # fmt: skip


def paint_ground(level: Level) -> Image.Image:
    """Paint asphalt, bay lines and lane arrows."""
    rng = np.random.default_rng(5)
    street, garage = level.layout == "parallel", level.layout == "garage"
    size = (LENGTH * PIXELS, WIDTH * PIXELS)
    grain = rng.normal(0, 5, (size[1], size[0], 1))
    surround = "#2b2f36" if garage else "#b9b4aa" if street else "#6f9d55"
    picture = np.broadcast_to(rgb(surround) * 255, (size[1], size[0], 3)) + grain
    image = Image.fromarray(np.clip(picture, 0, 255).astype(np.uint8))
    pen = ImageDraw.Draw(image)

    def at(x: float, y: float) -> tuple[float, float]:
        return (x + LENGTH / 2) * PIXELS, (y + WIDTH / 2) * PIXELS

    if street:
        for k in np.arange(-LENGTH / 2, LENGTH / 2, 0.8):
            pen.line([at(k, -WIDTH / 2), at(k, WIDTH / 2)], fill="#a49f95", width=2)
            pen.line([at(-LENGTH / 2, k), at(LENGTH / 2, k)], fill="#a49f95", width=2)
        area = (-LENGTH / 2, -6.2, LENGTH / 2, 6.8)
    else:
        if not garage:
            pen.rectangle([at(-19.4, -13.4), at(19.4, 13.4)], fill="#c9c5bb")
        area = (-18, -12, 18, 12)
    x1, y1 = (round(v) for v in at(*area[:2]))
    x2, y2 = (round(v) for v in at(*area[2:]))
    asphalt = rgb("#8b8f94" if garage else "#4e4f53") * 255 + rng.normal(0, 9, (y2 - y1, x2 - x1, 1))
    stains = Image.fromarray(rng.integers(0, 255, (14, 20), dtype=np.uint8)).resize(
        (x2 - x1, y2 - y1), Image.Resampling.BICUBIC
    )
    asphalt += (np.asarray(stains, dtype=float)[..., None] / 255 - 0.5) * 16
    image.paste(Image.fromarray(np.clip(asphalt, 0, 255).astype(np.uint8)), (x1, y1))

    white, line = "#f4c430" if garage else "#f4f6f8", round(0.11 * PIXELS)

    def stroke(ax: float, ay: float, bx: float, by: float) -> None:
        pen.line([at(ax, ay), at(bx, by)], fill=white, width=line)

    y, gap, shift = level.target.y, level.bay_gap, level.bay_shift
    if level.layout == "perpendicular":
        for i in range(-6, 8):
            stroke((i - 0.5) * gap + shift, y - 2.6, (i - 0.5) * gap + shift, y + 2.6)
    elif level.layout == "angled":
        dx, dy = np.cos(level.target.angle) * 2.7, np.sin(level.target.angle) * 2.7
        for i in range(-4, 6):
            x = (i - 0.5) * gap + shift
            stroke(x - dx, y - dy, x + dx, y + dy)
    elif level.layout == "parallel":
        for x in (-gap / 2 - 5.4, -gap / 2, gap / 2, gap / 2 + 5.4):
            stroke(x, y - 1.15, x, y + 1.15)
        stroke(-LENGTH / 2, y + 1.2, LENGTH / 2, y + 1.2)
        stroke(-LENGTH / 2, 6.4, LENGTH / 2, 6.4)
        for x in np.arange(-LENGTH / 2, LENGTH / 2, 2.6):
            stroke(x, 0.4, x + 1.4, 0.4)
    else:
        for i in range(8):
            stroke(-8.5 + i * 2.9, -9.9, -8.5 + i * 2.9, -5)
    if any(b.kind == "car" and b.y > 7 for b in level.obstacles):
        for i in range(-6, 8):
            stroke((i - 0.5) * 2.7, 5, (i - 0.5) * 2.7, 10.2)
    if not street:
        arrow = ((-1.3, -0.12), (0.3, -0.12), (0.3, -0.42), (1.2, 0), (0.3, 0.42), (0.3, 0.12), (-1.3, 0.12))
        for x, ay in ((-11, 4), (5, 4)) if garage else ((-12, 1.2), (12, 1.2)):
            pen.polygon([at(x + a, ay + b) for a, b in arrow], fill="#cfd2d6")
    return image.filter(ImageFilter.GaussianBlur(0.8))


def bay_marker() -> Image.Image:
    """The highlighted target bay: a dashed frame and an arrow showing which way to face."""
    image = Image.new("RGBA", (980, 480), (255, 194, 26, 80))
    pen, gold = ImageDraw.Draw(image), (255, 194, 26, 255)
    for x in range(0, 980, 120):
        for y in (0, 460):
            pen.rectangle([x, y, x + 74, y + 20], fill=gold)
    for y in range(0, 480, 120):
        for x in (0, 960):
            pen.rectangle([x, y, x + 20, y + 74], fill=gold)
    pen.polygon([(290, 204), (560, 204), (560, 136), (724, 240), (560, 344), (560, 276), (290, 276)], fill=gold)
    return image


def _lamp(mesh: Mesh, glow: Mesh, x: float, y: float, heading: float) -> None:
    mesh.add(cone(0.11, 0.07, 6, 8), "#4b525c", x, y)
    mesh.add(box(1.7, 0.14, 0.1, 0.75, 0, 5.95), "#4b525c", x, y, 0, heading)
    glow.add(box(0.7, 0.24, 0.06, 1.3, 0, 5.88), "#fff0c4", x, y, 0, heading)


def _car_park(mesh: Mesh, glow: Mesh, rng: np.random.Generator) -> None:
    for length, width, x, y in ((37, 0.4, 0, 12.2), (37, 0.4, 0, -12.2), (0.4, 24, -18.2, 0), (0.4, 24, 18.2, 0)):
        mesh.add(box(length, width, 0.24), "#dfe2e4", x, y)
    mesh.add(box(30, 9, 6.5), "#e9e3d6", 0, 20.5).add(box(30.6, 9.6, 0.7), "#b4342c", 0, 20.5, 6.4)
    mesh.add(box(12, 0.3, 1.5), "#b4342c", 0, 15.9, 4.3)
    for i in range(-4, 5):  # shop windows
        glow.add(box(2.6, 0.12, 2.7), "#8fb9cc" if i % 3 else "#aed3de", i * 3.1, 15.96, 0.4)
    for i in range(-5, 6):  # striped awning
        mesh.add(box(1.5, 1.6, 0.12), "#f4efe4" if i % 2 else "#b4342c", i * 1.5, 15.2, 3.4)
    for x in (-21, 21):
        for i in range(5):
            add_tree(mesh, x + rng.uniform(-0.5, 0.5), 11 - i * 5.6, rng.uniform(1.4, 1.9), rng)
    for x in (-18.6, 18.6):
        for y in (3, -7):
            _lamp(mesh, glow, x, y, 0 if x < 0 else 180)


def _street(mesh: Mesh, glow: Mesh, rng: np.random.Generator) -> None:
    for x in np.arange(-22, 23, 2):  # painted curb
        mesh.add(box(2, 0.35, 0.22), "#2a2d33" if (x // 2) % 2 else "#e8e6e0", x, 6.35)
    mesh.add(box(LENGTH, 0.35, 0.22), "#e8e6e0", 0, -6.95)
    walls = ("#c9b18c", "#a9674f", "#d8d2c4", "#8d7a6b", "#b7bcc2")
    awnings = ("#1f7a6d", "#b4342c", "#2d5f9e", "#d99a26", "#6b4a86")
    for i in range(6):
        x = -19 + i * 7.6
        add_building(mesh, glow, x, 14.6, 7.4, 7, rng.uniform(8, 13), walls[i % 5], rng, lit=0.06)
        glow.add(box(4.6, 0.1, 2.2), "#a9d2de", x, 11.02, 0.3)
        for k in range(6):
            mesh.add(box(0.95, 1.5, 0.1), "#fbf6ea" if k % 2 else awnings[i % 5], x - 2.4 + k * 0.95, 10.4, 2.8)
        add_tree(mesh, -19 + i * 7.6, -9.4, rng.uniform(1.2, 1.6), rng)
    for x in (-15, -4, 12):
        add_tree(mesh, x, 8.3, 1.1, rng)
    _lamp(mesh, glow, -8, -7.6, 90)
    _lamp(mesh, glow, 9, -7.6, 90)


def _garage(level: Level, mesh: Mesh, glow: Mesh) -> None:
    for b in level.obstacles:
        if b.kind == "wall":
            mesh.add(box(b.length, b.width, 2.4), "#c3c7cc", b.x, -b.y)
            mesh.add(box(b.length + 0.03, b.width + 0.03, 0.4, 0, 0, 0.6), "#d99a26", b.x, -b.y)
        elif b.kind == "column":
            for i in range(6):
                stripe = ("#f4c430" if i % 2 else "#202329") if i < 3 else "#c3c7cc"
                mesh.add(box(b.length, b.width, 0.45), stripe, b.x, -b.y, i * 0.45)
    for x in (-11, -4.1, 2.9):
        glow.add(box(3.2, 0.1, 0.12), "#fffbe6", x, 9.9, 2.1)


def build(stage: Stage, level: Level) -> None:
    """Replace the current scenery with this level."""
    root = stage.clear_scenery()
    garage = level.layout == "garage"
    stage.set_mood("indoor" if garage else "evening" if level.evening else "day", 30)
    ground = "#2b2f36" if garage else "#b9b4aa" if level.layout == "parallel" else "#6f9d55"
    stage.attach(Mesh().add(box(600, 600, 0.5, 0, 0, -0.53), ground), root)
    stage.decal(paint_ground(level), LENGTH, WIDTH, root)

    mesh, glow, rng = Mesh(), Mesh(), np.random.default_rng(21)
    if garage:
        _garage(level, mesh, glow)
    elif level.layout == "parallel":
        _street(mesh, glow, rng)
    else:
        _car_park(mesh, glow, rng)
    stage.attach(mesh, root)
    stage.attach(glow, root, unlit=True)

    for i, b in enumerate(b for b in level.obstacles if b.kind == "car"):
        paint = PAINTS[(i * 7 + len(level.key)) % len(PAINTS)]
        car = stage.attach(car_mesh(paint), root, gloss=0.8)
        car.setPosHpr(b.x, -b.y, 0, -float(np.degrees(b.angle)), 0, 0)

    marker = stage.decal(bay_marker(), 4.9, 2.4, root, z=0.02)
    marker.setPosHpr(level.target.x, -level.target.y, 0.02, -float(np.degrees(level.target.angle)), 0, 0)
    marker.setTransparency(True)
    marker.setShaderInputs(unlit=1.0)
