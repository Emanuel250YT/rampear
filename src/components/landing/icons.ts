/*
 * Pixel-art icons for the landing, in the same pixel line as the Geist Pixel type and the stepped
 * button corners. Drawn on a 24-unit grid in 2-unit pixels with no anti-aliasing, filled in
 * currentColor, and shown at 24px so one pixel is exactly two screen pixels.
 *
 * Most come from Pixelarticons by Gerrit Halfmann (MIT, see THIRD_PARTY_NOTICES.md). arrowRight,
 * cardOff and shieldCheck are ours, on the same grid (the last two built from its card and shield).
 * Inline SVG strings, so a component can drop one in with set:html.
 */
const svg = (body: string) =>
  `<svg width="24" height="24" viewBox="0 0 24 24" fill="currentColor" shape-rendering="crispEdges" aria-hidden="true">${body}</svg>`;

/** Pixelarticons "card", crossed by a slash that leaves a one-pixel gap in the top edge. */
const cardOff = svg(
  '<path d="M4 4h2v2H4zm4 0h12v2H8zM4 18h16v2H4zM2 6h2v12H2zm18 0h2v12h-2z"/>' +
    '<path d="M2 2h2v2H2zm2 2h2v2H4zm2 2h2v2H6zm2 2h2v2H8zm2 2h2v2h-2zm2 2h2v2h-2zm2 2h2v2h-2zm2 2h2v2h-2zm2 2h2v2h-2zm2 2h2v2h-2z"/>',
);

/** Pixelarticons "shield" with a check inside it (offset one unit to sit on the shield's centre line). */
const shieldCheck = svg(
  '<path d="M4 2h16v2H4zM2 4h2v10H2zm18 0h2v10h-2zM4 14h2v2H4zm2 2h2v2H6zm4 4h4v2h-4zm10-6h-2v2h2zm-2 2h-2v2h2zm-2 2h-2v2h2zm-6 0H8v2h2z"/>' +
    '<path d="M7 10h2v2H7zm2 2h2v2H9zm2-2h2v2h-2zm2-2h2v2h-2zm2-2h2v2h-2z"/>',
);

export const icons = {
  /** Ours: an open arrow in the outline weight of the rest (Pixelarticons' own has a filled head). */
  arrowRight: svg('<path d="M4 11h16v2H4zm8-6h2v2h-2zm2 2h2v2h-2zm2 2h2v2h-2zm0 4h2v2h-2zm-2 2h2v2h-2zm-2 2h2v2h-2z"/>'),
  check: svg('<path d="M10 18H8v-2h2v2Zm-2-2H6v-2h2v2Zm4-2v2h-2v-2h2Zm-6 0H4v-2h2v2Zm8 0h-2v-2h2v2Zm2-2h-2v-2h2v2Zm2-2h-2V8h2v2Zm2-2h-2V6h2v2Z"/>'),
  /** The FAQ toggle: its vertical bar (.icon-plus__v) folds away when the answer opens. */
  plus: svg('<path d="M4 11h16v2H4z"/><path class="icon-plus__v" d="M11 4h2v16h-2z"/>'),
  noBalance: cardOff,
  price: svg('<path d="M16 22h-4v-2h4v2Zm-4-2h-2v-2h2v2Zm6 0h-2v-2h2v2Zm-8-2H8v-2h2v2Zm10 0h-2v-2h2v2ZM8 16H6v-2h2v2Zm14 0h-2v-4h2v4ZM6 14H4v-2h2v2Zm-2-2H2V4h2v8Zm16 0h-2v-2h2v2Zm-2-2h-2V8h2v2ZM8 8H6V6h2v2Zm8 0h-2V6h2v2Zm-2-2h-2V4h2v2Zm-2-2H4V2h8v2Z"/>'),
  ownAccount: svg('<path d="M2 2h20v2H2zM0 4h2v16H0zm22 0h2v16h-2zM2 20h20v2H2zM14 7h6v2h-6zm0 4h6v2h-6zm0 4h4v2h-4zM6 7h4v4H6zm0 6h4v2H6zm4 2h2v2h-2zm-6 0h2v2H4z"/>'),
  verify: shieldCheck,
  networks: svg(
    '<path d="M6 2h6v2H6zM4 4h2v2H4zm8 0h2v2h-2zm-8 8h2v2H4zm8 0h2v2h-2zm-6 2h6v2H6zM2 6h2v6H2zm12 0h2v6h-2z"/><path d="M14 8h4v2h-4zm-4 10h2v2h-2zm8-8h2v2h-2zm-6 10h2v2h-2zm6-2h2v2h-2z"/><path d="M12 20h6v2h-6zm-4-6h2v4H8zm12-2h2v6h-2zM7 6h4v2H7z"/><path d="M9 6h2v6H9zm6 8h2v4h-2zm-1-2h3v2h-3z"/>',
  ),
  code: svg('<path d="M11 18H9v-4h2v4Zm-4-1H5v-2h2v2Zm12-2v2h-2v-2h2ZM5 15H3v-2h2v2Zm16 0h-2v-2h2v2Zm-8-1h-2v-4h2v4ZM3 13H1v-2h2v2Zm20 0h-2v-2h2v2ZM5 11H3V9h2v2Zm16 0h-2V9h2v2Zm-6-1h-2V6h2v4ZM7 9H5V7h2v2Zm12 0h-2V7h2v2Z"/>'),
} as const;
