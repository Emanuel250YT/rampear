"""Build the site's copy of Geist Pixel with each glyph's pixels merged into a few outlines.

Geist Pixel draws every pixel of a glyph as its own square contour (about 10,500 contours in the
Latin file; "@" alone has 164). Chrome's first text layout in that face took about 3 s on the
landing, which held the first paint back. Merging the squares (a path union) keeps the exact same
shapes with about 280 contours, and the first layout drops to about 0.1 s.

Usage (needs fonttools, brotli and skia-pathops):
    python scripts/merge-pixel-font.py [source_dir] [out_dir]
Defaults: node_modules/@fontsource/geist-pixel/files -> src/assets/fonts
The font is under the SIL Open Font License 1.1 (no Reserved Font Name); src/assets/fonts keeps the
license beside the files.
"""

import os
import shutil
import sys

from fontTools.ttLib import TTFont
from fontTools.ttLib.removeOverlaps import removeOverlaps

SUBSETS = ("latin", "latin-ext")


def main() -> None:
    src = sys.argv[1] if len(sys.argv) > 1 else "node_modules/@fontsource/geist-pixel/files"
    out = sys.argv[2] if len(sys.argv) > 2 else "src/assets/fonts"
    os.makedirs(out, exist_ok=True)
    for subset in SUBSETS:
        source = os.path.join(src, f"geist-pixel-{subset}-400-normal.woff2")
        font = TTFont(source)
        before = sum(max(font["glyf"][name].numberOfContours, 0) for name in font.getGlyphOrder())
        removeOverlaps(font)
        after = sum(max(font["glyf"][name].numberOfContours, 0) for name in font.getGlyphOrder())
        font.flavor = "woff2"
        target = os.path.join(out, f"geist-pixel-{subset}.woff2")
        font.save(target)
        print(f"{subset}: {before} -> {after} contours, {os.path.getsize(source)} -> {os.path.getsize(target)} bytes")
    license_src = os.path.join(os.path.dirname(src.rstrip("/\\")), "LICENSE")
    shutil.copyfile(license_src, os.path.join(out, "OFL-geist-pixel.txt"))


if __name__ == "__main__":
    main()
