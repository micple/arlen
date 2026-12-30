/** The header's light and dark button, on both pages. The icon follows <html data-theme> in base.css. */
import { prefs } from './prefs.js';

export function initThemeSwitch() {
  const button = document.querySelector('[data-theme-switch]');
  const draw = () => button.setAttribute('aria-pressed', String(prefs.resolvedTheme() === 'dark'));
  button.addEventListener('click', () => prefs.set({ theme: prefs.resolvedTheme() === 'dark' ? 'light' : 'dark' }));
  prefs.subscribe(draw);
  draw();
}
