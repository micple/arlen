/** Site entry. Order matters only here: language first, then everything that writes text. */
import './prefs.js';
import './i18n.js';
import { initBack } from './back.js';
import { breathe, initChapters, shared } from './chapters.js';
import { initScroll } from './scroll.js';
import { initThemeColor } from './theme-color.js';
import { initThemeSwitch } from './theme-switch.js';

/** Contrast themes (forced colours) have two stylesheets of their own: asked for only where one is on, now or later. */
const contrast = matchMedia('(forced-colors: active)');
let dressed = null;
function dress() {
  if (!contrast.matches) return null;
  dressed ??= Promise.all(['app', 'site'].map((part) => new Promise((resolve) => {
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = `css/${part}/forced-colors.css`;
    link.onload = link.onerror = resolve; // without it the page goes on in the browser's own forced colours
    document.head.append(link);
  })));
  return dressed;
}
dress();
contrast.addEventListener('change', dress);

/** The dock and the Contents sheet are extras: if one fails, the page goes on without it. */
async function chrome(name) {
  try {
    const { default: mount } = await import(`./${name}.js`);
    await mount?.({ ...shared, root: document.getElementById('dock') });
  } catch (error) {
    console.error(`[site] ${name} could not start`, error);
  }
}

/** The first layout was the cover alone (.cover-first in layout.css). The sections below it follow, one per frame. */
async function drawTheRest() {
  const first = document.documentElement.classList;
  if (!first.contains('cover-first')) return;
  const sections = document.querySelectorAll('.chapter, .features, .back');
  for (const section of sections) {
    section.style.contentVisibility = 'visible';
    await breathe();
  }
  first.remove('cover-first');
  for (const section of sections) section.style.contentVisibility = '';
}

initScroll();
initBack();
initThemeColor();
initThemeSwitch();
addEventListener('keydown', () => import('./focus-guard.js').catch(() => {}), { once: true, capture: true, passive: true });
// One piece of work per task: the words are on screen first, then the replicas arrive.
await breathe();
// The cover's opening waits for the contrast styles, but not for a network that has stopped.
if (contrast.matches) await Promise.race([dress(), new Promise((resolve) => { setTimeout(resolve, 1500); })]);
initChapters();
await breathe();
await drawTheRest();
await chrome('contents');
await breathe();
await chrome('dock');
