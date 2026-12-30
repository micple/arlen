/**
 * Showcases: a chapter's short scripted demonstration, performed on the real replica.
 * See docs/site-api.md for the contract. Rules kept here so no chapter has to:
 *   plays by itself once, when the stage is centred and mostly visible for 600 ms;
 *   never by itself where the acting area is taller than the window, after the visitor has used
 *   the stage, while the visitor's book is playing (ruling 23), or with reduced motion; a run that starts by itself never moves the page;
 *   stops the instant the visitor presses a pointer or key in the stage, moves the keyboard into it,
 *   uses anything else on the page, when the stage leaves the window, the window's width changes or
 *   the page is hidden; one at a time across the page;
 *   leaves no trace: every run is a rehearsal (js/app/rehearsal.js). Whatever ends it, the visitor's own
 *   state comes back and then the chapter's reset() runs. Only a press on a control in the stage keeps what is there.
 *   Asked for by keyboard, a run never leaves the focus out of sight: it moves to "Stop" in the bar and back again.
 *   It ends with "Stop", with Escape, or when the focus arrives in the stage.
 */
import { engine } from '../app/engine.js';
import { beginRehearsal, isRehearsing } from '../app/rehearsal.js';
import { t, onLang } from './i18n.js';
import { reducedMotion } from './reduced-motion.js';
import { refocusOnTheWay } from './scroll.js';

const LABELS = {
  ready: { en: 'Show me', pl: 'Pokaż' },
  running: { en: 'Stop', pl: 'Zatrzymaj pokaz' },
  again: { en: 'Show me again', pl: 'Pokaż jeszcze raz' },
};
/** Beside the button once a run has ended or was stopped: the same sentence in every chapter. */
const INVITE = { en: 'Try it. This phone works like the real app.', pl: 'Wypróbuj. Ten telefon działa jak prawdziwa aplikacja.' };
const BAR_STOP = { en: 'Stop', pl: 'Zatrzymaj' }; // one line in the slim bar; its accessible name is the whole label
const VISIBLE = 0.6;
const DWELL = 600;
const MODIFIERS = new Set(['Shift', 'Control', 'Alt', 'Meta', 'CapsLock']);

const all = new Set();
let active = null;
/** The visitor's own book is playing, aloud or on the silent clock; a demonstration's does not count. */
const listening = () => !isRehearsing() && (engine.state.playing || engine.state.waiting); // also in the silence between two chapters

/* ---- one bar in the dock's place while a showcase runs: always in narrow windows (contract C2; .show-bar in chrome.css),
   in wide ones from the moment "Stop" beside the words is not wholly in sight. It names the chapter; the steps are
   for screen readers only, in the control's own live region (the owner's ruling of 29.12.2026, docs/spec2/COPY3-RULINGS.md) ---- */

const narrow = matchMedia('(max-width: 1023.98px)');
const LINGER = 1800; // ms the invitation stays in the bar after a full run, so it can be read
let bar = null;
let lingering = 0;
let lent = null; // the dock's control that had the focus when the bar covered it; it gets it back

function buildBar() {
  const el = document.createElement('div');
  el.className = 'show-bar';
  el.inert = true;
  const words = document.createElement('p');
  words.className = 'show-bar__words'; // not a live region: the control's own one speaks, at every width
  const stop = document.createElement('button');
  stop.type = 'button';
  stop.className = 'button button--quiet show-bar__stop';
  stop.addEventListener('click', () => active?.stop());
  el.append(words, stop);
  document.getElementById('dock').append(el); // #dock carries the theme of the ground under it
  // The mark needs the player; it is loaded by now, and the bar does without it if it is not.
  import('./now-playing.js').then(({ createBars }) => el.prepend(createBars({ size: 24 })), () => {});
  return { el, words, stop };
}
function showBar(text, { running = true } = {}) {
  clearTimeout(lingering);
  bar ??= buildBar();
  if (bar.words.textContent !== text) bar.words.textContent = text;
  bar.words.toggleAttribute('data-long', text.length > (innerWidth < 400 ? 34 : 44));
  bar.stop.textContent = t(BAR_STOP);
  bar.stop.setAttribute('aria-label', t(LABELS.running));
  bar.stop.hidden = !running;
  bar.el.inert = !running;
  bar.el.setAttribute('data-on', '');
  if (running && document.activeElement?.closest('.dock')) {
    lent = document.activeElement;
    bar.stop.focus({ preventScroll: true });
  }
  document.documentElement.setAttribute('data-showing', '');
}
function hideBar() {
  clearTimeout(lingering);
  bar?.el.removeAttribute('data-on'); // the words stay while it fades
  document.documentElement.removeAttribute('data-showing');
  const { activeElement } = document;
  if (lent && (activeElement === document.body || bar.el.contains(activeElement))) refocusOnTheWay(lent, bar.el);
  lent = null;
  if (bar) bar.el.inert = true;
}

