/**
 * A phone: frame, status bar, one screen at a time, and layers (sheets, menus, dialogs) above it.
 * Every phone draws from the engine. Reference: docs/kit-api.md.
 */
import { prefs } from '../site/prefs.js';
import { keyOf } from './edition.js';
import { engine } from './engine.js';
import { followLang, hasAppLanguage, isRtl, langTag, onAppLanguage, tIn } from './i18n.js';
import { clamp, onTap, reducedMotion, setAttr, setDisabled } from './dom.js';
import { icon } from './icons.js';
import { makeDraggable } from './sheet-drag.js';
import { createScript } from './script.js';
import { byKeyboard, firstControl, guardFocus, neighbour } from './focus.js';
import { registerRehearsable } from './rehearsal.js';
import { FILES, SCREEN_NAMES, SHEET_NAMES } from './registry-names.js';

const screens = new Map();
const sheets = new Map();
const phones = new Set();
const notes = new WeakMap(); // phone → clears its note

const BEZEL = 10;
const WIDTH = 390;
const HEIGHT = 844;
const CLOSE_FALLBACK_MS = 600;
const NOTE_HEIGHT = 32; // --ap-note in app.css: always reserved under the phone
const NOTE_MS = 2600;
const NOTE_LETTER_MS = 55; // a note of two or three lines stays until it can have been read
const NOTE_FADE_MS = 180;
/** Where the real app hands over to Android, the line under the phone says what happens on a real phone. */
export const HAND_OVERS = {
  bluetooth: { en: 'On your phone, this asks Android for your paired Bluetooth devices.', pl: 'Na telefonie w tym miejscu Android udostępnia listę sparowanych urządzeń Bluetooth.' },
  notifications: { en: 'On your phone, Android asks here whether Arlen may send notifications.', pl: 'Na telefonie Android pyta w tym miejscu, czy Arlen może wysyłać powiadomienia.' },
  share: { en: 'On your phone, this opens Android’s share sheet.', pl: 'Na telefonie w tym miejscu otwiera się systemowe okno udostępniania.' },
  'system-settings': { en: 'On your phone, this opens Android’s settings.', pl: 'Na telefonie w tym miejscu otwierają się ustawienia Androida.' },
  'not-hosted': {
    en: 'This page hosts eleven recordings. On your phone, Arlen downloads this one straight from its library. Try The Call of the Wild.',
    pl: 'Ta strona ma u siebie jedenaście nagrań. Na telefonie Arlen pobiera to nagranie prosto z biblioteki. Wypróbuj książkę „Alicja w Krainie Czarów”.',
  },
};
const NOT_HERE = { en: 'That part of the app is not in this preview.', pl: 'Tej części aplikacji nie ma w tym podglądzie.' };

/** { mount(el, phone, opts), update(state, prev), unmount(), statusInk?: 'light' } */
export function registerScreen(name, def) { screens.set(name, def); }
/**
 * Same, plus { label(phone), draggable?: true, className?: string, dismiss?() }. dismiss(), here or in what mount() returns, is asked first
 * when Back, Escape or a press on the scrim would close the sheet: true means something else happened instead, and it stays open.
 * phone.closeSheet() and a drag close without asking.
 */
export function registerSheet(name, def) { sheets.set(name, def); }
export const hasScreen = (name) => screens.has(name);
/** Registered, or listed in registry-names.js and loaded on first use. */
export const canShow = (name) => screens.has(name) || SCREEN_NAMES.includes(name);
export const hasSheet = (name) => sheets.has(name);

/** Has this visitor asked for the first-use tips? A first visit has not, nor has a damaged record: guide.js is not loaded with the page then. */
function hasGuide() {
  try {
    const raw = JSON.parse(localStorage.getItem(keyOf('arlen-site:guide:v1')));
    return [1, 2, 3].includes(raw?.tour) || Array.isArray(raw?.tips) || Array.isArray(raw?.lessons);
  } catch { return false; }
}

const loads = new Map(); // module path → promise, so each file is asked for once
/** Loads a listed, unregistered module. Resolves true when `name` is registered afterwards. */
function load(kind, name) {
  const [registry, names] = kind === 'screens' ? [screens, SCREEN_NAMES] : [sheets, SHEET_NAMES];
  if (registry.has(name)) return Promise.resolve(true);
  if (!names.includes(name)) return Promise.resolve(false);
  const path = `./${FILES[name] ?? `${kind}/${name}`}.js`;
  if (!loads.has(path)) loads.set(path, import(path).catch((error) => console.info(`[arlen kit] ${path} is not available`, error)));
  return loads.get(path).then(() => registry.has(name));
}

/**
 * Phones out of sight that wait for another language: one in each task, the nearest first, so that seven of them do not
 * hold up a press. Whatever a scroll brings within two windows' height is drawn before that frame is: nobody sees the old words.
 */
