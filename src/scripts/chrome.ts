/*
 * Shared by every page on the landing layout: the language menu, the lazy ASCII logo, the
 * back-to-top button and the light/dark switch. The switch is flagged off (site.themeSwitch): the landing is dark only, so the
 * theme code runs only on a page that renders a toggle.
 */

const KEY = 'rampear-theme';
const root = document.documentElement;
const darkQuery = window.matchMedia('(prefers-color-scheme: dark)');
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

type Theme = 'light' | 'dark';

const current = (): Theme => (root.dataset.theme === 'dark' ? 'dark' : 'light');

function paintTheme(theme: Theme): void {
  root.dataset.theme = theme;
  for (const button of document.querySelectorAll<HTMLButtonElement>('[data-theme-toggle]')) {
    button.setAttribute('aria-label', (theme === 'dark' ? button.dataset.labelLight : button.dataset.labelDark) ?? '');
    button.setAttribute('aria-pressed', String(theme === 'dark'));
  }
  // The browser bar matches the page's top: the night ground.
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', '#030504');
}

const hasThemeSwitch = document.querySelector('[data-theme-toggle]') !== null;

/** Switches the theme; where the browser can, the new theme spreads in a circle from the button. */
function switchTheme(theme: Theme, from?: HTMLElement): void {
  try {
    localStorage.setItem(KEY, theme);
  } catch {}
  const start = document.startViewTransition?.bind(document);
  if (!start || reducedMotion.matches) return paintTheme(theme);
  let transition: ViewTransition;
  try {
    transition = start({ update: () => paintTheme(theme), types: ['theme'] });
  } catch {
    // Older engines take only a callback and no transition types: switch without the circle.
    return paintTheme(theme);
  }
  const box = from?.getBoundingClientRect();
  const x = box ? box.left + box.width / 2 : window.innerWidth / 2;
  const y = box ? box.top + box.height / 2 : 0;
  const radius = Math.hypot(Math.max(x, window.innerWidth - x), Math.max(y, window.innerHeight - y));
  void transition.ready.then(() => {
    root.animate(
      { clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${radius}px at ${x}px ${y}px)`] },
      { duration: 620, easing: 'cubic-bezier(0.05, 0.7, 0.1, 1)', pseudoElement: '::view-transition-new(root)' },
    );
  });
}

if (hasThemeSwitch) paintTheme(current());

document.addEventListener('click', (event) => {
  const target = event.target as HTMLElement;
  const toggle = target.closest<HTMLButtonElement>('[data-theme-toggle]');
  if (toggle) switchTheme(current() === 'dark' ? 'light' : 'dark', toggle);
  // A click outside an open language menu closes it.
  for (const menu of document.querySelectorAll<HTMLDetailsElement>('[data-lang-menu][open]')) {
    if (!menu.contains(target)) menu.open = false;
  }
});

document.addEventListener('keydown', (event) => {
  if (event.key !== 'Escape') return;
  for (const menu of document.querySelectorAll<HTMLDetailsElement>('[data-lang-menu][open]')) {
    menu.open = false;
    menu.querySelector('summary')?.focus();
  }
});

// Without a saved choice, follow the system when it changes.
darkQuery.addEventListener('change', (event) => {
  let saved: string | null = null;
  try {
    saved = localStorage.getItem(KEY);
  } catch {}
  if (hasThemeSwitch && saved !== 'light' && saved !== 'dark') paintTheme(event.matches ? 'dark' : 'light');
});

// The ASCII logo (hero, footer) loads only where a page has one.
if (document.querySelector('[data-glyph-logo]')) void import('@/scripts/glyph-logo');

// Back to top (Footer.astro): fixed at the bottom right, shown once the first screen has scrolled by.
const toTop = document.querySelector<HTMLButtonElement>('[data-top]');
if (toTop) {
  let queued = false;
  const update = (): void => {
    queued = false;
    toTop.toggleAttribute('data-shown', window.scrollY > window.innerHeight * 0.8);
  };
  window.addEventListener(
    'scroll',
    () => {
      if (queued) return;
      queued = true;
      requestAnimationFrame(update);
    },
    { passive: true },
  );
  update();
  toTop.addEventListener('click', () => {
    window.scrollTo({ top: 0, behavior: reducedMotion.matches ? 'auto' : 'smooth' });
    // Keyboard users land back at the top of the page too.
    document.querySelector<HTMLElement>('.logo')?.focus({ preventScroll: true });
  });
}
