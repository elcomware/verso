"""Regenerate with --write after replacing a bundled typeface. Requires fontTools and Brotli."""
from itertools import groupby
from pathlib import Path
import argparse

from fontTools.ttLib import TTFont


root = Path(__file__).resolve().parents[2]
output = root / "src/features/typography/fontCoverage.ts"
fonts = root / "../assets/builtin/fonts"
families = {
    "Inter": "Inter_*",
    "Montserrat": "Montserrat_*",
    "LiberationSerif": "LiberationSerif-Regular",
    "DM": "DMSans_*",
    "CormorantGaramond": "CormorantGaramond_400Regular",
    "CormorantGaramondItalic": "CormorantGaramond_400Regular_Italic",
    "Display": "BodoniModa_400Regular",
    "Narrow": "BarlowCondensed_*",
    "Mono": "DMMono_400Regular",
    "SpaceGrotesk": "space-grotesk.woff2",
    "Manrope": "manrope.woff2",
    "PlayfairDisplay": "playfair-display.woff2",
    "Fraunces": "fraunces.woff2",
    "Caveat": "caveat.woff2",
    "CinzelDecorative": "CinzelDecorative_400Regular",
    "GreatVibes": "GreatVibes_400Regular",
    "Parisienne": "Parisienne_400Regular",
    "Prata": "Prata_400Regular",
    "Marcellus": "Marcellus_400Regular",
    "DMSerifDisplay": "DMSerifDisplay_400Regular",
    "BebasNeue": "BebasNeue_400Regular",
    "Unbounded": "Unbounded_Variable",
    "BricolageGrotesque": "BricolageGrotesque_Variable",
}


def ranges(pattern):
    if pattern.endswith(".woff2"):
        slug = pattern[:-6]
        paths = [root / "node_modules/@fontsource-variable" / slug / "files" / f"{slug}-latin-wght-normal.woff2"]
    else:
        paths = sorted(fonts.glob(pattern + ".ttf"))
    if not paths:
        raise ValueError("No fonts found for " + pattern)
    maps = []
    for path in paths:
        with TTFont(path) as face:
            maps.append(sorted(face.getBestCmap()))
    if any(points != maps[0] for points in maps):
        raise ValueError("Coverage differs between styles. Split the table for " + pattern)
    for _, group in groupby(enumerate(maps[0]), key=lambda pair: pair[1] - pair[0]):
        points = [r"\u{%x}" % value for _, value in group]
        yield points[0] if len(points) == 1 else points[0] + "-" + points[-1]


def generate():
    yield "// Generated from the Unicode cmaps of the bundled editor fonts."
    yield "// To update, run python3 tests/helpers/font-coverage.py --write from frontend."
    yield "// Each expression matches the first character absent from that face."
    yield "export const unsupported = {"
    for name, pattern in families.items():
        yield "  " + name + ": /[^" + "".join(ranges(pattern)) + "]/u,"
    yield "} as const"


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--write", action="store_true")
    contents = "\n".join(generate()) + "\n"
    if parser.parse_args().write:
        output.write_text(contents, encoding="utf8")
    elif output.read_text(encoding="utf8") != contents:
        raise SystemExit("Bundled glyph coverage is stale.")
