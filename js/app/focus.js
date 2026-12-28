/** Keyboard focus in the replicas: it goes where the visitor went, and is never dropped to <body>. */
const FOCUSABLE = 'button, input, select, textarea, a[href], [tabindex="0"]';
const MODIFIERS = new Set(['Shift', 'Control', 'Alt', 'Meta', 'CapsLock']);

const EDGE = 8; // room for the focus ring
const RING = 5; // the same inside a phone's own list, which cuts off what stands out of it

let keys = false;
addEventListener('keydown', (event) => { if (event.isTrusted && !MODIFIERS.has(event.key)) keys = true; }, { capture: true, passive: true });
addEventListener('pointerdown', (event) => { if (event.isTrusted) keys = false; }, { capture: true, passive: true });
/** Was the visitor's last action a key? */
export const byKeyboard = () => keys;

const usable = (el) => el.isConnected && !el.closest('[inert]') && el.getClientRects().length > 0;

export function firstControl(box) {
  const wanted = box.querySelector('[data-autofocus]');
  if (wanted && usable(wanted)) return wanted;
  if (box.getAttribute('role') === 'menu') return box.firstElementChild;
  return [...box.querySelectorAll(FOCUSABLE)].find((el) => el.tabIndex >= 0 && usable(el)) ?? null;
}

/** For a control that is still in its place but no longer shown: the one before it in the smallest group that has any, else the group's first. */
export function neighbour(el, within) {
  for (let at = el.parentElement; at && within.contains(at); at = at.parentElement) {
    const all = [...at.querySelectorAll(FOCUSABLE)].filter((x) => x !== el && x.tabIndex >= 0 && usable(x));
    if (all.length) return all.findLast((x) => x.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_FOLLOWING) ?? all[0];
  }
  return null;
}

/**
 * After a key moved the focus: scrolls the page, and the list the control is in, only if the control is outside.
 * The page's own scroll-padding says what the dock covers. A pointer never causes this.
 */
function bringIntoView(el) {
  const list = el.closest('[data-scroll], .ap-player');
  if (list && list !== el) {
    const a = el.getBoundingClientRect();
    const b = list.getBoundingClientRect();
    const k = b.height / (list.offsetHeight || 1) || 1;
    const top = a.top - RING * k;
    const by = top < b.top ? top - b.top : Math.min(top - b.top, Math.max(0, a.bottom + RING * k - b.bottom));
    if (Math.abs(by) > 0.5) list.scrollTop += by / k;
  }
  const strip = el.closest('[data-strip]'); // a row that scrolls sideways
  if (strip) {
    const a = el.getBoundingClientRect();
    const b = strip.getBoundingClientRect();
    const k = b.width / (strip.offsetWidth || 1) || 1;
    const by = Math.min(0, a.left - RING * k - b.left) || Math.max(0, a.right + RING * k - b.right);
    if (Math.abs(by) > 0.5) strip.scrollLeft += by / k;
  }
  let { top, bottom } = el.getBoundingClientRect();
  // A sheet or a screen still arriving counts where it will be, not where it is.
  const box = el.closest('.ap-sheet, .ap-view');
  const now = box?.getBoundingClientRect();
  const home = box?.parentElement.getBoundingClientRect();
  if (now?.height && home.height) {
    const sheet = box.matches('.ap-sheet');
    const k = sheet ? 1 : home.height / now.height;
    const start = sheet ? home.bottom - now.height : home.top;
    top = start + (top - now.top) * k;
    bottom = start + (bottom - now.top) * k;
  }
  const pad = getComputedStyle(document.documentElement);
  const over = (parseFloat(pad.scrollPaddingTop) || 0) + EDGE;
  const under = innerHeight - (parseFloat(pad.scrollPaddingBottom) || 0) - EDGE;
  // Taller than the window, and some of it is in view: leave the page where it is.
  if (bottom - top > under - over && top < under && bottom > over) return;
  const by = top < over || bottom - top > under - over ? top - over : Math.max(0, bottom - under);
  if (Math.abs(by) > 0.5) scrollBy({ top: by, behavior: 'instant' });
}

