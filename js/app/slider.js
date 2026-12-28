/**
 * One slider behaviour for the wave, the book track, the speed slider and chapter progress.
 * Mouse: jumps on press, then tracks 1:1. Touch: a tap or a sideways drag moves it, while a
 * vertical swipe still scrolls the page. Keys: arrows, Page Up/Down, Home, End.
 *
 *   const s = createSlider(el, {
 *     value: () => number, set: (value, context) => void, text: (value) => string,
 *     min, max: number or () => number, step, page, begin: () => context, paint: (0…1) => void });
 *   s.update();   // after state changed
 */
import { clamp, setAttr } from './dom.js';

const THUMB_INSET = 2; // half of the 4 dp thumb: the travel is the width minus one thumb
const SLOP = 5;
const QUIET_MS = 15000; // while playing, refresh the spoken value rarely

export function createSlider(el, options) {
  const read = (v) => (typeof v === 'function' ? v() : v);
  const min = () => read(options.min) ?? 0;
  const max = () => read(options.max) ?? 1;
  let active = null; // { id, context, x, moved, rect }
  let painted = -1;
  let spokenAt = 0;

  el.setAttribute('role', 'slider');
  if (!el.hasAttribute('tabindex')) el.tabIndex = 0;

  function speak() {
    const value = clamp(options.value(), min(), max());
    const digits = options.step < 1 ? 2 : 0;
    setAttr(el, 'aria-valuemin', Number(min().toFixed(digits)));
    setAttr(el, 'aria-valuemax', Number(max().toFixed(digits)));
    setAttr(el, 'aria-valuenow', Number(value.toFixed(digits)));
    setAttr(el, 'aria-valuetext', options.text(value));
    spokenAt = performance.now();
  }

  function update({ quiet = false } = {}) {
    const span = max() - min();
    const p = span > 0 ? clamp((options.value() - min()) / span, 0, 1) : 0;
    if (p !== painted) { painted = p; el.apFraction = p; options.paint(p); }
    if (!quiet || performance.now() - spokenAt > QUIET_MS) speak();
  }

  function seekTo(clientX) {
    const { rect, context } = active;
    const inset = (THUMB_INSET * rect.width) / (el.offsetWidth || rect.width);
    const p = clamp((clientX - rect.left - inset) / Math.max(1, rect.width - 2 * inset), 0, 1);
    options.set(min() + p * (max() - min()), context);
  }

  function start() {
    active.moved = true;
    try { el.setPointerCapture(active.id); } catch { /* scripted pointer */ }
    el.classList.add('is-dragging');
  }

  function end() {
    active = null;
    el.classList.remove('is-dragging');
    speak();
  }

  el.addEventListener('pointerdown', (event) => {
    if (active || event.button > 0) return; // one finger at a time
    active = { id: event.pointerId, context: options.begin?.(), x: event.clientX, moved: false, rect: el.getBoundingClientRect() };
    if (event.pointerType !== 'touch') { start(); seekTo(event.clientX); }
  });
  el.addEventListener('pointermove', (event) => {
    if (!active || event.pointerId !== active.id) return;
    if (!active.moved) {
      if (Math.abs(event.clientX - active.x) < SLOP) return;
      start();
    }
    seekTo(event.clientX);
  });
  el.addEventListener('pointerup', (event) => {
    if (!active || event.pointerId !== active.id) return;
    if (!active.moved) seekTo(event.clientX); // a tap
    end();
  });
  for (const type of ['pointercancel', 'lostpointercapture']) {
    el.addEventListener(type, (event) => {
      // Touch captures the pressed child by itself; taking that over bubbles its "lost" event through here.
      if (type === 'lostpointercapture' && event.target !== el) return;
      if (active && event.pointerId === active.id) end();
    });
  }

  el.addEventListener('keydown', (event) => {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    const { step, page } = options;
    const value = options.value();
    const next = {
      ArrowRight: value + step, ArrowUp: value + step, ArrowLeft: value - step, ArrowDown: value - step,
      PageUp: value + page, PageDown: value - page, Home: min(), End: max(),
    }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    options.set(clamp(next, min(), max()), options.begin?.());
    speak();
  });
  el.addEventListener('focus', speak);

  return { update, get dragging() { return Boolean(active?.moved); } };
}

/** Markup of the app's thick Material slider (speed, chapter progress). Paint it with paintTrack(). */
export const TRACK = '<span class="ap-track-rest"></span><span class="ap-track-on"></span><span class="ap-track-dot"></span><span class="ap-thumb-rail"><i class="ap-thumb"></i></span>';

/** Track pieces keep 6 dp clear of the thumb, as Material draws them. clip-path, so nothing reflows. */
export function trackPainter(el) {
  const on = el.querySelector('.ap-track-on');
  const rest = el.querySelector('.ap-track-rest');
  const rail = el.querySelector('.ap-thumb-rail');
  const dot = el.querySelector('.ap-track-dot');
  return (p) => {
    // Both track pieces are (100% - 4px) wide, so the thumb centre is at p * 100% of them.
    const x = `${(p * 100).toFixed(4)}%`;
    on.style.clipPath = `inset(0 calc(100% - ${x} + 8px) 0 0 round 8px 2px 2px 8px)`;
    rest.style.clipPath = `inset(0 0 0 calc(${x} + 8px) round 2px 8px 8px 2px)`;
    rail.style.transform = `translateX(${x})`;
    dot.hidden = p > 0.94; // the thumb is on top of it
  };
}