/* ---- "That part of the app is not in this preview" (contract R4) ---- */

/* The line under the phone says it. Where that line is off the window or behind the dock, the bar shows the same words.
   The bar is inert here, so only the line speaks to a screen reader. */
document.addEventListener('ap:note', ({ detail: { text, line } }) => {
  if (active) return; // the bar belongs to the showcase
  const { top, bottom } = line.getBoundingClientRect();
  const dock = document.querySelector('.dock[data-shown]')?.offsetHeight ?? 0;
  const gap = dock ? parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--dock-gap')) || 0 : 0;
  if (top >= 0 && bottom <= innerHeight - dock - gap) return;
  showBar(text, { running: false });
  lingering = setTimeout(hideBar, 4000);
});
document.addEventListener('ap:note-end', () => { if (!active) hideBar(); });

export const stopActive = () => active?.stop();

/* ---- anything else the visitor uses acts on their own state, so it is put back before the control hears the press ---- */

// [data-scroll] is a list the keyboard can scroll: focusable, but pressing its empty ground uses nothing.
const CONTROL = 'a[href], button, input, select, textarea, label, summary, [role="slider"], [role="button"], [role="switch"], [tabindex="0"]:not([data-scroll])';
/** In a stage: something the visitor can operate, not the empty ground, a scrim or a list's background. */
const operates = (el) => Boolean(el instanceof Element && el.closest(`${CONTROL}, [role="radio"], [role="option"], [role="tab"], [role="menuitem"], [data-grab]`));
const elsewhere = (event) => {
  if (!active || !event.isTrusted || !(event.target instanceof Element)) return;
  if (event.type === 'keydown' && event.key !== 'Enter' && event.key !== ' ' && !event.key.startsWith('Arrow')) return;
  if (bar?.el.contains(event.target) || active.owns(event.target) || !event.target.closest(CONTROL)) return;
  active.stop({ show: false });
};
addEventListener('pointerdown', elsewhere, { capture: true, passive: true });
addEventListener('keydown', elsewhere, { capture: true });
// Escape ends any run. So does Tab from the bar: the focus goes back to "Show me again" and moves on from there.
addEventListener('keydown', (event) => {
  if (!active || !event.isTrusted || event.repeat) return;
  if (event.key === 'Escape' || (event.key === 'Tab' && bar?.el.contains(event.target))) active.stop();
}, { capture: true });
addEventListener('pagehide', stopActive);
// Back and Forward: the browser moves the page, and nothing here may move it after that.
addEventListener('popstate', () => active?.stop({ show: false }));
let width = innerWidth;
addEventListener('resize', () => { // a phone's address bar changes only the height
  if (innerWidth === width) { active?.look(); return; }
  width = innerWidth;
  stopActive();
});

/** Resolves after ms; rejects with an AbortError the moment the signal fires. */
export function sleep(ms, signal) {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) return reject(signal.reason);
    const onAbort = () => {
      clearTimeout(timer);
      reject(signal.reason);
    };
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

/** Share of the stage on screen, measured against the window when the stage is the taller one. */
function visibleShare(stage) {
  const { top, bottom, height } = stage.getBoundingClientRect();
  const seen = Math.min(bottom, innerHeight) - Math.max(top, 0);
  return Math.max(0, seen) / Math.max(1, Math.min(height, innerHeight));
}
function centred(stage) {
  const { top, bottom } = stage.getBoundingClientRect();
  return top <= innerHeight / 2 && bottom >= innerHeight / 2 && visibleShare(stage) >= VISIBLE;
}

/** The window above the dock or the bar, with a little air. */
const visibleHeight = () => innerHeight - 88;
/** An element's place on screen. A phone's last 32 px are its empty note line (docs/kit-api.md). */
function areaOf(el) {
  const { top, bottom } = el.getBoundingClientRect();
  return { top, bottom: el.matches('[data-phone]') ? bottom - 32 : bottom };
}
function fits(el) {
  const { top, bottom } = areaOf(el);
  return bottom - top <= visibleHeight();
}
/** Narrow windows ask for the whole area on screen, because a run that starts by itself will not scroll to the rest. */
function inSight(el) {
  const { top, bottom } = areaOf(el);
  if (narrow.matches) return fits(el) && top >= -8 && bottom <= innerHeight - 72;
  // On a wide window a stage can be stretched to the height of the words beside it; the phone is what counts.
  return fits(el.querySelector('[data-phone]') ?? el) && centred(el);
}