const ARRIVE_MS = 600;
let stopWatching = null;
/**
 * Looks again while things arrive: a sheet finds its height after it has the focus (choices wrapping into rows),
 * and the page's dock, announced by a class on <html>, may appear because of this very scroll.
 */
function keepInView(el) {
  stopWatching?.();
  bringIntoView(el);
  const again = () => { if (keys && document.activeElement === el) bringIntoView(el); else stop(); };
  const sizes = new ResizeObserver(again);
  const dock = new MutationObserver(again);
  const stop = () => { sizes.disconnect(); dock.disconnect(); removeEventListener('wheel', stop); };
  for (const box of [el.closest('.ap-sheet, .ap-view'), el]) if (box) sizes.observe(box);
  dock.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
  addEventListener('wheel', stop, { passive: true }); // the visitor scrolls: the page is theirs
  setTimeout(stop, ARRIVE_MS);
  stopWatching = stop;
}

/** The control with the focus has moved because of the key it was pressed with, for example a row that goes up or down. */
export function followFocus(el) { if (keys && document.activeElement === el) keepInView(el); }

/**
 * Enter in a search field on a touch screen: the on-screen keyboard goes and the focus stays in the field.
 * A field with inputmode="none" keeps the focus without a keyboard. A tap, a letter or leaving the field ends that.
 */
export function hideKeyboard(input) {
  if (input.inputMode === 'none' || !matchMedia('(pointer: coarse)').matches) return;
  const mode = input.getAttribute('inputmode');
  const ends = ['pointerdown', 'touchstart', 'keydown', 'blur'];
  const restore = (event) => {
    if (event.type === 'keydown' && event.key.length !== 1) return;
    if (mode === null) input.removeAttribute('inputmode'); else input.setAttribute('inputmode', mode);
    for (const type of ends) input.removeEventListener(type, restore);
  };
  for (const type of ends) input.addEventListener(type, restore, { passive: true });
  input.inputMode = 'none';
  navigator.virtualKeyboard?.hide?.();
}

/**
 * Watches one phone. When the focused control is removed, hidden or made inert and nothing else took the
 * focus, the same control of what is there now gets it, or else the first one. Runs before the next paint.
 * top() → the element the visitor is in: the open layer's panel or the screen.
 */
export function guardFocus(root, top) {
  let held = null; // the control that has focus, kept after it is gone
  let same = null; // { act, index } to find its successor after a redraw

  root.addEventListener('focusin', ({ target }) => {
    held = target;
    const { act } = target.dataset;
    same = act ? { act, index: [...top().querySelectorAll(`[data-act="${act}"]`)].indexOf(target) } : null;
    if (keys) keepInView(target); // Tab has scrolled already; the kit's own moves have not
  });
  root.addEventListener('focusout', () => {
    const left = held;
    queueMicrotask(() => { if (held === left && left && usable(left) && document.activeElement !== left) held = null; }); // it left by itself
  });

  function check() {
    if (!held || usable(held)) return;
    const now = document.activeElement;
    if (now && now !== document.body && now !== held && usable(now)) { held = null; return; }
    const box = top();
    const twins = same ? [...box.querySelectorAll(`[data-act="${same.act}"]`)].filter(usable) : [];
    const next = twins[Math.min(Math.max(0, same?.index ?? 0), twins.length - 1)] ?? (box.contains(held) ? neighbour(held, box) : null) ?? firstControl(box) ?? box;
    held = null;
    next.focus({ preventScroll: true });
  }
  const observer = new MutationObserver(check);
  observer.observe(root, { childList: true, subtree: true, attributes: true, attributeFilter: ['inert', 'hidden'] });
  return {
    /** True while focus is in the phone, also when its control has just been taken away. */
    get inside() { return Boolean(held) || root.contains(document.activeElement); },
    destroy() { observer.disconnect(); held = null; },
  };
}
