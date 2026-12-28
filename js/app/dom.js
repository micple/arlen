/** Small helpers shared by the replica's screens and sheets. */
import { icon } from './icons.js';

export const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
export const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));

/**
 * Fills `el` with markup and returns its [data-ref] elements by name.
 * Markup is static and trusted; put book data in with setText() so nothing needs escaping.
 */
export function render(el, html) {
  el.innerHTML = html;
  const refs = {};
  for (const node of el.querySelectorAll('[data-ref]')) refs[node.dataset.ref] = node;
  return refs;
}

/** Write only when something changed: state updates arrive many times a second. */
export function setText(el, text) {
  if (el.textContent !== text) el.textContent = text;
}
export function setAttr(el, name, value) {
  const next = value === null || value === undefined || value === false ? null : value === true ? '' : String(value);
  if (el.getAttribute(name) === next) return;
  if (next === null) el.removeAttribute(name); else el.setAttribute(name, next);
}

/** Titles, authors and chapter names are in the book's own language, whatever the app's. Without a book: not marked. */
export const markLang = (el, book) => setAttr(el, 'lang', book?.lang ?? null);

/** Unavailable but still focusable, so keyboard focus is not lost when a control switches off. */
export const setDisabled = (el, off) => setAttr(el, 'aria-disabled', off ? 'true' : null);

/** Calls fn(event) on click unless the control is unavailable. Works for mouse, touch, keys and scripts. */
export function onTap(el, fn) {
  el.addEventListener('click', (event) => {
    if (el.getAttribute('aria-disabled') === 'true') return;
    fn(event);
  });
}

/** The circular skip arrow with its seconds as live text. `size` is the glyph, not the button. */
export function seekGlyph(back, size) {
  return `<span class="ap-seek" style="--seek:${size}px" aria-hidden="true">${icon(back ? 'seek-replay' : 'seek-forward', size)}<b></b></span>`;
}
export function setSeekSeconds(button, seconds, label) {
  const digits = button.querySelector('.ap-seek b');
  setText(digits, String(seconds));
  digits.classList.toggle('is-long', seconds > 99);
  setAttr(button, 'aria-label', label);
}

/** The heart of a book or a design, for a button with the class ap-heart: setAttr(button, 'aria-pressed', on) fills it. */
export const heartIcons = (size = 20) => icon('heart', size) + icon('heart-filled', size);

/**
 * AppMessage: a line of the app above the mini-player, with an optional "Undo". It takes room and pushes the content up.
 * Put its `el` before the shell. show({ text, error?, onUndo?, undoLabel? }) · clear()
 */
export function messageLine(phone) {
  const el = document.createElement('div');
  el.className = 'ap-app-message';
  el.setAttribute('role', 'status');
  el.hidden = true;
  const line = {
    el,
    show({ text, error = false, onUndo = null, undoLabel = phone.t('action_undo') }) {
      el.textContent = '';
      el.append(Object.assign(document.createElement('span'), { textContent: text }));
      setAttr(el, 'data-error', error);
      if (onUndo) {
        const button = Object.assign(document.createElement('button'), { type: 'button', className: 'ap-btn ap-text-btn', textContent: undoLabel });
        button.dataset.act = 'message-undo';
        onTap(button, () => { line.clear(); onUndo(); });
        el.append(button);
      }
      el.hidden = false;
    },
    clear() { el.hidden = true; el.textContent = ''; },
  };
  return line;
}

/** The app's PlaybackChoiceRows: splits n choices over balanced rows when they do not fit in one. */
export function balancedColumns(labels, width, gap, charWidth) {
  const min = Math.max(48, Math.ceil(Math.max(...labels.map((l) => l.length)) * charWidth) + 8);
  const capacity = clamp(Math.floor((width + gap) / (min + gap)), 1, labels.length);
  const rows = Math.ceil(labels.length / capacity);
  return Math.ceil(labels.length / rows);
}
