#!/usr/bin/env python3
"""Render the original Maison Ora demo marks into deterministic embedded PNGs.

Uses only the repository's bundled SIL OFL Cormorant Garamond and DM Sans
(assets/licenses/*-OFL.txt) and original drawn geometry. No external media,
tracing, or client artwork. Example-only marks; not a trademark clearance.
Requires Pillow; pass --root and --output to render without changing checkout.
"""
import argparse
import base64
import io
import json
from pathlib import Path
from PIL import Image, ImageChops, ImageDraw, ImageFont

S = 3
INK = "#211E1B"
PAPER = "#F6F1E9"
ACCENT = "#CA4225"
SAND = "#E2C6A4"

def spaced(draw, text, font, x, y, gap):
    widths = [draw.textlength(char, font=font) for char in text]
    cursor = x - (sum(widths) + gap * (len(text) - 1)) / 2
    for char, width in zip(text, widths):
        draw.text((cursor, y), char, fill=255, font=font, anchor="la")
        cursor += width + gap

def solid(mask, colour):
    piece = Image.new("RGBA", mask.size, colour)
    piece.putalpha(mask)
    return piece

def crop(image, pad):
    bounds = image.getchannel("A").getbbox()
    x0, y0, x1, y1 = bounds
    return image.crop((max(0, x0-pad), max(0, y0-pad),
                       min(image.width, x1+pad), min(image.height, y1+pad)))

def wordmark(fonts, ink, ornament):
    size = (540*S, 230*S)
    letters = Image.new("L", size, 0)
    draw = ImageDraw.Draw(letters)
    serif = ImageFont.truetype(str(fonts / "CormorantGaramond_400Regular.ttf"), 171*S)
    sans = ImageFont.truetype(str(fonts / "DMSans_400Regular.ttf"), 24*S)
    # Deliberate central editorial lock-up: widely tracked Maison, then ORA.
    # The small terracotta/sand lozenge is original geometric ornament.
    spaced(draw, "MAISON", sans, 270*S, 9*S, 9*S)
    spaced(draw, "ORA", serif, 270*S, 35*S, 8*S)
    lines = Image.new("L", size, 0)
    d = ImageDraw.Draw(lines)
    y = 212*S
    d.line((192*S, y, 256*S, y), fill=255, width=2*S)
    d.line((284*S, y, 348*S, y), fill=255, width=2*S)
    d.polygon([(270*S, y-5*S), (275*S, y), (270*S, y+5*S), (265*S, y)], fill=255)
    if ink == ornament:
        # Every non-transparent pixel in this stored monochrome artwork has
        # the same RGB colour, including anti-aliased edge pixels.
        mask = ImageChops.lighter(letters, lines).resize((540,230), Image.Resampling.LANCZOS)
        return crop(solid(mask, ink), 10)
    image = Image.alpha_composite(solid(letters, ink), solid(lines, ornament))
    return crop(image.resize((540, 230), Image.Resampling.LANCZOS), 10)

def monogram(fonts):
    # A distinct OR seal: original nested oval ring and serif R, not a
    # cropped wordmark or generated first-letter placeholder.
    mask = Image.new("L", (240*S, 240*S), 0)
    d = ImageDraw.Draw(mask)
    d.ellipse((39*S, 14*S, 201*S, 222*S), outline=255, width=5*S)
    d.ellipse((48*S, 23*S, 192*S, 213*S), outline=255, width=1*S)
    font = ImageFont.truetype(str(fonts / "CormorantGaramond_400Regular.ttf"), 142*S)
    d.text((120*S, 116*S), "R", font=font, fill=255, anchor="mm")
    d.polygon([(120*S, 199*S), (124*S, 203*S), (120*S, 207*S), (116*S, 203*S)], fill=255)
    return crop(solid(mask.resize((240,240), Image.Resampling.LANCZOS), PAPER), 9)

def encode(image):
    out = io.BytesIO()
    image.save(out, format="PNG", optimize=True)
    return "data:image/png;base64," + base64.b64encode(out.getvalue()).decode("ascii")

def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--root", type=Path, default=Path(__file__).resolve().parents[1])
    parser.add_argument("--output", type=Path)
    args = parser.parse_args()
    fonts = args.root / "assets/builtin/fonts"
    art = dict(primary=wordmark(fonts, PAPER, SAND),
               reversed=wordmark(fonts, INK, ACCENT),
               monogram=monogram(fonts),
               monochrome=wordmark(fonts, INK, INK))
    output = args.output or args.root / "frontend/src/features/brand/maisonOraArtwork.ts"
    urls = {key:encode(image) for key,image in art.items()}
    # Emit source text rather than a runtime canvas or a binary dependency.
    output.write_text(
        "// Original Verso Maison Ora sample-only PNG marks. Generated from\n"
        "// bundled SIL OFL typefaces and original geometry by scripts/render-maison-ora-logos.py.\n"
        "// These are four distinct stored artworks; user logos are never modified or recoloured.\n"
        "export const maisonOraArtwork = " + json.dumps(urls, indent=2) + " as const\n",
        encoding="utf-8")
    for key,image in art.items():
        print(key, image.size, len(urls[key]))

if __name__ == "__main__":
    main()
