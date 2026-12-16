/*
 * Section grounds (SectionGround.astro): a section off screen gets data-idle, which pauses its card
 * loops (landing.css), so nothing animates where nobody looks. The grounds' own 3D renderers pause
 * by themselves (glyph-logo.ts).
 */
const visibility = new IntersectionObserver(
  (entries) => {
    for (const entry of entries) entry.target.toggleAttribute('data-idle', !entry.isIntersecting);
  },
  { rootMargin: '120px 0px' },
);

for (const ground of document.querySelectorAll<HTMLElement>('.ground')) {
  const section = ground.closest('section');
  if (section) visibility.observe(section);
}
