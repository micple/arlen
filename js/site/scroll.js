/** In-page travel: near targets scroll smoothly, far ones and reduced motion jump. Focus follows. */
import { reducedMotion } from './reduced-motion.js';

const SMOOTH_LIMIT = 2.5; // windows; past this a smooth scroll is a blur of eight chapters

/**
 * This visit's history entries: number → { y, pressed }: where the page last stood there and what was pressed to leave it.
 * A reload empties it; then the browser's own memory of the place serves alone.
 */
const entries = new Map();
let here = history.state?.entry ?? 0; // 0: an entry no jump has numbered yet
const note = (what) => entries.set(here, { ...entries.get(here), ...what });

/**
 * The entry being left keeps the visitor's place, so it is closed before the page moves: the browser stores the scroll
 * position with it at pushState, and gives it back on Back, on Forward and after a reload.
 */
function leave(id) {
  here = history.state?.entry ?? Date.now();
  note({ y: scrollY, pressed: document.activeElement });
  history.replaceState({ ...history.state, entry: here }, '');
  here += 1;
  entries.delete(here); // an older visit's way forward ends here
  history.pushState({ entry: here }, '', `#${id}`);
}

/**
 * goTo('folder')  scrolls to the section and moves focus to its heading.
 * Returns false when there is no such id.
 */
export function goTo(id, { push = true } = {}) {
  const target = document.getElementById(id);
  if (!target) return false;
  document.documentElement.classList.remove('cover-first'); // a jump needs every true height
  const away = Math.abs(target.getBoundingClientRect().top - parseFloat(getComputedStyle(target).scrollMarginTop)) > 2;
  if (push && (away || location.hash !== `#${id}`)) leave(id);
  const far = Math.abs(target.getBoundingClientRect().top) > innerHeight * SMOOTH_LIMIT;
  target.scrollIntoView({ behavior: far || reducedMotion() ? 'instant' : 'smooth', block: 'start' });
  const heading = target.matches('h1, h2, h3') ? target : target.querySelector('h1, h2');
  heading?.focus({ preventScroll: true });
  return true;
}

/** Wholly in the window and not under the dock. */
function inSight(el) {
  if (!el?.isConnected || el === document.body || el.closest('[inert]') || !el.checkVisibility({ visibilityProperty: true })) return false;
  if (el.matches('.skip:not(.skip--phone)')) return scrollY <= 12; // above the window only until it has the focus (base.css)
  const { top, bottom } = el.getBoundingClientRect();
  const dock = document.querySelector('.dock[data-shown]');
  return top >= 0 && bottom <= (dock && !dock.contains(el) ? dock.getBoundingClientRect().top : innerHeight);
}
const IN_WORDS = ':is(main, footer) :is(a[href], button):not([data-stage] *, .skip)';
/**
 * Puts the focus where the visitor can see it, without moving the page: on `wanted`; or where it is; or else on a heading,
 * a control beside the words, the dock. `leaving`: a part of the page that is going away and must not keep it.
 */
export function refocus(wanted, leaving) {
  const { activeElement } = document;
  const good = (el) => !leaving?.contains(el) && inSight(el);
  const next = [wanted, activeElement].find(good)
    ?? ['h1[tabindex], h2[tabindex]', IN_WORDS, '.dock__contents'].flatMap((list) => [...document.querySelectorAll(list)]).find(good);
  if (next || wanted) (next ?? wanted).focus({ preventScroll: true }); else activeElement?.blur();
}
/** The same while the page may still be travelling: looked at again wherever it comes to rest in the next moments. */
export function refocusOnTheWay(wanted, leaving) {
  refocus(wanted, leaving);
  let placed = document.activeElement;
  const again = () => {
    if (document.activeElement !== placed) return; // the visitor has moved on
    refocus(undefined, leaving);
    placed = document.activeElement;
  };
  addEventListener('scrollend', again);
  setTimeout(() => removeEventListener('scrollend', again), 1500);
}

export function initScroll() {
  document.addEventListener('click', (event) => {
    const link = event.target.closest?.('a[href^="#"]');
    if (!link || event.defaultPrevented || event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    if (goTo(link.getAttribute('href').slice(1))) event.preventDefault();
  });
  addEventListener('scroll', () => note({ y: scrollY }), { passive: true });
  // Back or Forward: the browser puts the page where it was, except now and then (137 px off in chapter 11), so it is checked.
  // The focus follows, and never moves the page.
  addEventListener('popstate', ({ state }) => {
    here = state?.entry ?? 0;
    if (!here) return; // an address typed by hand: the browser's own business
    const { y, pressed } = entries.get(here) ?? {};
    requestAnimationFrame(() => {
      if (y !== undefined && Math.abs(scrollY - y) > 1) scrollTo({ top: y, behavior: 'instant' });
      refocus(pressed);
    });
  });
}
