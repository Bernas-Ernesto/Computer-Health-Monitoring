"""Generate packaging/healthmoni.ico (multi-size) with Pillow: violet→cyan tile with a pulse line."""

from pathlib import Path

from PIL import Image, ImageDraw

OUT = Path(__file__).resolve().parent / "healthmoni.ico"
SIZE = 256


def build() -> Image.Image:
    # Diagonal violet (#8B5CF6) → cyan (#06B6D4) gradient.
    gradient = Image.new("RGBA", (SIZE, SIZE))
    pixels = gradient.load()
    a, b = (139, 92, 246), (6, 182, 212)
    for y in range(SIZE):
        for x in range(SIZE):
            t = (x + y) / (2 * (SIZE - 1))
            pixels[x, y] = tuple(round(a[i] + (b[i] - a[i]) * t) for i in range(3)) + (255,)

    mask = Image.new("L", (SIZE, SIZE), 0)
    ImageDraw.Draw(mask).rounded_rectangle((0, 0, SIZE - 1, SIZE - 1), radius=56, fill=255)
    icon = Image.new("RGBA", (SIZE, SIZE), (0, 0, 0, 0))
    icon.paste(gradient, (0, 0), mask)

    draw = ImageDraw.Draw(icon)
    points = [(40, 138), (88, 138), (110, 80), (146, 186), (168, 128), (216, 128)]
    draw.line(points, fill="white", width=22, joint="curve")
    for x, y in (points[0], points[-1]):
        draw.ellipse((x - 11, y - 11, x + 11, y + 11), fill="white")
    return icon


if __name__ == "__main__":
    build().save(OUT, sizes=[(16, 16), (24, 24), (32, 32), (48, 48), (64, 64), (128, 128), (256, 256)])
    print(f"Wrote {OUT}")
