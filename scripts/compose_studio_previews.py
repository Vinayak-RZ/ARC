"""Compose light-theme, visual-only Studio landing previews."""

from __future__ import annotations

from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "ui" / "public" / "studio-previews"
GOLD = ROOT / "artifacts" / "visual-goldens"
HERO = ROOT / "docs" / "assets" / "readme" / "studio-hero-light.png"
BG = (250, 250, 248)
CARD = (1280, 720)


def pad(img: Image.Image, size: tuple[int, int] = CARD, bg: tuple[int, int, int] = BG, margin: float = 0.08) -> Image.Image:
    canvas = Image.new("RGB", size, bg)
    tw, th = size
    max_w = int(tw * (1 - 2 * margin))
    max_h = int(th * (1 - 2 * margin))
    src = img.convert("RGB")
    sw, sh = src.size
    scale = min(max_w / sw, max_h / sh)
    nw, nh = max(1, int(sw * scale)), max(1, int(sh * scale))
    resized = src.resize((nw, nh), Image.Resampling.LANCZOS)
    canvas.paste(resized, ((tw - nw) // 2, (th - nh) // 2))
    return canvas


def crop_hero_canvas(path: Path) -> Image.Image:
    """Crop Control Studio hero to the block-diagram canvas only."""
    im = Image.open(path).convert("RGB")
    w, h = im.size
    # Drop left rail (~6%), top chrome (~10%), left block palette (~18% of remaining), bottom metrics (~42%)
    left = int(w * 0.20)
    top = int(h * 0.16)  # below toolbar / Simulate
    right = int(w * 0.99)
    bottom = int(h * 0.52)  # canvas only — drop metrics strip
    return im.crop((left, top, right, bottom))


def draw_fsm() -> Image.Image:
    """Clean light-theme FSM sequence detector for Digital Studio preview."""
    w, h = 1280, 720
    img = Image.new("RGB", (w, h), BG)
    draw = ImageDraw.Draw(img)
    # subtle grid
    for x in range(0, w, 32):
        draw.line([(x, 0), (x, h)], fill=(236, 236, 232), width=1)
    for y in range(0, h, 32):
        draw.line([(0, y), (w, y)], fill=(236, 236, 232), width=1)

    cobalt = (37, 99, 235)
    ink = (28, 28, 26)
    muted = (110, 110, 105)
    states = [
        ("S0", "z=0", True),
        ("S1", "z=0", False),
        ("S2", "z=0", False),
        ("S3", "z=1", False),
    ]
    cy = h // 2
    xs = [220, 460, 700, 940]
    r = 54

    # edges
    for i in range(3):
        x0, x1 = xs[i] + r, xs[i + 1] - r
        y = cy
        draw.line([(x0, y), (x1, y)], fill=ink, width=3)
        # arrow head
        draw.polygon([(x1, y), (x1 - 14, y - 8), (x1 - 14, y + 8)], fill=ink)
        # input label on edge
        label = "1" if i != 1 else "0"
        draw.text(((x0 + x1) // 2 - 4, y - 28), label, fill=muted)

    # self / back hints as arcs (simple)
    draw.arc([xs[0] - 40, cy - 100, xs[0] + 40, cy - 20], 200, 340, fill=muted, width=2)
    draw.text((xs[0] - 6, cy - 118), "0", fill=muted)

    for (name, zout, initial), x in zip(states, xs):
        bbox = [x - r, cy - r, x + r, cy + r]
        draw.ellipse(bbox, fill=(255, 255, 255), outline=cobalt if not initial else ink, width=4 if initial else 3)
        if initial:
            draw.ellipse([x - r + 6, cy - r + 6, x + r - 6, cy + r - 6], outline=ink, width=2)
        draw.text((x - 16, cy - 18), name, fill=ink)
        draw.text((x - 16, cy + 8), zout, fill=muted)

    return img


def save(name: str, img: Image.Image) -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    dest = OUT / name
    img.save(dest, optimize=True)
    print(f"wrote {dest} {img.size} {dest.stat().st_size}")


def main() -> None:
    # Control — canvas blocks only from light hero
    save("control.png", pad(crop_hero_canvas(HERO)))

    # Digital — prefer live light FSM clip; else drawn diagram
    live = OUT / "_digital_clip.png"
    if live.is_file() and live.stat().st_size > 8_000:
        clip = Image.open(live).convert("RGB")
        cw, ch = clip.size
        # Drop bottom strip with React Flow zoom controls
        clip = clip.crop((0, 0, cw, int(ch * 0.72)))
        save("digital.png", pad(clip, margin=0.08))
    else:
        save("digital.png", draw_fsm())

    # Circuit — pure schematic (no sandbox chrome)
    save("circuits.png", pad(Image.open(GOLD / "circuits" / "schematic.rlc_series.png"), margin=0.12))

    # Problem diagrams — block diagram visual
    save("diagrams.png", pad(Image.open(GOLD / "control" / "control.block_diagram.png"), margin=0.1))

    # Labs — visuals only (waveforms / curves), never settings panels
    rect = OUT / "_rectifier_wave.png"
    conv = OUT / "_converter_wave.png"
    save(
        "lab-rectifiers.png",
        pad(Image.open(rect if rect.is_file() else GOLD / "circuits" / "waveform.phasor.png"), margin=0.06),
    )
    save(
        "lab-converters.png",
        pad(Image.open(conv if conv.is_file() else GOLD / "control" / "control.step.png"), margin=0.06),
    )
    save("lab-protection.png", pad(Image.open(GOLD / "ed" / "power.dispatch_curve.png"), margin=0.08))
    save("lab-compensators.png", pad(Image.open(GOLD / "control" / "control.bode.png"), margin=0.08))


if __name__ == "__main__":
    main()