let waiting = new Map(); // a phone's root → its redraw()
let drawing = 0;
const awayFrom = (el) => { const { top, bottom } = el.getBoundingClientRect(); return Math.max(top - innerHeight, -bottom, 0); };
function drawNext() {
  const [redraw] = waiting.values();
  redraw?.();
  drawing = waiting.size ? setTimeout(drawNext) : 0;
}
/** In every frame until all are drawn: a fast wheel moves the page some frames before its scroll event comes. */
function drawNear() {
  for (const [el, redraw] of [...waiting]) if (awayFrom(el) < 2 * innerHeight) redraw();
  if (waiting.size) requestAnimationFrame(drawNear);
}
function drawLater(el, redraw) {
  waiting.set(el, redraw);
  if (drawing) return;
  drawing = setTimeout(() => { // all of them are in by now; measured once, because every look after a redraw is a layout
    const away = new Map([...waiting.keys()].map((x) => [x, awayFrom(x)]));
    waiting = new Map([...waiting].sort(([a], [b]) => away.get(a) - away.get(b)));
    drawNext();
  });
  requestAnimationFrame(drawNear);
}

const lowMedia = matchMedia('(max-height: 519.98px)'); // a phone held on its side; app.css has the layout
const PAGE_MARGIN = 112; // the fitMargin that --stage-phone already includes
const deviceMedia = matchMedia('(hover: hover) and (pointer: fine) and (min-width: 768px)');

const SHELL = `
<div class="ap-device">
  <span class="ap-camera" aria-hidden="true"></span>
  <div class="ap-screen">
    <div class="ap-stage"></div>
    <div class="ap-layers"></div>
    <div class="ap-status" aria-hidden="true">
      <span class="ap-clock"></span>
      <span class="ap-status-icons">
        <svg class="ap-wifi" width="16" height="16" viewBox="0 0 16 16" fill="currentColor"><path d="M8 13.6 15.4 4.4A11.6 11.6 0 0 0 .6 4.4z"/></svg>
        <svg class="ap-signal" width="16" height="16" viewBox="0 0 16 16" fill="currentColor"><path d="M14.5 1.5v12h-12z"/></svg>
        <svg width="10" height="16" viewBox="0 0 10 16" fill="currentColor"><path d="M3.4 1h3.2v1.3h1.6c.6 0 1 .4 1 1v10.2c0 .6-.4 1-1 1H1.8c-.6 0-1-.4-1-1V3.300c0-.6.4-1 1-1h1.600z"/></svg>
      </span>
    </div>
    <div class="ap-nav" aria-hidden="true"></div>
    <div class="ap-touch" aria-hidden="true"></div>
  </div>
</div>
<i class="ap-asked" aria-hidden="true"></i>
<p class="ap-note" role="status" dir="ltr"></p>`;

