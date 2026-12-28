/**
 * Focus in view is a rule of the page: after a key press the focused control ends up whole in the window, above the
 * dock, whatever moved it (docs/round4-contract.md, ruling 22). main.js loads this file at the first key press.
 *
 * It waits until the control stands still and moves the page only when something of it is out of sight. The kit's own
 * corrections (js/app/focus.js) come first and leave nothing to do here. A pointer, a wheel or a key that scrolls
 * ends the watch: then the page is the visitor's.
 */
import { byKeyboard } from '../app/focus.js';
import { reducedMotion } from './reduced-motion.js';

const WATCH = 1200; // ms after a key press or a change of focus. Measured with motion on: the last movement comes within 700
const STILL = 100; // ms in one place: it has arrived
const EDGE = 8; // room for the focus ring, as in js/app/focus.js
const TRIES = 3; // corrections for one key press
const SCROLLS = /^(Page(Up|Down)|Home|End|Arrow\w+)$/;
const QUIET = new Set(['Shift', 'Control', 'Alt', 'Meta', 'CapsLock']);
const LOCAL = /^(localhost|127\.0\.0\.1)$/.test(location.hostname);

let until = 0;
let frame = 0;
let tries = 0;
let down = false; // a pointer is pressed
let on = true; // the last input was a key that works a control, not one that scrolls
let from = null; // what had the focus when the key went down
let was = null; // { el, top, left }: the last look
let since = 0;

function stop() {
  on = false;
  cancelAnimationFrame(frame);
  frame = 0;
}
function watch() {
  if (!on || down || !byKeyboard()) return;
  until = performance.now() + WATCH;
  frame ||= requestAnimationFrame(look);
}

function look(now) {
  frame = 0;
  const el = document.activeElement;
  if (el && el !== document.body) {
    const { top, left } = el.getBoundingClientRect();
    if (el !== was?.el || Math.abs(top - was.top) > 0.5 || Math.abs(left - was.left) > 0.5) {
      was = { el, top, left };
      since = now;
    } else if (now - since >= STILL) {
      since = now; // looked at again after as long, in case the dock or a box around it has changed
      if (tries < TRIES && bring(el)) tries += 1;
    }
  }
  if (now < until) frame = requestAnimationFrame(look); else report(el);
}

/** The place that lost the focus has to be mended, not hidden: said while developing only. */
function report(el) {
  if (!LOCAL || !from || !document.hasFocus()) return;
  const lost = !el || el === document.body;
  if (lost || el.closest('[inert]') || el.checkVisibility?.({ visibilityProperty: true }) === false) {
    console.warn('[focus-guard] the focus was lost', lost ? 'to <body>' : 'on something hidden', 'coming from', from);
  }
}

/** How far to scroll for a..b to stand between low and high. What is longer than the room begins where the room begins. */
function way(a, b, low, high, before, after) {
  if (b - a > high - low) return a - low;
  if (a < low - 1) return Math.max(a - low - before, b - high);
  return b > high + 1 ? Math.min(b - high + after, a - low) : 0;
}
function scroll(box, left, top) {
  if (Math.abs(left) < 1 && Math.abs(top) < 1) return false;
  const { scrollLeft, scrollTop } = box;
  box.scrollBy({ left, top, behavior: reducedMotion() ? 'instant' : 'auto' });
  return box.scrollLeft !== scrollLeft || box.scrollTop !== scrollTop;
}

/** First the lists around it, from the nearest, then the page. True when something has moved. */
function bring(el) {
  if (visualViewport?.offsetTop > 1) return false; // enlarged, or over an on-screen keyboard: the browser keeps it in view
  const page = document.scrollingElement;
  let moved = false;
  let fixed = getComputedStyle(el).position === 'fixed';
  for (let box = el.parentElement; box && box !== document.body && !fixed; box = box.parentElement) {
    const style = getComputedStyle(box);
    fixed = style.position === 'fixed';
    if (!/auto|scroll/.test(style.overflow)) continue;
    const a = el.getBoundingClientRect();
    const b = box.getBoundingClientRect();
    const k = b.width / (box.offsetWidth || 1) || 1; // a phone may be drawn smaller than it is
    const x = way(a.left, a.right, b.left, b.right, EDGE, EDGE);
    const y = way(a.top, a.bottom, b.top, b.bottom, EDGE + (parseFloat(style.scrollPaddingTop) || 0) * k, EDGE);
    moved = scroll(box, x / k, y / k) || moved;
  }
  if (fixed) return moved;
  const a = el.getBoundingClientRect();
  const pad = getComputedStyle(page);
  const low = parseFloat(pad.scrollPaddingTop) || 0;
  let high = innerHeight;
  for (const bar of document.querySelectorAll('.dock[data-shown], .show-bar[data-on]')) { // their place, not where they are on the way to it
    if (a.right > bar.offsetLeft && a.left < bar.offsetLeft + bar.offsetWidth) high = Math.min(high, bar.offsetTop);
  }
  const air = Math.max(0, high - innerHeight + (parseFloat(pad.scrollPaddingBottom) || 0)) + EDGE;
  return scroll(page, 0, way(a.top, a.bottom, low, high, EDGE, air)) || moved;
}

/** Does this key scroll what is there, instead of working the control? */
function scrolls(event) {
  if (event.defaultPrevented || event.target.closest?.('input, select, textarea')) return false;
  return SCROLLS.test(event.key) || (event.key === ' ' && !event.target.closest?.('button, summary'));
}

addEventListener('keydown', (event) => {
  if (!event.isTrusted || QUIET.has(event.key)) return;
  if (event.ctrlKey || event.metaKey || event.altKey) { stop(); return; }
  on = true;
  tries = 0;
  from = event.key === 'Tab' || document.activeElement === document.body ? null : document.activeElement;
  watch();
  setTimeout(() => { if (scrolls(event)) stop(); }); // when everyone has heard the key
}, { capture: true, passive: true });
addEventListener('focusin', watch); // a sheet that took its time to load
addEventListener('pointerdown', () => { down = true; stop(); }, { capture: true, passive: true });
for (const type of ['pointerup', 'pointercancel']) addEventListener(type, () => { down = false; }, { capture: true, passive: true });
for (const type of ['wheel', 'touchmove']) addEventListener(type, stop, { capture: true, passive: true });
watch(); // the key press that asked for this file
