/**
 * A page with a library is loaded again when its language changes: the other language has other books and other recordings (js/app/edition.js).
 * The other pages change their words in place.
 *
 *   turnPages()   from now on a change of the language loads this page again: i18n.js, where the page names both sets of recordings, and kit.js
 *   turned        this page view is the same page in the other language: { i, inside, focus, lang }, or null
 *
 * The visitor stays where they were: at the same part of the page (i), just as far into it (inside). The place goes over in sessionStorage. The last inline
 * script of index.html takes it out, so that it counts once, and puts the page there before the first paint; settle() does it again when the fonts have
 * come, unless the visitor has moved.
 */
import { prefs } from './prefs.js';

const KEY = 'arlen-site:turn:v1';
const PARTS = '.cover, .chapter, .features, .back';

export const turned = window.arlenTurned ?? null;

/** The part of the page at the top of the window, and how far into it, as a share of its height. */
function place() {
  const parts = [...document.querySelectorAll(PARTS)];
  const i = parts.findLastIndex((el) => el.getBoundingClientRect().top <= 1);
  if (i < 0) return { i: 0, inside: 0 };
  const { top, height } = parts[i].getBoundingClientRect();
  return { i, inside: height ? -top / height : 0 };
}
/** What was pressed, to give it the focus again: the link of the header, or the dock's button for the sheet of contents. */
const pressed = () => {
  const { activeElement: el } = document;
  return el?.matches('[data-set-lang]') ? 'switch' : el?.closest('.contents') ? 'contents' : null;
};

let leaving = false;
function turn(lang) {
  if (leaving) return;
  leaving = true;
  try {
    sessionStorage.setItem(KEY, JSON.stringify({ ...place(), focus: pressed(), lang }));
    history.scrollRestoration = 'manual'; // the browser's own memory is of a page with other heights
  } catch { /* no storage: the browser puts the page about where it was */ }
  const url = new URL(location.href);
  // The address decides where it names a language, and has to where nothing can be stored.
  if (url.searchParams.has('lang') || !prefs.remembered()) {
    url.searchParams.set('lang', lang);
    if (!prefs.remembered()) url.searchParams.set('theme', prefs.resolvedTheme());
    history.replaceState(history.state, '', url);
  }
  location.reload();
}

function settle() {
  // Given back to the browser once the page is whole: earlier it would still put the page at the pixel it had in the other language.
  const giveBack = () => setTimeout(() => { history.scrollRestoration = 'auto'; }, 300);
  if (document.readyState === 'complete') giveBack(); else addEventListener('load', giveBack, { once: true });
  const still = scrollY;
  document.fonts.ready.then(() => { if (Math.abs(scrollY - still) < 2) window.arlenPlace?.(turned); });
  if (turned.focus === 'switch') document.querySelector(`[data-set-lang="${turned.lang}"]`)?.focus({ preventScroll: true });
}

export function turnPages() {
  prefs.turnWith(turn);
  if (turned) settle();
}