const FOLLOW = 280; // ms: a dot travels for at least 320 before it presses
/**
 * Follows the demonstration's finger while the visitor watches a stage taller than the window.
 * A dot's transform is its destination, written when it sets off (js/app/script.js, and the two chapters with their
 * own dot), so the page arrives before the press. Any input of the visitor's calls `stop`.
 */
function followDot(stage, { stop, ignore, acting }) {
  let frame = 0;
  function bring(dot) {
    // A pressed finger keeps its place in the window: a page moving under a drag would chase it out of sight.
    if (dot.classList.contains('is-down')) return;
    const layer = dot.offsetParent;
    const at = /translate\(([-\d.]+)px, ([-\d.]+)px\)/.exec(dot.style.transform);
    if (!layer || !at) return;
    const box = layer.getBoundingClientRect();
    const y = box.top + Number(at[2]) * (box.width / (layer.offsetWidth || 1));
    // Half of a 48 px control and 24 px of air on either side of the finger.
    const low = innerHeight - 64 - 48;
    const by = y < 48 ? y - 48 : y > low ? y - low : 0;
    if (Math.abs(by) < 1) return;
    cancelAnimationFrame(frame);
    const from = scrollY;
    if (reducedMotion()) { scrollTo({ top: from + by, behavior: 'instant' }); return; }
    const began = performance.now();
    const step = (now) => {
      const part = Math.min(1, Math.max(0, (now - began) / FOLLOW));
      scrollTo({ top: from + by * (1 - (1 - part) ** 3), behavior: 'instant' });
      if (part < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
  }
  const dots = new MutationObserver((changes) => {
    const moved = new Set(changes.map((change) => change.target).filter((el) => el.matches('[class$="dot"], [class*="dot "]')));
    for (const dot of moved) bring(dot);
  });
  dots.observe(stage, { subtree: true, attributes: true, attributeFilter: ['style'] });

  const began = performance.now();
  const leave = (event) => {
    if (!event.isTrusted || event.repeat || MODIFIERS.has(event.key)) return;
    if (event.type === 'pointerdown' && acting(event.target)) return; // the stage's own listener decides
    // The buttons that stop a run do it themselves; other keys count even while the focus is still on "Show me".
    if (ignore(event.target) && (event.type === 'pointerdown' || event.key === 'Enter' || event.key === ' ')) return;
    // The last glide of the wheel that brought the visitor to the button is not an answer to the run.
    if (event.type === 'wheel' && performance.now() - began < 300) return;
    stop(event);
  };
  const inputs = ['pointerdown', 'wheel', 'keydown'];
  for (const type of inputs) addEventListener(type, leave, { capture: true, passive: true });
  return () => {
    cancelAnimationFrame(frame);
    dots.disconnect();
    for (const type of inputs) removeEventListener(type, leave, { capture: true });
  };
}

/**
 * Puts what is about to move where it can be followed. Narrow windows: its lower edge just above the bar, because a
 * phone's controls are at its foot. Wide ones: in the middle of the room above the dock, when it is not all there already.
 */
function scrollToStage(stage, view, before) {
  const phone = stage.querySelector('[data-phone]');
  const room = visibleHeight();
  const target = view ?? (phone && (narrow.matches || !fits(stage)) ? phone : stage);
  const box = areaOf(target);
  const end = box.bottom;
  if (box.top >= 0 && end <= room) return false;
  let by = end - room;
  if (end - box.top <= room && !narrow.matches) by = (box.top + end - room) / 2;
  else if (view && end - box.top > room) by = box.top - 16;
  if (Math.abs(by) < 8) return false;
  before(by);
  scrollBy({ top: by, behavior: reducedMotion() ? 'instant' : 'smooth' });
  return true;
}

/** Brings a control of the page's own above the dock and below the top edge, when it is not there already. */
function reveal(el) {
  const { top, bottom } = el.getBoundingClientRect();
  const by = top < 24 ? top - 96 : bottom > visibleHeight() - 8 ? bottom - visibleHeight() + 40 : 0;
  if (by) scrollBy({ top: by, behavior: 'instant' }); // the visitor pressed a key: nothing to wait for
}
const hiddenFromView = (el, by = 0) => {
  const { top, bottom } = el.getBoundingClientRect();
  return top - by < 0 || bottom - by > innerHeight - 64;
};
/** Not wholly in the window, or with a part behind the dock, once the page has moved down by `by`. */
function isCut(el, by) {
  const { left, right, top, bottom } = el.getBoundingClientRect();
  if (top - by < 0 || bottom - by > innerHeight) return true;
  const dock = document.querySelector('.dock[data-shown]')?.getBoundingClientRect();
  return Boolean(dock) && bottom - by > dock.top && right > dock.left && left < dock.right;
}

function buildControl() {
  const root = document.createElement('div');
  root.className = 'showcase';
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'button button--quiet showcase__button';
  const labels = Object.keys(LABELS).map((state) => {
    const label = document.createElement('span');
    label.className = 'showcase__label';
    label.dataset.state = state;
    button.append(label);
    return label;
  });
  // Heard, not seen: every step of the run, and the invitation after it.
  const words = document.createElement('p');
  words.className = 'showcase__caption visually-hidden';
  words.setAttribute('aria-live', 'polite');
  // Seen, not heard: the invitation. Its room is kept while it is not shown.
  const invite = document.createElement('p');
  invite.className = 'showcase__invite';
  invite.setAttribute('aria-hidden', 'true');
  root.append(button, words, invite);
  return { root, button, labels, words, invite };
}

/**
 * @param {{ root: Element, stage: Element }} chapter
 * @param {{ run: (signal: AbortSignal, tools: { caption: Function, sleep: Function }) => Promise<void>,
 *           reset?: () => void,  puts back what the chapter keeps outside the stores, see docs/design-spec.md R1
 *           mount?: Element, watch?: Element[], view?: Element, autoplay?: boolean }  view: the part of the stage it plays in} options
 */
export function createShowcase({ root, stage }, { run, reset, mount, watch = [], view, autoplay = true }) {
  const control = buildControl();
  const place = view ?? stage; // where the demonstration is performed
  let state = 'ready';
  let controller = null;
  let rehearsal = null;
  let settled = Promise.resolve();
  let captionText = '';
  let used = false; // the visitor has operated the stage
  let autoplayed = !autoplay;
  let onScreen = false;
  let held = false; // in view while the visitor's book played: a pause does not start it, only coming into view again
  let dwell = 0;
  let deciding = 0;
  let byKey = false; // asked for from the keyboard
  let barred = false; // the bar carries "Stop", on any window and to the end of the run, because the page's own has left it
  const acting = (el) => el instanceof Element && !control.root.contains(el) && [stage, ...watch].some((part) => part.contains(el));

  const caption = (text = '') => {
    captionText = text;
    control.words.textContent = text ? t(text) : '';
    if (!controller) return;
    if (!barred && outOfSight()) barred = true;
    if (narrow.matches || barred) showBar(t(`${root.id}.title`)); // which chapter is showing itself
  };
  const render = () => {
    for (const label of control.labels) {
      label.textContent = t(LABELS[label.dataset.state]);
      label.toggleAttribute('data-on', label.dataset.state === state);
    }
    control.invite.textContent = t(INVITE);
    caption(captionText);
  };
  const setState = (next) => {
    state = next;
    control.invite.toggleAttribute('data-on', state === 'again');
    for (const label of control.labels) label.toggleAttribute('data-on', label.dataset.state === state);
  };

  /** Would the page's own "Stop" be cut by the window or the dock, `by` px further down the page? */
  const outOfSight = (by = 0) => !narrow.matches && isCut(control.button, by);
  /**
   * The page carries "Stop" away: the bar takes over, before a travel that is known (`by`).
   * With the focus on "Show me", it moves to "Stop" in the bar, there and in narrow windows.
   */
  function handOver(by = 0) {
    if (!controller) return;
    if (!barred && outOfSight(by)) {
      barred = true;
      caption(captionText);
    }
    if (!byKey || document.activeElement !== control.button || !hiddenFromView(control.button, by)) return;
    if (!barred) {
      barred = true;
      caption(captionText);
    }
    bar.stop.focus({ preventScroll: true });
  }
  const onScroll = () => handOver();
  /** The run is over: from the bar the focus goes back to "Show me again". `show`: and the page with it. */
  function takeBack({ show }) {
    removeEventListener('scroll', onScroll);
    barred = false;
    if (!lent && bar?.el.contains(document.activeElement)) {
      if (byKey && show) {
        control.button.focus({ preventScroll: true });
        reveal(control.button);
      }
      refocusOnTheWay(control.button, bar.el); // the key that ended the run may be scrolling the page away as well
    } else if (byKey && show && document.activeElement === control.button) reveal(control.button);
    byKey = false;
  }

  /** The visitor's own state comes back, then the chapter's page-side pieces. `keep`: the visitor took the stage over. */
  function finish({ keep = false } = {}) {
    if (!rehearsal) return;
    const mine = rehearsal;
    rehearsal = null;
    clearTimeout(deciding);
    if (keep) { mine.keep(); return; }
    mine.restore();
    try { reset?.(); } catch (error) { console.error(`[showcase] ${root.id}: reset() failed`, error); }
  }

  /** `then`: 'restore', 'keep', or 'wait' while a finger on the stage may still turn out to be scrolling the page. */
  function stop(then = 'restore', { show = true } = {}) {
    if (!controller) { if (then !== 'wait') finish({ keep: then === 'keep' }); return; }
    const stopped = controller;
    controller = null;
    if (active === api) active = null;
    setState('again');
    caption(INVITE);
    stopped.abort();
    if (then !== 'wait') finish({ keep: then === 'keep' });
    takeBack({ show });
    hideBar();
  }

  async function bringIntoView(signal) {
    if (!scrollToStage(stage, view, handOver)) return;
    // Until the page has come to rest: two looks in a row at the same place.
    for (let last = NaN, still = 0, waited = 0; still < 2 && waited < 1500; waited += 80) {
      still = last === scrollY ? still + 1 : 0;
      last = scrollY;
      await sleep(80, signal);
    }
  }

  /** Only `asked` (the visitor pressed "Show me") may move the page. A run that starts by itself, or from a script, never does. */
  async function play({ asked = false, key = false } = {}) {
    if (controller) return;
    active?.stop();
    for (const other of all) other.settle(); // a finger still down on another stage
    active = api;
    rehearsal = beginRehearsal();
    autoplayed = true;
    const mine = (controller = new AbortController());
    const { signal } = mine;
    // A caption arriving from a stopped or finished script must not overwrite the invitation or the next one's.
    const tools = { caption: (text) => { if (controller === mine) caption(text); }, sleep: (ms) => sleep(ms, signal) };
    byKey = key;
    addEventListener('scroll', onScroll, { passive: true });
    setState('running');
    caption();
    const previous = settled;
    settled = (async () => {
      let unfollow = null;
      try {
        await Promise.race([previous, sleep(1000, signal)]); // let a stopped script unwind first
        if (asked) await bringIntoView(signal);
        const phone = stage.querySelector('[data-phone]');
        if (asked && !(fits(place) && (!phone || fits(phone)))) {
          unfollow = followDot(stage, { stop: (event) => stop('restore', { show: event.type === 'keydown' }), ignore: (el) => control.root.contains(el) || bar?.el.contains(el), acting });
          signal.addEventListener('abort', unfollow, { once: true });
        }
        await run(signal, tools);
      } catch (error) {
        if (!signal.aborted && error?.name !== 'AbortError') console.error(`[showcase] ${root.id} failed`, error);
      } finally {
        unfollow?.();
      }
    })();
    await settled;
    if (controller !== mine) return; // stopped; already tidied
    controller = null;
    if (active === api) active = null;
    finish();
    setState('again');
    caption(INVITE);
    const inBar = narrow.matches || barred;
    takeBack({ show: true });
    if (inBar && !lent) {
      showBar(t(INVITE), { running: false });
      lingering = setTimeout(hideBar, LINGER);
    } else hideBar();
    for (const other of all) other.consider();
  }

  /** Starts or cancels the 600 ms wait before the one automatic run. */
  function consider() {
    if (!onScreen) held = false;
    else if (listening() && inSight(place)) held = true;
    const eligible = onScreen && !held && !listening() && !autoplayed && !used && !active && !document.hidden && !reducedMotion() && inSight(place) && !acting(document.activeElement);
    if (!eligible) {
      clearTimeout(dwell);
      dwell = 0;
    } else if (!dwell) {
      dwell = setTimeout(() => {
        dwell = 0;
        // Not while the keyboard is in the dock: the bar would take it away.
        if (document.activeElement?.matches('.dock :focus-visible')) return;
        if (inSight(place) && !active && !listening() && !acting(document.activeElement) && !used && !document.hidden) play();
      }, DWELL);
    }
  }

  let onControl = false; // where the last press in the stage landed
  /** A press on nothing put another screen under the finger: its click must not work a control of that screen. */
  function swallowClick() {
    const eat = (event) => { if (event.isTrusted && acting(event.target)) { event.stopPropagation(); event.preventDefault(); } };
    addEventListener('click', eat, { capture: true, once: true });
    setTimeout(() => removeEventListener('click', eat, { capture: true }), 400);
  }

  // Only the visitor's own input counts: a script's synthetic events have isTrusted === false.
  // A finger that lands on the stage to scroll the page stops a run, but is not "using" the stage.
  for (const element of [stage, ...watch]) {
    const mine = (event) => event.isTrusted && !control.root.contains(event.target);
    element.addEventListener('pointerdown', (event) => {
      if (!mine(event)) return;
      // A finger may only be scrolling the page past the stage: its lifting tells (pointerup or pointercancel).
      const touch = event.pointerType === 'touch';
      onControl = operates(event.target);
      const ours = rehearsal !== null;
      stop(touch ? 'wait' : onControl ? 'keep' : 'restore', { show: false });
      if (!touch) used = true;
      else if (rehearsal) { // a run was open: if the finger's lifting is never heard, decide without it
        clearTimeout(deciding);
        deciding = setTimeout(() => { if (!controller) finish({ keep: onControl }); }, 10000);
      }
      if (ours && !touch && !onControl) swallowClick();
      consider();
    }, { capture: true, passive: true });
    element.addEventListener('pointerup', (event) => {
      if (!mine(event)) return;
      used = true;
      if (!rehearsal || controller) return;
      finish({ keep: onControl });
      if (!onControl) swallowClick();
    }, { capture: true, passive: true });
    element.addEventListener('pointercancel', (event) => {
      if (event.isTrusted && !controller) finish(); // a run that began under the finger is not this finger's to end
    }, { capture: true, passive: true });
    // The keyboard arrives: the run would redraw the control under it. What was there before comes back, and it stays put.
    element.addEventListener('focusin', (event) => {
      if (controller && !control.root.contains(event.target)) stop();
    });
    element.addEventListener('keydown', (event) => {
      if (!mine(event) || MODIFIERS.has(event.key)) return;
      const uses = event.key === 'Enter' || event.key === ' ' || event.key.startsWith('Arrow');
      used = true;
      stop(uses ? 'keep' : 'restore');
    }, { capture: true });
  }

  new IntersectionObserver((entries) => {
    const was = onScreen;
    onScreen = entries.at(-1).isIntersecting;
    if (onScreen && !was) addEventListener('scroll', consider, { passive: true });
    if (!onScreen && was) {
      removeEventListener('scroll', consider);
      // A page moved for the visitor's keyboard may leave the stage behind for a moment; a visitor who scrolls on does not come back.
      if (controller) stop('restore', { show: false });
    }
    consider();
  }).observe(stage);

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) stop();
    consider();
  });
  engine.subscribe((state, prev) => { if (state.playing && !prev.playing) consider(); });

  // A click without a pointer (detail 0) comes from the keyboard or from an assistive tool.
  control.button.addEventListener('click', (event) => {
    if (controller) { stop(); return; }
    // Safari leaves the focus where it was, perhaps on a control of the phone. The script's screens would move it about,
    // and a focus moving in the stage is a visitor arriving by keyboard.
    if (acting(document.activeElement)) control.button.focus({ preventScroll: true });
    play({ asked: true, key: event.detail === 0 });
  });
  onLang(render);
  narrow.addEventListener('change', () => {
    if (!controller) return;
    if (!narrow.matches && !barred) hideBar();
    caption(captionText);
  });
  render();
  (mount ?? root.querySelector('[data-showcase]') ?? root).append(control.root);

  const api = {
    /** For a chapter that decides by itself when to begin. Like autoplay, only where the whole phone can be seen. */
    play() {
      const area = view ?? stage.querySelector('[data-phone]') ?? stage;
      return fits(area) ? play() : undefined;
    },
    stop: (options) => stop('restore', options),
    settle: () => { if (!controller) finish(); },
    look: () => handOver(),
    owns: (el) => control.root.contains(el) || acting(el),
    consider,
    get running() {
      return controller !== null;
    },
  };
  all.add(api);
  consider();
  return api;
}
