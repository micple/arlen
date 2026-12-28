/** Loads each section[data-chapter]'s module shortly before the visitor reaches it. */
import config from '../../site.config.js';
import { t, lang, onLang } from './i18n.js';
import { prefs } from './prefs.js';
import { reducedMotion, onReducedMotion } from './reduced-motion.js';
import { goTo } from './scroll.js';
import { createShowcase } from './showcase.js';

/** What every module gets, chapters and site chrome alike. */
export const shared = { t, lang, onLang, prefs, reducedMotion, onReducedMotion, goTo, config };

let restoredChapter;

function context(root) {
  const mounts = [...root.querySelectorAll('[data-stage]')];
  const stage = mounts[0];
  return {
    ...shared,
    id: root.dataset.chapter,
    root,
    stage,
    stages: Object.fromEntries(mounts.map((element) => [element.dataset.stage || 'main', element])),
    slot: (name) => root.querySelector(`[data-slot="${name}"]`),
    showcase: (options) => createShowcase({ root, stage }, root === restoredChapter ? { ...options, autoplay: false } : options),
  };
}

async function load(root) {
  const { chapter } = root.dataset;
  try {
    const { default: mount } = await import(`../chapters/${chapter}.js`);
    await mount(context(root));
    root.dataset.mounted = '';
  } catch (error) {
    console.error(`[chapters] "${chapter}" could not start; its words stay`, error);
  }
}

/** Resolves in a new task after the next frame is drawn. The timeout is for hidden tabs, which draw none. */
export const breathe = () => new Promise((resolve) => {
  requestAnimationFrame(() => setTimeout(resolve, 0));
  setTimeout(resolve, 250);
});

const waiting = new Set();
let working = false;
/** One chapter at a time, the nearest first, with a pause in between: a phone is a lot of drawing. */
async function work() {
  if (working) return;
  working = true;
  const page = document.documentElement.style;
  while (waiting.size) {
    const distance = (el) => {
      const { top, bottom } = el.getBoundingClientRect();
      return Math.max(top - innerHeight, -bottom, 0);
    };
    const next = [...waiting].reduce((a, b) => (distance(b) < distance(a) ? b : a));
    waiting.delete(next);
    // A phone is measured at full size before it is fitted. The browser would "correct" the page for that one moment
    // (108 px on a jump to the chapter below) and not take it back. The stage's own height is reserved, so nothing needs correcting.
    page.overflowAnchor = 'none';
    await load(next);
    await breathe();
    page.overflowAnchor = '';
  }
  working = false;
}

export function initChapters() {
  let restoring = performance.getEntriesByType?.('navigation')[0]?.type === 'reload';
  const observer = new IntersectionObserver((entries) => {
    // Keep the listener's paused position visible on reload. “Show me” still works.
    if (restoring) {
      restoredChapter = document.elementFromPoint(innerWidth / 2, innerHeight / 2)?.closest('section[data-chapter]');
      restoring = false;
    }
    for (const { isIntersecting, target } of entries) {
      if (!isIntersecting) continue;
      observer.unobserve(target);
      waiting.add(target);
    }
    work();
  }, { rootMargin: '100% 0px' });
  for (const section of document.querySelectorAll('section[data-chapter]')) observer.observe(section);
}
