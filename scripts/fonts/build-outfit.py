"""Build the self-hosted Outfit subset served by the app (src/app/fonts/Outfit-Variable.woff2).

Development only: the app never runs this script and never fetches a font at runtime.

Source, downloaded once (not committed):
  https://github.com/google/fonts/raw/main/ofl/outfit/Outfit%5Bwght%5D.ttf
  SHA-256 fc7287273e66929776e2ba54f144fe699080bec29f61bf649d70d871468aeade
Licence: https://github.com/google/fonts/raw/main/ofl/outfit/OFL.txt, committed as
src/app/fonts/OFL-Outfit.txt.

fontTools lives in a virtual environment outside the repository, not in package.json. It needs
Python 3.11 or later (the macOS system python3 is 3.9); last built with Python 3.15:
  python3 -m venv ~/.venvs/demain-fonts
  ~/.venvs/demain-fonts/bin/pip install fonttools==4.69.1 brotli==1.2.1
  ~/.venvs/demain-fonts/bin/python scripts/fonts/build-outfit.py Outfit[wght].ttf \
    src/app/fonts/Outfit-Variable.woff2

What it does (DESIGN.md section 22, "Typography"):
  1. limits the wght axis to 300..500, the weights the app uses;
  2. keeps the characters the app writes, with every layout feature (tnum included);
  3. maps U+202F, the French thousands separator from Intl, to the glyph of U+00A0:
     Outfit draws U+202F 0.147 em wide and French amounts look glued;
  4. writes WOFF2, then reads the output back and checks the three points above.
"""

import hashlib
import io
import sys

from fontTools import subset
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont

SOURCE_SHA256 = "fc7287273e66929776e2ba54f144fe699080bec29f61bf649d70d871468aeade"
WEIGHTS = (300, 500)
NARROW_NBSP = 0x202F
NBSP = 0x00A0
UNICODES = [
    *range(0x0000, 0x0100),  # Basic Latin and Latin-1
    0x0131,
    0x0152,
    0x0153,
    0x02C6,
    0x02DA,
    0x02DC,
    *range(0x2000, 0x2070),  # General punctuation, U+202F included
    0x20AC,  # euro
    0x2122,
    *range(0x2190, 0x2194),  # arrows
    0x2212,  # minus sign
    0xFEFF,
]


def unicode_cmaps(font):
    return [table for table in font["cmap"].tables if table.isUnicode()]


def map_narrow_nbsp(font):
    for table in unicode_cmaps(font):
        if NBSP in table.cmap:
            table.cmap[NARROW_NBSP] = table.cmap[NBSP]


def check(path):
    font = TTFont(path)
    assert font.flavor == "woff2", "output is not WOFF2"
    cmaps = unicode_cmaps(font)
    assert cmaps, "no Unicode cmap subtable"
    for table in cmaps:
        assert table.cmap.get(NARROW_NBSP) == table.cmap.get(NBSP) is not None, (
            f"U+202F does not use the U+00A0 glyph in cmap ({table.platformID}, {table.platEncID})"
        )
    (axis,) = [a for a in font["fvar"].axes if a.axisTag == "wght"]
    assert (axis.minValue, axis.maxValue) == WEIGHTS, f"wght axis is {axis.minValue}..{axis.maxValue}"
    features = {record.FeatureTag for record in font["GSUB"].table.FeatureList.FeatureRecord}
    assert "tnum" in features, "tnum feature lost"


def main(source, output):
    with open(source, "rb") as file:
        digest = hashlib.sha256(file.read()).hexdigest()
    if digest != SOURCE_SHA256:
        sys.exit(f"unexpected source SHA-256 {digest}: update SOURCE_SHA256 and the header on purpose")

    font = instantiateVariableFont(TTFont(source), {"wght": WEIGHTS})
    # Reload the instance: the subsetter fails on its lazily built gvar (KeyError on empty glyphs).
    buffer = io.BytesIO()
    font.save(buffer)
    buffer.seek(0)
    font = TTFont(buffer)
    # Before subsetting, so the separate U+202F glyph is dropped as unused.
    map_narrow_nbsp(font)
    options = subset.Options()
    options.layout_features = ["*"]
    subsetter = subset.Subsetter(options)
    subsetter.populate(unicodes=UNICODES)
    subsetter.subset(font)
    font.flavor = "woff2"
    font.save(output)

    check(output)
    print(f"wrote {output}: wght {WEIGHTS[0]}..{WEIGHTS[1]}, U+202F -> U+00A0 glyph, tnum kept")


if __name__ == "__main__":
    if len(sys.argv) != 3:
        sys.exit("usage: build-outfit.py <Outfit[wght].ttf> <output.woff2>")
    main(sys.argv[1], sys.argv[2])