export function createPhone(mount, options = {}) {
  const opts = {
    screen: 'player', theme: 'follow', frame: 'auto', fit: 'none', lang: 'follow',
    interactive: true, height: null, fitMargin: 48, screenOptions: undefined, ...options,
  };
  const handlers = new Map();
  const cleanups = [];
  let order = 0; // z-index of the latest layer
  const layers = []; // bottom to top; closing ones stay until they have left
  let view = null; // { name, el, body, inst, opts, lang }
  const leaving = new Map(); // name → { view, timer }: screens still fading out, which can be turned round
  let visible = true;
  let stale = false;
  let seen = null; // state of the last render
  let destroyed = false;
  let screenAsk = 0; // the latest request wins when a module takes time to arrive
  let sheetAsk = 0;
  let arriving = null; // a screen still loading
  let trail = []; // the screens that led here, each with the control that was pressed there: { name, act, index, book }

  const root = document.createElement('div');
  root.className = 'ap-root';
  root.dataset.phone = '';
  root.setAttribute('role', 'group');
  root.innerHTML = SHELL;
  const device = root.querySelector('.ap-device');
  const screenEl = root.querySelector('.ap-screen');
  const stage = root.querySelector('.ap-stage');
  const layerHost = root.querySelector('.ap-layers');
  const askedEl = root.querySelector('.ap-asked'); // as tall as the host's --phone-height, or 0
  const noteEl = root.querySelector('.ap-note');
  const clockEl = root.querySelector('.ap-clock');

  const phone = {
    el: root,
    engine,
    scripting: false,
    get screen() { return view?.name ?? null; },
    get sheet() { return topOpen('sheet')?.name ?? null; },
    get lang() { return opts.lang === 'follow' ? followLang() : opts.lang; },
    get visible() { return visible; },
    /** A library of this phone alone (createLibrary), or null: it shows the visitor's. Read it through libraryFor(phone). */
    library: options.library ?? null,
    /** Rendered size divided by layout size: divide pointer distances by it. */
    get scale() { return screenEl.getBoundingClientRect().width / (screenEl.offsetWidth || 1) || 1; },
    t: (key, ...args) => tIn(phone.lang, key, ...args),
    note, show, navigate, openSheet, closeSheet, openMenu, confirm, form, dialog, back,
    /** A name from HAND_OVERS: the only note a control of the app may cause. */
    handOver: (name) => note(HAND_OVERS[name], `android:${name}`),
    setTheme(theme) { opts.theme = theme; applyTheme(); },
    setLang(lang) { opts.lang = lang; redraw(); },
    /** Status bar signal icons, for the "never goes online" chapter. */
    setStatus({ wifi, mobile } = {}) {
      if (wifi !== undefined) setAttr(root, 'data-wifi', wifi ? null : 'off');
      if (mobile !== undefined) setAttr(root, 'data-mobile', mobile ? null : 'off');
    },
    script: (signal) => createScript(phone, signal),
    on(type, fn) {
      if (!handlers.has(type)) handlers.set(type, new Set());
      handlers.get(type).add(fn);
      return () => handlers.get(type).delete(fn);
    },
    refit: fit,
    destroy,
  };

  /** Handlers may return false to cancel 'navigate' and 'back'. */
  function emit(type, detail) {
    let go = true;
    for (const fn of [...(handlers.get(type) ?? [])]) if (fn(detail, phone) === false) go = false;
    return go;
  }

  /* ---- the note under the phone: the site speaking, not the app ---- */

  let noteTimer = 0;
  /** One line of text, or { en, pl }. Without an argument: the standard "not in this preview". */
  function note(text = NOT_HERE, destination = null) {
    if (destroyed) return phone;
    const { siteLang } = prefs.get();
    const line = typeof text === 'string' ? text : text[siteLang] ?? text.en;
    // The phone may force its own theme, but this line stands on the page: take the page's colour.
    const page = getComputedStyle(root.parentElement ?? document.body);
    const colour = (name) => page.getPropertyValue(`--page-${name}`).trim() || page.getPropertyValue(`--app-${name}`).trim();
    noteEl.style.color = colour('muted');
    noteEl.style.setProperty('--ap-note-bg', colour('bg'));
    if (noteEl.lang !== siteLang) noteEl.lang = siteLang;
    if (noteEl.textContent !== line) noteEl.textContent = line;
    delete noteEl.dataset.long;
    if (noteEl.offsetHeight > NOTE_HEIGHT) noteEl.dataset.long = ''; // more than one line: it stands on a card over the phone's lower edge
    noteEl.removeAttribute('aria-hidden');
    noteEl.dataset.shown = '';
    clearTimeout(noteTimer);
    noteTimer = setTimeout(() => {
      delete noteEl.dataset.shown;
      noteTimer = setTimeout(() => { noteEl.textContent = ''; }, NOTE_FADE_MS + 40); // so the same line is announced again next time
    }, Math.max(NOTE_MS, line.length * NOTE_LETTER_MS));
    emit('preview-note', { text: line, destination });
    // For the page: `line` is this element, so whoever repeats the text elsewhere can hide it from screen readers.
    root.dispatchEvent(new CustomEvent('ap:note', { bubbles: true, detail: { text: line, destination, line: noteEl } }));
    return phone;
  }
  function clearNote() {
    if (!noteEl.textContent) return;
    clearTimeout(noteTimer);
    delete noteEl.dataset.shown;
    noteEl.textContent = '';
    root.dispatchEvent(new CustomEvent('ap:note-end', { bubbles: true }));
  }

  /* ---- appearance ---- */

  function applyTheme() { setAttr(root, 'data-theme', opts.theme === 'follow' ? null : opts.theme); }
  let drawnLang = ''; // what is on screen; phone.lang can change without a preference changing
  function applyLang() {
    const lang = phone.lang;
    drawnLang = lang;
    root.lang = langTag(lang);
    root.dir = isRtl(lang) ? 'rtl' : 'ltr';
    root.setAttribute('aria-label', phone.t('sys_replica'));
  }
  function applyFrame() {
    root.dataset.frame = opts.frame === 'auto' ? (deviceMedia.matches ? 'device' : 'bare') : opts.frame;
    fit();
  }
  function fit() {
    if (destroyed) return;
    if (opts.fit !== 'height' || root.dataset.frame !== 'device') {
      root.style.width = root.style.height = device.style.transform = '';
      root.classList.remove('is-fitted');
      return;
    }
    const w = WIDTH + 2 * BEZEL;
    const h = (opts.height ?? HEIGHT) + 2 * BEZEL;
    root.style.width = `${w}px`; // a mount that hugs its content must not measure our last size
    const room = Math.min(w, root.parentElement?.clientWidth || w);
    const free = askedEl.offsetHeight || innerHeight - opts.fitMargin;
    const k = clamp(Math.min((free - NOTE_HEIGHT) / h, room / w), 0.4, 1);
    root.classList.add('is-fitted');
    root.style.width = `${(w * k).toFixed(2)}px`;
    root.style.height = `${(h * k + NOTE_HEIGHT).toFixed(2)}px`;
    device.style.transform = k === 1 ? '' : `scale(${k.toFixed(4)})`;
  }

  /* ---- drawing ---- */

  function guard(fn) { try { return fn(); } catch (error) { console.error(`[arlen kit] ${phone.screen}`, error); return undefined; } }

  function instantiate(def, el, o) {
    const inst = Object.create(def);
    const own = guard(() => inst.mount(el, phone, o ?? {}));
    if (own && typeof own === 'object') Object.assign(inst, own);
    guard(() => inst.update?.(engine.state, null));
    return inst;
  }

  function draw(state) {
    if (!visible) { stale = true; return; }
    const prev = seen;
    seen = state;
    stale = false;
    tellTime();
    guard(() => view?.inst.update?.(state, prev));
    for (const { view: old } of leaving.values()) guard(() => old.inst.update?.(state, prev));
    for (const layer of layers) guard(() => layer.inst?.update?.(state, prev));
  }

  function tellTime() {
    const now = new Date();
    const text = `${now.getHours()}:${String(now.getMinutes()).padStart(2, '0')}`;
    if (clockEl.textContent !== text) clockEl.textContent = text;
  }

  /** Rebuilds in place, for example after a language change. Open layers stay open. */
  function redraw() {
    waiting.delete(root);
    if (destroyed) return;
    applyLang();
    if (view) {
      view.inst.unmount?.();
      view.body.textContent = '';
      view.inst = instantiate(view.def, view.body, view.opts);
      view.lang = phone.lang;
    }
    for (const layer of [...layers]) {
      if (!layer.def) { finish(layer); continue; } // menus and dialogs just close
      layer.inst.unmount?.();
      layer.body.textContent = '';
      layer.panel.setAttribute('aria-label', layer.def.label?.(phone) ?? layer.name);
      layer.inst = instantiate(layer.def, layer.body, layer.opts);
    }
    syncInert();
  }

  const redrawSoon = () => (visible ? redraw() : drawLater(root, redraw));

  /* ---- screens ---- */

  /** transition: 'none' (as in the app) or 'app' (Android opening or closing an app). */
  function show(name, o = {}) {
    const ask = ++screenAsk;
    sheetAsk++;
    arriving = null;
    if (screens.has(name)) return present(name, o);
    const mine = load('screens', name).then((ok) => {
      if (arriving === mine) arriving = null;
      if (ask !== screenAsk || destroyed) return;
      if (ok) present(name, o); else note(NOT_HERE, name);
    });
    arriving = mine;
    return phone;
  }

  /** Removes a screen that has left. */
  function discard(entry) {
    if (!entry) return;
    clearTimeout(entry.timer);
    if (leaving.get(entry.view.name) === entry) leaving.delete(entry.view.name);
    entry.view.inst.unmount?.();
    entry.view.el.remove();
  }

  /** The wanted screen is the one still leaving: it comes back from where it is. */
  function turnRound(name, o) {
    const entry = leaving.get(name);
    if (!entry) return null;
    clearTimeout(entry.timer);
    leaving.delete(name);
    const mine = entry.view;
    const own = ({ transition, force, ...rest }) => JSON.stringify(rest);
    if (mine.lang !== phone.lang || own(mine.opts) !== own(o)) {
      mine.inst.unmount?.();
      mine.body.textContent = '';
      mine.inst = null;
      mine.lang = phone.lang;
    }
    mine.opts = o;
    if (mine.el.dataset.motion) mine.el.dataset.motion = 'open';
    return mine;
  }

  const acts = (box, act) => [...box.querySelectorAll(`[data-act="${act}"]`)].filter((el) => el.getClientRects().length > 0);
  /** The control of the screen being left that has the focus, or that opened the layer with the focus. */
  function pressed() {
    let el = document.activeElement;
    for (const layer of [...layers].reverse()) if (layer.el.contains(el)) el = layer.opener;
    if (!el?.dataset?.act || !view.el.contains(el)) return { name: view.name };
    return { name: view.name, act: el.dataset.act, index: acts(view.el, el.dataset.act).indexOf(el), book: el.dataset.book };
  }
  /** The same control in the screen as it is drawn now. */
  function same(box, { act, index, book }) {
    const all = act ? acts(box, act) : [];
    return book ? all.find((el) => el.dataset.book === book) : all[Math.min(index, all.length - 1)];
  }

  /** Focus arrives in a screen or layer: on its first control for keys, on the whole for a pointer. */
  function enter(box, last = null) {
    const target = (last && byKeyboard() && !phone.scripting && same(box, last)) || (byKeyboard() || phone.scripting ? firstControl(box) : box.querySelector('[data-autofocus]'));
    (target ?? box).focus({ preventScroll: true });
  }

  /** The screen on show was asked for again: with something it was not given, or changed since? A bare show(name) asks for nothing. */
  const asksMore = ({ transition, force, ...own }) => Object.keys(own).some((key) => own[key] !== view.opts[key]);

  function present(name, o) {
    const def = screens.get(name);
    if (view?.name === name && !o.force && !asksMore(o)) return phone;
    const { transition = 'none' } = o;
    const hadFocus = focus.inside;
    // Back to a screen the visitor came from: the keyboard goes on from the control that led away from it.
    const at = trail.findLastIndex((x) => x.name === name);
    const last = trail[at] ?? null;
    if (last) trail = trail.slice(0, at); else if (view && view.name !== name) trail.push(pressed());
    for (const layer of [...layers]) finish(layer);
    const old = view;
    const goingHome = name === 'launcher';
    const back = transition === 'app' && !o.force ? turnRound(name, o) : null;
    if (back) view = back;
    else {
      discard(leaving.get(name));
      const el = document.createElement('div');
      el.className = 'ap-view';
      el.dataset.screen = name;
      el.tabIndex = -1;
      const body = document.createElement('div');
      body.className = 'ap-safe';
      el.append(body);
      if (transition === 'app' && !goingHome) el.dataset.motion = 'open';
      if (goingHome && old) stage.prepend(el); else stage.append(el);
      view = { name, def, el, body, opts: o, inst: null, lang: phone.lang };
    }
    root.dataset.screen = name;
    setAttr(root, 'data-status', def.statusInk ?? null);
    if (!view.inst) view.inst = instantiate(def, view.body, o);
    if (old) {
      old.el.inert = true;
      const entry = { view: old, timer: 0 };
      if (transition === 'app') {
        if (goingHome) old.el.dataset.motion = 'closed';
        entry.timer = setTimeout(() => discard(entry), goingHome && !reducedMotion() ? 240 : goingHome ? 160 : 260);
        leaving.set(old.name, entry);
      } else {
        for (const other of [...leaving.values()]) discard(other);
        discard(entry);
      }
    }
    syncInert();
    if (hadFocus) enter(view.el, last);
    emit('screen', { name, from: old?.name ?? null });
    return phone;
  }

  /** What a control of the app asks for: 'library', 'book', 'car', … A chapter can intercept it. */
  function navigate(to, o = {}) {
    if (emit('navigate', { to, opts: o })) show(to, o);
    return phone;
  }

  /** Android's Back: closes the top layer, otherwise asks the page. */
  function back() {
    const top = topOpen();
    if (top) { dismiss(top); return true; }
    if (!emit('back', { screen: phone.screen })) return true;
    return Boolean(view?.inst.back?.());
  }

  /* ---- layers ---- */

  const topOpen = (kind) => [...layers].reverse().find((l) => l.open && (!kind || l.kind === kind));

  function syncInert() {
    const top = topOpen();
    if (view) view.el.inert = Boolean(top);
    for (const layer of layers) {
      // A sheet on its way out can still be caught by its panel; what is in it is out of reach.
      const catchable = Boolean(layer.drag) && !layer.open && !top;
      layer.el.inert = layer !== top && !catchable;
      if (layer.drag) layer.body.inert = catchable;
    }
  }

  function addLayer({ kind, name, role, label, className = '', draggable = false, onClose }) {
    const el = document.createElement('div');
    el.className = `ap-layer ap-layer-${kind}`;
    el.dataset.layer = name;
    el.dataset.state = 'closed';
    const scrim = document.createElement('div');
    scrim.className = 'ap-scrim';
    scrim.dataset.act = 'scrim';
    const panel = document.createElement('div');
    panel.className = `ap-panel ap-${kind} ${className}`;
    panel.setAttribute('role', role);
    panel.setAttribute('aria-label', label);
    panel.tabIndex = -1;
    el.append(scrim, panel);
    layerHost.append(el);
    const layer = { kind, name, el, scrim, panel, body: panel, open: false, opener: null, onClose, timer: 0, inst: null, def: null };
    scrim.addEventListener('click', () => dismiss(layer));
    panel.addEventListener('transitionend', (event) => {
      if (event.target === panel && !layer.open) finish(layer);
    });
    if (draggable) panel.dataset.drag = '';
    if (draggable) layer.drag = makeDraggable(layer, {
      leave: () => (layer.open ? close(layer, true) : wait(layer)), gone: () => finish(layer), scale: () => phone.scale,
      hold: () => clearTimeout(layer.timer),
      stay() {
        if (layer.open) return;
        for (const other of layers) if (other !== layer) close(other);
        open(layer, true);
        emit('sheet', { name: layer.name, open: true });
      },
    });
    layers.push(layer);
    return layer;
  }

  function open(layer, carried = false) {
    if (layer.open) return;
    clearTimeout(layer.timer);
    layer.open = true;
    // On top of what is still leaving. Never by moving the element: that would cancel its motion.
    layer.el.style.zIndex = ++order;
    layers.push(...layers.splice(layers.indexOf(layer), 1));
    const focused = document.activeElement;
    const hadFocus = focus.inside;
    if (root.contains(focused) && !layer.el.contains(focused)) layer.opener = focused;
    if (!carried) {
      layer.el.getBoundingClientRect(); // commit the closed state so the entrance runs
      layer.drag?.settle();
    }
    layer.el.dataset.state = 'open';
    syncInert();
    if (!phone.scripting || hadFocus) enter(layer.panel);
  }

  /** If a transition is cut short, its end event never comes. */
  function wait(layer) {
    clearTimeout(layer.timer);
    layer.timer = setTimeout(() => finish(layer), CLOSE_FALLBACK_MS);
  }

  /** `carried`: a drag is already taking the sheet away, so only the state changes here. */
  function close(layer, carried = false) {
    if (!layer.open) return;
    const hadFocus = layer.el.contains(document.activeElement);
    layer.open = false;
    if (!carried) layer.drag?.settle();
    layer.el.dataset.state = 'closed';
    syncInert();
    if (hadFocus) {
      const there = layer.opener?.isConnected && !layer.opener.closest('[inert]');
      const back = there && (layer.opener.getClientRects().length ? layer.opener : neighbour(layer.opener, view.el)); // it may have done its work and be hidden
      if (back) back.focus({ preventScroll: true });
      else enter(topOpen()?.panel ?? view.el);
    }
    layer.onClose?.();
    wait(layer);
    if (layer.kind === 'sheet') emit('sheet', { name: layer.name, open: false });
  }

  /** The visitor wants it gone (Back, Escape, the scrim): a sheet may do something else instead, see registerSheet. */
  function dismiss(layer) {
    if (layer.open && !guard(() => layer.inst?.dismiss?.())) close(layer);
  }

  function finish(layer) {
    const index = layers.indexOf(layer);
    if (index < 0) return;
    clearTimeout(layer.timer);
    const wasOpen = layer.open;
    layer.open = false;
    layers.splice(index, 1);
    layer.drag?.destroy();
    layer.inst?.unmount?.();
    layer.el.remove();
    if (wasOpen) {
      layer.onClose?.();
      if (layer.kind === 'sheet') emit('sheet', { name: layer.name, open: false });
    }
    syncInert();
  }

  function openSheet(name, o = {}) {
    const ask = ++sheetAsk;
    if (sheets.has(name) && !arriving) return presentSheet(name, o);
    Promise.all([load('sheets', name), arriving]).then(([ok]) => {
      if (ask !== sheetAsk || destroyed) return;
      if (ok) presentSheet(name, o); else note(NOT_HERE, name);
    });
    return phone;
  }

  function presentSheet(name, o) {
    const def = sheets.get(name);
    let layer = layers.find((l) => l.kind === 'sheet' && l.name === name);
    for (const other of layers) if (other !== layer) close(other);
    if (!layer) {
      layer = addLayer({
        kind: 'sheet', name, role: 'dialog', label: def.label?.(phone) ?? name,
        className: def.className, draggable: def.draggable,
      });
      layer.def = def;
      layer.opts = o;
      const body = document.createElement('div');
      body.className = 'ap-sheet-body';
      layer.panel.append(body);
      layer.body = body;
      layer.inst = instantiate(def, body, o);
    } else {
      const changed = [...new Set([...Object.keys(o), ...Object.keys(layer.opts)])].some((key) => o[key] !== layer.opts[key]);
      if (changed) { // the same sheet about something else, for example another book
        layer.opts = o;
        layer.inst.unmount?.();
        layer.body.textContent = '';
        layer.inst = instantiate(def, layer.body, o);
      }
    }
    const wasOpen = layer.open;
    open(layer);
    if (!wasOpen) emit('sheet', { name, open: true });
    return phone;
  }

  /** Closes the named sheet, or whatever is on top. */
  function closeSheet(name) {
    sheetAsk++;
    const layer = name ? layers.find((l) => l.name === name && l.open) : topOpen();
    if (layer) close(layer);
    return phone;
  }

  /** The same menu or dialog, still leaving: emptied, to be filled again and turned round. */
  function returning(kind, key) {
    const layer = layers.find((l) => l.kind === kind && !l.open && l.key === key);
    if (layer) layer.panel.textContent = '';
    return layer;
  }

  /**
   * Material dropdown under `anchor`. Items: '-' for a divider, or { act, label, onSelect, checked?, disabled?, icon?, detail?, side? }.
   * icon: a name from icons.js in front · detail: a small line under the label · side: { act, label, icon, onSelect }, a button of its own at the end.
   */
  function openMenu(anchor, items) {
    const existing = topOpen('menu');
    if (existing) { close(existing); return phone; }
    const old = returning('menu', anchor);
    const layer = old ?? addLayer({ kind: 'menu', name: 'menu', role: 'menu', label: anchor.getAttribute('aria-label') ?? '', onClose: () => setAttr(anchor, 'aria-expanded', 'false') });
    layer.key = anchor;
    for (const item of items) {
      if (item === '-') {
        const line = document.createElement('i');
        line.className = 'ap-menu-line';
        line.setAttribute('role', 'separator');
        layer.panel.append(line);
        continue;
      }
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'ap-menu-item';
      button.dataset.act = item.act;
      button.setAttribute('role', 'menuitem');
      button.tabIndex = -1;
      button.textContent = item.label;
      if (item.checked !== undefined) {
        button.setAttribute('role', 'menuitemradio');
        button.setAttribute('aria-checked', String(item.checked));
        button.insertAdjacentHTML('afterbegin', icon('check', 16));
      }
      if (item.icon) { button.classList.add('has-icon'); button.insertAdjacentHTML('afterbegin', icon(item.icon, 20)); }
      if (item.detail) button.append(Object.assign(document.createElement('small'), { textContent: item.detail }));
      setDisabled(button, item.disabled);
      onTap(button, () => { close(layer); item.onSelect(); });
      if (!item.side) { layer.panel.append(button); continue; }
      const pair = document.createElement('div');
      pair.className = 'ap-menu-pair';
      pair.setAttribute('role', 'none');
      const side = document.createElement('button');
      side.type = 'button';
      side.className = 'ap-btn ap-circle ap-plain';
      side.dataset.act = item.side.act;
      side.tabIndex = -1;
      side.setAttribute('role', 'menuitem');
      side.setAttribute('aria-label', item.side.label);
      side.innerHTML = icon(item.side.icon, 20);
      onTap(side, () => { close(layer); item.side.onSelect(); });
      pair.append(button, side);
      layer.panel.append(pair);
    }
    const a = anchor.getBoundingClientRect();
    const host = layerHost.getBoundingClientRect();
    const k = phone.scale;
    layer.panel.style.top = `${(a.bottom - host.top) / k}px`;
    layer.panel.style.insetInlineEnd = `${Math.max(8, (root.dir === 'rtl' ? a.left - host.left : host.right - a.right) / k)}px`;
    if (!old) layer.panel.addEventListener('keydown', (event) => {
      const all = [...layer.panel.querySelectorAll('button')];
      const i = all.indexOf(document.activeElement);
      const next = { ArrowDown: all[(i + 1) % all.length], ArrowUp: all.at(i <= 0 ? -1 : i - 1), Home: all[0], End: all.at(-1) }[event.key];
      if (next) { event.preventDefault(); next.focus({ preventScroll: true }); }
      if (event.key === 'Tab') close(layer);
    });
    setAttr(anchor, 'aria-expanded', 'true');
    open(layer);
    return phone;
  }

  /**
   * The app's confirmation dialog. Resolves true or false. The button that does it is a filled red one, as in
   * DestructiveConfirmDialog.kt; `filled: false` is a red word, `danger: false` the accent's colour.
   */
  function confirm({ title, detail, confirmLabel, cancelLabel = phone.t('action_cancel'), danger = true, filled = true }) {
    return new Promise((resolve) => {
      let answer = false;
      const layer = returning('dialog', title) ?? addLayer({ kind: 'dialog', name: 'dialog', role: 'alertdialog', label: title });
      layer.key = title;
      layer.onClose = () => resolve(answer);
      layer.panel.innerHTML = `<p class="ap-dialog-title ap-serif"></p><p class="ap-dialog-text"></p>
        <div class="ap-dialog-actions"><button type="button" class="ap-btn ap-text-btn" data-act="dialog-cancel"></button>
        <button type="button" class="ap-btn ${filled ? 'ap-filled' : 'ap-text-btn'} ${danger ? 'is-danger' : ''}" data-act="dialog-confirm"></button></div>`;
      const [heading, text] = layer.panel.children;
      heading.textContent = title;
      text.textContent = detail;
      const id = `ap-dialog-${Math.random().toString(36).slice(2, 8)}`;
      text.id = id;
      layer.panel.setAttribute('aria-describedby', id);
      const [no, yes] = layer.panel.querySelectorAll('button');
      no.textContent = cancelLabel;
      yes.textContent = confirmLabel;
      no.addEventListener('click', () => close(layer));
      yes.addEventListener('click', () => { answer = true; close(layer); });
      open(layer);
    });
  }

  /**
   * The app's dialog with fields. Resolves the texts by field name, or null when it was left.
   * fields: { name, label, value, max, type: 'text' | 'number', required }; check(values) → null or { field, text }.
   */
  function form({ title, detail, fields, confirmLabel, cancelLabel = phone.t('action_cancel'), filled = false, check = () => null }) {
    return new Promise((resolve) => {
      let answer = null;
      const key = `form:${title}`; // never a confirmation of the same name: that one is another kind of panel
      const layer = returning('dialog', key) ?? addLayer({ kind: 'dialog', name: 'dialog', role: 'dialog', label: title, className: 'is-form' });
      layer.key = key;
      layer.onClose = () => resolve(answer);
      const id = `ap-form-${Math.random().toString(36).slice(2, 8)}`;
      layer.panel.innerHTML = `<p class="ap-dialog-title ap-serif"></p><div class="ap-dialog-body" data-scroll>${detail ? `<p class="ap-dialog-text" id="${id}"></p>` : ''}
        ${fields.map((f, i) => `<div class="ap-field"><input id="${id}-${i}" type="text" autocomplete="off" enterkeyhint="done"${f.type === 'number' ? ' inputmode="numeric"' : ''}><label for="${id}-${i}"></label></div>`).join('')}
        <p class="ap-dialog-error" id="${id}-error" role="alert"></p></div>
        <div class="ap-dialog-actions"><button type="button" class="ap-btn ap-text-btn" data-act="dialog-cancel"></button>
        <button type="button" class="ap-btn ${filled ? 'ap-filled' : 'ap-text-btn'}" data-act="dialog-confirm"></button></div>`;
      layer.panel.firstElementChild.textContent = title;
      if (detail) layer.panel.querySelector('.ap-dialog-text').textContent = detail;
      setAttr(layer.panel, 'aria-describedby', detail ? id : null);
      const [no, yes] = layer.panel.querySelectorAll('button');
      const inputs = [...layer.panel.querySelectorAll('input')];
      const wrong = layer.panel.querySelector('.ap-dialog-error');
      no.textContent = cancelLabel;
      yes.textContent = confirmLabel;
      const refresh = () => {
        setDisabled(yes, fields.some((f, i) => f.required && !inputs[i].value.trim()));
        wrong.textContent = '';
        for (const input of inputs) { setAttr(input, 'aria-invalid', null); setAttr(input, 'aria-describedby', null); }
      };
      fields.forEach((f, i) => {
        const input = inputs[i];
        input.dataset.act = `form-${f.name}`;
        layer.panel.querySelectorAll('label')[i].textContent = f.label;
        let good = String(f.value ?? '');
        input.value = good;
        if (f.type !== 'number' && f.max) input.maxLength = f.max;
        input.addEventListener('input', () => {
          // The app's digitsWithinLimit: anything else is not taken at all.
          if (f.type === 'number' && (!/^\d*$/.test(input.value) || Number(input.value) > (f.max ?? Infinity))) input.value = good;
          good = input.value;
          refresh();
        });
        input.addEventListener('keydown', (event) => { if (event.key === 'Enter' && !event.isComposing) { event.preventDefault(); yes.click(); } });
      });
      refresh();
      onTap(no, () => close(layer));
      onTap(yes, () => {
        const values = Object.fromEntries(fields.map((f, i) => [f.name, inputs[i].value]));
        const problem = check(values);
        if (!problem) { answer = values; close(layer); return; }
        wrong.textContent = problem.text;
        const input = inputs[fields.findIndex((f) => f.name === problem.field)];
        if (!input) return;
        setAttr(input, 'aria-invalid', 'true');
        setAttr(input, 'aria-describedby', wrong.id);
        input.focus({ preventScroll: true });
      });
      open(layer);
    });
  }

  /**
   * The app's FormDialog: a panel over the whole width for contents of your own, which it scrolls when it is too tall.
   * build(el, close) fills it; close(answer) ends it. Resolves the answer, or null when it was left.
   */
  function dialog({ label, build, className = '' }) {
    return new Promise((resolve) => {
      let answer = null;
      const layer = addLayer({ kind: 'dialog', name: 'dialog', role: 'dialog', label, className: `is-free ${className}` });
      layer.onClose = () => resolve(answer);
      const body = document.createElement('div');
      body.className = 'ap-dialog-free';
      body.dataset.scroll = '';
      layer.panel.append(body);
      build(body, (value = null) => { answer = value; close(layer); });
      open(layer);
    });
  }

  /* ---- wiring ---- */

  root.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && !event.isComposing && !event.defaultPrevented && (topOpen() || handlers.get('back')?.size)) {
      event.preventDefault();
      event.stopPropagation();
      back();
    }
  });
  for (const type of ['pointerdown', 'keydown']) {
    root.addEventListener(type, (event) => { if (event.isTrusted) emit('userinput', event); }, { capture: true, passive: true });
  }

  function destroy() {
    if (destroyed) return;
    destroyed = true;
    clearTimeout(noteTimer);
    for (const layer of [...layers]) finish(layer);
    for (const entry of [...leaving.values()]) discard(entry);
    focus.destroy();
    view?.inst.unmount?.();
    for (const fn of cleanups) fn();
    handlers.clear();
    phones.delete(phone);
    root.remove();
  }

  const focus = guardFocus(root, () => topOpen()?.panel ?? view?.el ?? root);
  applyTheme();
  applyLang();
  // Heights are decided in app.css, from the host's --phone-height or the page's --stage-phone. Here only what a phone asks for.
  if (opts.height) root.style.setProperty('--ap-own', `${opts.height}px`);
  if (opts.fit === 'height' || opts.height) root.dataset.fit = '';
  if (opts.fit === 'height') root.style.setProperty('--ap-extra', `${opts.fitMargin - PAGE_MARGIN}px`);
  if (!opts.interactive) { root.inert = true; root.setAttribute('aria-hidden', 'true'); }
  mount.append(root);
  applyFrame();
  tellTime();
  show(opts.screen, opts.screenOptions);

  cleanups.push(engine.subscribe((state) => draw(state)));
  cleanups.push(onAppLanguage((code) => { if (code === phone.lang || code === 'en' || prefs.get().appLang === code) redrawSoon(); }));
  cleanups.push(prefs.subscribe(() => { if (phone.lang !== drawnLang) redrawSoon(); }));
  cleanups.push(() => waiting.delete(root));
  const observer = new IntersectionObserver((entries) => {
    visible = entries.at(-1).isIntersecting;
    setAttr(root, 'data-offscreen', visible ? null : '');
    if (visible) waiting.get(root)?.();
    if (visible && stale) draw(engine.state);
  }, { rootMargin: '80px' });
  observer.observe(root);
  cleanups.push(() => observer.disconnect());
  const onResize = () => fit();
  addEventListener('resize', onResize);
  const asked = new ResizeObserver(fit);
  asked.observe(askedEl);
  deviceMedia.addEventListener('change', applyFrame);
  cleanups.push(() => {
    removeEventListener('resize', onResize);
    asked.disconnect();
    deviceMedia.removeEventListener('change', applyFrame);
  });
  // A screen keyboard makes some windows low: the layout must not change under someone's typing.
  root.addEventListener('focusin', (event) => { if (event.target.matches('input') && !lowMedia.matches) root.dataset.typing = ''; });
  root.addEventListener('focusout', (event) => { if (event.target.matches('input')) setTimeout(() => { if (!document.activeElement?.matches('input')) delete root.dataset.typing; }, 100); });
  if (opts.lang !== 'follow' && !hasAppLanguage(opts.lang)) console.info(`[arlen kit] language "${opts.lang}" is not registered yet; showing English`);

  notes.set(phone, clearNote);
  phones.add(phone);
  if (hasGuide()) import('./guide.js').then(({ attach }) => { if (!destroyed) attach(phone); }, (error) => console.info('[arlen kit] ./guide.js is not available', error));
  return phone;
}

/** Phones save nothing; they only drop the line a showcase left under them. */
registerRehearsable({
  name: 'phones', snapshot: () => null, hold() {}, release() {},
  restore() { for (const phone of phones) notes.get(phone)(); },
});

/** Every phone on the page. */
export const allPhones = () => [...phones];
