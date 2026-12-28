/**
 * Visitor preferences: theme, accent, site language, app (replica) language; and the covers of the demo library.
 *
 *   prefs.get()            → { theme, accent, siteLang, appLang, covers }   (a fresh copy)
 *   prefs.set(patch)       → merge, persist, apply to <html>, notify subscribers
 *   prefs.subscribe(fn)    → fn(next, prev); returns unsubscribe
 *   prefs.resolvedTheme()  → 'light' | 'dark'
 *
 * covers is 'art' or 'plain': site.config.js decides, ?covers=art|plain overrides it for the visit. It is never stored.
 * It is on <html> as data-covers.
 *
 * Subscribers are also called when the system theme flips while theme === 'system'
 * (next and prev are then equal; read resolvedTheme()).
 * The inline script in index.html <head> mirrors the defaults below: keep them in step.
 */
import config from '../../site.config.js';
import { registerRehearsable } from '../app/rehearsal.js';

const KEY = 'arlen-site:prefs:v1';
const THEMES = ['system', 'light', 'dark'];
const ACCENTS = ['amber', 'arlen', 'sage', 'plum', 'rose'];
const LANGS = ['en', 'pl'];
const COVERS = ['art', 'plain'];

const media = typeof matchMedia === 'function' ? matchMedia('(prefers-color-scheme: dark)') : null;
const subscribers = new Set();

function readStored() {
  try {
    const value = JSON.parse(localStorage.getItem(KEY) || '{}');
    return value && typeof value === 'object' ? value : {};
  } catch {
    return {};
  }
}

function initialLang(stored) {
  const asked = new URLSearchParams(location.search).get('lang');
  if (LANGS.includes(asked)) return asked;
  if (LANGS.includes(stored)) return stored;
  return (navigator.language || '').toLowerCase().startsWith('pl') ? 'pl' : 'en';
}

function initialCovers() {
  const asked = new URLSearchParams(location.search).get('covers');
  if (COVERS.includes(asked)) return asked;
  return COVERS.includes(config.covers) ? config.covers : 'art';
}

/** Keeps only known keys with legal values; anything else falls back to `base`. */
function clean(patch, base) {
  const next = { ...base };
  if (THEMES.includes(patch.theme)) next.theme = patch.theme;
  if (ACCENTS.includes(patch.accent)) next.accent = patch.accent;
  if (LANGS.includes(patch.siteLang)) next.siteLang = patch.siteLang;
  if (COVERS.includes(patch.covers)) next.covers = patch.covers;
  if (patch.appLang === null || (typeof patch.appLang === 'string' && patch.appLang)) next.appLang = patch.appLang;
  return next;
}

const stored = readStored();
let state = clean(
  { ...stored, siteLang: initialLang(stored.siteLang), covers: initialCovers() },
  { theme: 'system', accent: 'arlen', siteLang: 'en', appLang: null, covers: 'art' },
);

function resolvedTheme() {
  if (state.theme !== 'system') return state.theme;
  return media && media.matches ? 'dark' : 'light';
}

function apply() {
  const el = document.documentElement;
  const attrs = {
    'data-theme-choice': state.theme,
    'data-theme': resolvedTheme(),
    'data-accent': state.accent,
    'data-covers': state.covers,
    lang: state.siteLang,
  };
  for (const [name, value] of Object.entries(attrs)) {
    if (el.getAttribute(name) !== value) el.setAttribute(name, value);
  }
}

function notify(next, prev) {
  for (const fn of [...subscribers]) {
    try {
      fn({ ...next }, { ...prev });
    } catch (error) {
      console.error('[prefs] subscriber failed', error);
    }
  }
}

let held = false; // a showcase is running: nothing is written (js/app/rehearsal.js)
const storable = () => JSON.stringify({ ...state, covers: undefined });
let written = storable();
function save() {
  const now = storable();
  if (held || now === written) return;
  written = now;
  try {
    localStorage.setItem(KEY, now);
  } catch {
    /* Private mode or storage disabled: the choice lasts for this visit. */
  }
}

export const prefs = {
  get: () => ({ ...state }),

  set(patch = {}) {
    const prev = state;
    const next = clean(patch, prev);
    if (Object.keys(next).every((key) => next[key] === prev[key])) return;
    state = next;
    save();
    apply();
    notify(next, prev);
  },

  subscribe(fn) {
    subscribers.add(fn);
    return () => subscribers.delete(fn);
  },

  resolvedTheme,
};

// The page's own language is not part of a showcase: a switch made during one stays.
registerRehearsable({
  name: 'preferences',
  snapshot: () => ({ theme: state.theme, accent: state.accent, appLang: state.appLang }),
  restore: (copy) => prefs.set(copy),
  hold() { held = true; },
  release() { held = false; save(); },
});

apply();
media?.addEventListener?.('change', () => {
  if (state.theme !== 'system') return;
  apply();
  notify(state, state);
});
