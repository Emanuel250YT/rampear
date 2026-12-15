/*
 * Line icons for the landing (24px grid, stroke drawn in currentColor). Inline SVG strings, so a
 * component can drop one in with set:html.
 */
const svg = (body: string, size = 20) =>
  `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;

export const icons = {
  arrowUpRight: svg('<path d="M7 17L17 7M8 7h9v9"/>', 16),
  arrowRight: svg('<path d="M5 12h14M13 6l6 6-6 6"/>', 18),
  check: svg('<path d="M5 12.5l4.5 4.5L19 7.5"/>', 16),
  bank: svg('<path d="M3 10l9-6 9 6M5 10v8M9.5 10v8M14.5 10v8M19 10v8M3 21h18"/>'),
  noBalance: svg('<rect x="3" y="6" width="18" height="13" rx="3"/><path d="M3 10h18M16 15h2M4 4l16 17"/>'),
  price: svg('<path d="M20.6 13.4l-7.2 7.2a2 2 0 0 1-2.8 0L3 13V3h10l7.6 7.6a2 2 0 0 1 0 2.8z"/><circle cx="7.5" cy="7.5" r="1.5"/>'),
  ownAccount: svg('<circle cx="12" cy="8" r="4"/><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6"/><path d="M15.5 4.5l1.5 1.5 3-3"/>'),
  verify: svg('<path d="M12 3l8 3v6c0 4.5-3.4 8.3-8 9-4.6-.7-8-4.5-8-9V6z"/><path d="M8.5 12.2l2.4 2.4 4.8-5"/>'),
  networks: svg('<circle cx="12" cy="5" r="2.5"/><circle cx="5" cy="18" r="2.5"/><circle cx="19" cy="18" r="2.5"/><path d="M10.8 7.2L6.2 15.8M13.2 7.2l4.6 8.6M7.5 18h9"/>'),
  code: svg('<path d="M8 8l-4 4 4 4M16 8l4 4-4 4M13.5 5l-3 14"/>'),
} as const;
