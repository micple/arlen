/** Keeps the browser's own bar in the colour of the section at the top of the window. */
import { prefs } from './prefs.js';

const EMBER = '#DF3918';

export function initThemeColor() {
  const meta = document.querySelector('meta[name="theme-color"]');
  let top = document.getElementById('cover');
  const update = () => {
    meta.content = top.classList.contains('cloth') ? EMBER : getComputedStyle(top).backgroundColor;
  };
  const observer = new IntersectionObserver((entries) => {
    for (const entry of entries) if (entry.isIntersecting) top = entry.target;
    update();
  }, { rootMargin: '0px 0px -99% 0px' });
  for (const section of document.querySelectorAll('.cloth, .chapter, .features')) observer.observe(section);
  let asked = 0; // read with the next frame, which works out the styles anyway: in the press itself it would cost the whole page twice
  prefs.subscribe(() => { cancelAnimationFrame(asked); asked = requestAnimationFrame(update); });
}
