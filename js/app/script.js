/**
 * Performs a demonstration on a phone with a visible touch dot. It sends the same pointer and
 * click events a visitor's finger does; it never calls the engine.
 *
 *   const run = phone.script(controller.signal);
 *   await run.tap('play');              // a data-act name, any CSS selector, or an element
 *   await run.drag('wave', 0.6);        // 0…1 along a slider, {dx, dy}, a target, or an element
 *   await run.type('bookmark-name', 'The apple barrel');
 *   await run.wait(800);
 *   await run.until((state) => state.playing);
 *
 * Aborting rejects the pending step with an AbortError, releases the pointer and removes the dot.
 */
import { engine } from './engine.js';
import { clamp, reducedMotion } from './dom.js';

const POINTER = 9001;
const FIND_MS = 2000;

export const isAbort = (error) => error?.name === 'AbortError';

export function createScript(phone, signal = new AbortController().signal) {
  const layer = phone.el.querySelector('.ap-touch');
  let dot = null;
  let at = null; // dot position in unscaled screen pixels
  let release = null; // undoes a press in progress

  const abortError = () => new DOMException('The demonstration was stopped', 'AbortError');
  const check = () => { if (signal.aborted) throw abortError(); };

  function pause(ms) {
    return new Promise((resolve, reject) => {
      if (signal.aborted) return reject(abortError());
      const stop = () => { clearTimeout(id); reject(abortError()); };
      const id = setTimeout(() => { signal.removeEventListener('abort', stop); resolve(); }, ms);
      signal.addEventListener('abort', stop, { once: true });
      return undefined;
    });
  }

  signal.addEventListener('abort', () => {
    release?.();
    release = null;
    phone.scripting = false;
    const old = dot;
    dot = null;
    at = null;
    if (old) { old.dataset.state = 'gone'; setTimeout(() => old.remove(), 200); }
  }, { once: true });

  function lookup(target) {
    if (target instanceof Element) return target.isConnected ? target : null;
    const selector = /^\w[\w.-]*$/.test(target) ? `[data-act="${target}"]` : target;
    // The newest layer wins: "play" means the sheet's button while a sheet is open.
    // Only what is drawn counts: a screen may keep a hidden copy, such as the library's collapsed header.
    const drawn = (el) => { const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0; };
    return [...phone.el.querySelectorAll(selector)].filter((el) => !el.closest('[inert]') && drawn(el)).pop() ?? null;
  }

  async function find(target) {
    const until = performance.now() + FIND_MS;
    for (;;) {
      check();
      const el = lookup(target);
      if (el) return el;
      if (performance.now() > until) throw new Error(`Demo script: nothing to touch for "${target}" on ${phone.screen}`);
      await pause(40);
    }
  }

  /** Brings a row into view inside its own list. Never scrolls the page. */
  async function reveal(el) {
    const box = el.closest('[data-scroll]');
    if (!box) return;
    const scale = phone.scale;
    const a = el.getBoundingClientRect();
    const b = box.getBoundingClientRect();
    if (a.top >= b.top && a.bottom <= b.bottom) return;
    const top = box.scrollTop + (a.top - b.top - (b.height - a.height) / 2) / scale;
    box.scrollTo({ top, behavior: reducedMotion() ? 'instant' : 'smooth' });
    await pause(reducedMotion() ? 60 : 450);
  }

  function centre(el, fraction) {
    const r = el.getBoundingClientRect();
    const inset = (2 * r.width) / (el.offsetWidth || r.width);
    const x = fraction === undefined ? r.left + r.width / 2 : r.left + inset + clamp(fraction, 0, 1) * (r.width - 2 * inset);
    return { x, y: r.top + r.height / 2 };
  }

  const toScreen = ({ x, y }) => {
    const r = layer.getBoundingClientRect();
    return { x: (x - r.left) / phone.scale, y: (y - r.top) / phone.scale };
  };
  const place = (p) => { at = p; dot.style.transform = `translate(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px)`; };

  function ensureDot() {
    if (dot) return false;
    phone.scripting = true;
    dot = document.createElement('div');
    dot.className = 'ap-dot';
    dot.innerHTML = '<i></i>';
    layer.append(dot);
    return true;
  }

  async function travel(client) {
    check();
    const target = toScreen(client);
    const fresh = ensureDot();
    if (reducedMotion()) {
      // No journey: it leaves, and is at the target. The pauses keep the step readable.
      dot.dataset.state = 'gone';
      await pause(160);
      place(target);
      dot.dataset.state = 'shown';
      await pause(520);
      return;
    }
    if (fresh) {
      dot.style.transitionDuration = '0ms';
      place({ x: target.x + 36, y: target.y + 72 });
      dot.getBoundingClientRect(); // commit the start position
      dot.dataset.state = 'shown';
    }
    const distance = Math.hypot(target.x - at.x, target.y - at.y);
    const ms = distance < 2 ? 0 : Math.round(clamp(260 + distance * 0.9, 320, 720));
    dot.style.transitionDuration = `${ms}ms`;
    place(target);
    await pause(ms + 40);
  }

  function fire(el, type, { x, y }, buttons) {
    el.dispatchEvent(new PointerEvent(type, {
      bubbles: true, cancelable: true, composed: true, pointerId: POINTER, pointerType: 'touch', isPrimary: true,
      clientX: x, clientY: y, button: type === 'pointermove' ? -1 : 0, buttons, pressure: buttons ? 0.5 : 0,
    }));
  }

  function down(el, point) {
    dot.classList.add('is-down');
    el.classList.add('is-pressed');
    fire(el, 'pointerdown', point, 1);
    release = () => {
      fire(el, 'pointercancel', point, 0);
      el.classList.remove('is-pressed');
      dot?.classList.remove('is-down');
    };
  }
  function up(el, point) {
    release = null;
    fire(el, 'pointerup', point, 0);
    el.classList.remove('is-pressed');
    dot?.classList.remove('is-down');
  }

  /** The screen may have been drawn again while the dot was on its way: what stands there now, else what was there. */
  const now = (target, el) => lookup(target) ?? el;

  async function press(target, ms = 140) {
    let el = await find(target);
    await reveal(el);
    await travel(centre(el));
    el = now(target, el);
    const point = centre(el);
    down(el, point);
    await pause(ms);
    up(el, point);
    el.click();
    await pause(180);
  }

  async function drag(from, to, { duration = 900 } = {}) {
    let el = await find(from);
    await reveal(el);
    const slider = el.getAttribute('role') === 'slider';
    const thumb = slider ? el.apFraction : undefined; // where its thumb is, see slider.js
    const byDistance = to && typeof to === 'object' && !(to instanceof Element);
    const goal = typeof to === 'number' || byDistance ? null : await find(to);
    await travel(centre(el, thumb));
    el = now(from, el);
    // Measured only now: the page may have scrolled while the dot was on its way.
    const start = centre(el, slider ? el.apFraction : undefined);
    let end;
    if (goal) end = centre(goal);
    else if (byDistance) end = { x: start.x + (to.dx ?? 0) * phone.scale, y: start.y + (to.dy ?? 0) * phone.scale };
    else end = centre(el, to);
    place(toScreen(start));
    down(el, start);
    await pause(140);
    dot.style.transitionDuration = '0ms';
    const steps = reducedMotion() ? 1 : Math.max(2, Math.round(duration / 16));
    const began = performance.now();
    for (let i = 1; i <= steps;) {
      const t = steps === 1 ? 1 : clamp((performance.now() - began) / duration, 0, 1);
      const eased = t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2;
      const point = { x: start.x + (end.x - start.x) * eased, y: start.y + (end.y - start.y) * eased };
      place(toScreen(point));
      fire(el, 'pointermove', point, 1);
      if (t >= 1) break;
      await pause(16);
    }
    await pause(120);
    up(el, end);
    await pause(180);
  }

  async function type(target, text) {
    let el = await find(target);
    await travel(centre(el));
    el = now(target, el);
    // The field is not focused, so a phone does not raise its keyboard during a demonstration.
    el.classList.add('is-typing');
    release = () => el.classList.remove('is-typing');
    const write = (value) => {
      el.value = value;
      el.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertText' }));
    };
    write('');
    for (const letter of [...text]) {
      await pause(reducedMotion() ? 0 : 55);
      write(el.value + letter);
    }
    release();
    release = null;
    await pause(300);
  }

  function until(fn, { timeout = Infinity } = {}) {
    return new Promise((resolve, reject) => {
      if (signal.aborted) { reject(abortError()); return; }
      let timer = 0;
      const finish = (settle, value) => {
        off();
        clearInterval(poll);
        clearTimeout(timer);
        signal.removeEventListener('abort', stop);
        settle(value);
      };
      const stop = () => finish(reject, abortError());
      const test = () => { if (fn(engine.state, phone)) finish(resolve); };
      const off = engine.subscribe(test);
      const poll = setInterval(test, 100);
      if (Number.isFinite(timeout)) timer = setTimeout(() => finish(reject, new Error('Demo script: until() timed out')), timeout);
      signal.addEventListener('abort', stop, { once: true });
      test();
    });
  }

  return {
    press,
    drag,
    type,
    until,
    tap: (target) => press(target),
    wait: (ms) => pause(ms),
    /** Call when the demonstration is over: the dot fades out and focus handling returns to normal. */
    done() {
      phone.scripting = false;
      const old = dot;
      dot = null;
      at = null;
      if (old) { old.dataset.state = 'gone'; setTimeout(() => old.remove(), 200); }
    },
  };
}
