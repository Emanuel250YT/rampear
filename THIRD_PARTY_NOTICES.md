# Third-party notices

## Fonts

Geist Pixel and Geist Mono (The Geist Project Authors, Vercel), SIL Open Font License 1.1.

- Geist Mono is bundled from `@fontsource-variable/geist-mono`.
- Geist Pixel is a modified copy: the glyphs of `@fontsource/geist-pixel` with each one's pixels
  merged into a few outlines (same shapes, far faster text layout). The files, made by
  `scripts/merge-pixel-font.py`, are in `src/assets/fonts/` with the license
  (`OFL-geist-pixel.txt`). The font declares no Reserved Font Name.

## Network logos

See `public/logos/networks/SOURCES.md`.

## 3D models

The section grounds (`public/models/*-points.bin`, drawn by `src/scripts/glyph-logo.ts`) are points
sampled from 3D models by `scripts/model-points.py`. Three come from Poly Haven
(https://polyhaven.com/models) under CC0 1.0 (public domain, no attribution required; credited
anyway):

- `register-points.bin`: Cash Register 01, by Joe Seabuhr.
- `ladder-points.bin`: Wooden Ladder, by Miroslav Turura.
- `bulb-points.bin`: Lightbulb 01, by Josh Dean.

The coin, padlock, key and skyline are modelled by that script, and so is every section's scene
(`public/models/*-scene.bin` and `*-flow.bin`); the logo is ours.

## Icons

The landing's pixel icons (`src/components/landing/icons.ts`) are Pixelarticons by Gerrit
Halfmann (https://github.com/halfmage/pixelarticons, version 2.4.2): check, plus, label, contact
and coins as published, card and shield as the base of two of our own. The arrow is ours.

MIT License

Copyright (c) 2019 Gerrit Halfmann

Permission is hereby granted, free of charge, to any person obtaining a copy of this software and
associated documentation files (the "Software"), to deal in the Software without restriction,
including without limitation the rights to use, copy, modify, merge, publish, distribute,
sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all copies or
substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT
NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND
NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM,
DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT
OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.
