/**
 * The badge record (K/story/StoryScore.kt, StoryRepository.kt): which badges a phone shows as earned, its points, level,
 * volumes, followed riddles and display settings. Small, without texts, pictures or the catalogue of badges: it may load with the player.
 *
 * The visitor's phone shows a prepared listener who agrees with the Stats screen: everything that listener has heard gives a point
 * a minute, and the badges below follow from it. Nothing is earned here. What the visitor changes (a seal, a volume, riddles, settings)
 * is stored as `arlen-site:story:v1`. A phone with a library of its own shows a new listener, and its changes are not stored.
 */
import { inEdition, keyOf } from '../edition.js';
import { BOOKS, engine, registerRehearsable } from '../index.js';
import { libraryFor } from '../library/store.js';

const KEY = keyOf('arlen-site:story:v1');
export const MODES = ['full', 'brief', 'quiet', 'hidden'];
export const FOLLOW_MAX = 3;
export const TITLE_MAX = 80;
export const NOTE_MAX = 1000;
const STAR = 3000;
export const FLOORS = [
  0, 20, 75, 135, 210, 300, 420, 580, 790, 1030, 1320, 1650, 2020, 2430, 2890, 3380, 3920, 4500, 5120, 5780, 6480, 7230, 8020, 8840, 9710,
  10630, 11580, 12580, 13610, 14690, 15810, 16970, 18170, 19420, 20710, 22030, 23400, 24820, 26270, 27760, 29300, 30880, 32500, 34160, 35860,
  37610, 39390, 41220, 43090, 45000,
];
/** The levels of a rank: [first, last]. */
export const levelsOf = (rank) => (rank === 11 ? [50, 50] : [(rank - 1) * 5 + 1, Math.min(rank * 5, 49)]);

export function levelAt(points) {
  const level = FLOORS.findLastIndex((floor) => points >= floor) + 1;
  const legend = level === 50;
  const all = legend ? Math.floor((points - FLOORS[49]) / STAR) : 0;
  const rank = legend ? 11 : Math.floor((level - 1) / 5) + 1;
  const start = FLOORS[level - 1] + all * STAR;
  const next = legend ? start + STAR : FLOORS[level];
  return { points, level, legend, rank, stars: all % 5, volume: rank + Math.floor(all / 5), step: legend ? 5 : level - levelsOf(rank)[0] + 1, start, next, fraction: (points - start) / (next - start) };
}

/* ---------- the prepared listener ---------- */

/**
 * Badge, points, days since it was earned, the volume it stands in. Every one follows from the books below; see docs/spec2/api-badges.md.
 * The Polish owner has heard four readers and not five, but five genres: badge 21 instead of 20.
 */
const EARNED = inEdition({
  en: [
    [1, 10, 29, 1], [2, 25, 28, 1], [34, 50, 25, 1], [13, 25, 24, 1],
    [7, 25, 22, 2], [26, 50, 22, 2], [25, 50, 21, 2], [24, 25, 20, 2], [3, 50, 18, 2], [14, 50, 11, 2], [20, 50, 10, 2],
    [39, 50, 7, 3], [28, 10, 2, 3],
  ],
  pl: [
    [1, 10, 29, 1], [2, 25, 28, 1], [34, 50, 27, 1], [13, 25, 26, 1],
    [7, 25, 24, 2], [26, 50, 24, 2], [25, 50, 23, 2], [24, 25, 22, 2], [3, 50, 22, 2], [14, 50, 19, 2], [21, 50, 10, 3],
    [39, 50, 9, 3], [28, 10, 2, 3],
  ],
});
const SEALED = [[41, 100, 13]];
const NEW = [28]; // claimed but not looked at yet; a closed seal is always new
/** Books heard to the end, days ago, the volume. */
const FINISHED = inEdition({
  en: [['alice-in-wonderland', 24, 1], ['dr-jekyll-and-mr-hyde', 20, 2], ['frankenstein', 11, 2], ['hound-of-the-baskervilles', 6, 3]],
  // Here 'frankenstein' is Portret Doriana Graya (books.pl.js). Frankenstein itself is the book of the badge under the seal.
  pl: [['alice-in-wonderland', 26, 1], ['dr-jekyll-and-mr-hyde', 24, 2], ['frankenstein', 19, 2], ['pl-frankenstein', 12, 3], ['hound-of-the-baskervilles', 8, 3]],
});
/** What each finished volume holds, in minutes; the last one holds the rest. `best`: its longest streak. */
const VOLUMES = inEdition({
  en: { 1: { wall: 226, content: 215, best: 3, genre: 'Fantasy' }, 2: { wall: 688, content: 695, best: 6, genre: 'Horror' }, 3: { best: 6, genre: 'Crime' } },
  pl: { 1: { wall: 198, content: 190, best: 3, genre: 'Fantastyka' }, 2: { wall: 762, content: 770, best: 6, genre: 'Klasyka' }, 3: { best: 6, genre: 'Kryminał' } },
});
/** All that the example says was heard, in seconds: of the recordings, and by the clock (as stats.js counts it). */
export const HEARD = BOOKS.reduce((sum, { start }) => sum + (start?.position ?? 0), 0);
const HEARD_WALL = BOOKS.reduce((sum, { start }) => sum + (start ? start.position / start.speed : 0), 0);
const pointsOf = new Map([...EARNED, ...SEALED].map(([id, points]) => [id, points]));

const DEFAULTS = Object.freeze({
  base: 'listener', // 'listener' | 'new' | 'kept': the history was cleared, the badges stayed
  opened: {}, // seal → day it was opened
  seen: [], // badges looked at here
  tracked: [43, 47], pin: 43,
  mode: 'brief', visibleMode: 'brief', counter: true, columns: 3,
  reminder: 'off', minute: 19 * 60, allowed: false, // allowed: Android has been asked
  bindings: {}, // volume → { design, title, note, favorite, marks: [{ id, bookId, label, position }] }
  gone: [], // books that were finished when the history was cleared
});
const NEWCOMER = Object.freeze({ ...DEFAULTS, base: 'new', tracked: [], pin: null });

const today = () => Math.floor((Date.now() - new Date().getTimezoneOffset() * 60_000) / 86_400_000);
const secret = (id) => id >= 31 && id <= 80;
const text = (value, max) => (typeof value === 'string' ? value.slice(0, max) : '');

/** Only what the app could have written; anything else falls back to the defaults. */
function clean(raw) {
  if (!raw || typeof raw !== 'object') return DEFAULTS;
  const base = ['listener', 'new', 'kept'].includes(raw.base) ? raw.base : 'listener';
  const first = base === 'listener' ? DEFAULTS : NEWCOMER;
  const pick = (key, good) => (good(raw[key]) ? raw[key] : first[key]);
  const isDay = (n) => Number.isInteger(n) && n > 20000 && n < 60000;
  const opened = base !== 'new' && raw.opened && typeof raw.opened === 'object' ? Object.fromEntries(SEALED.filter(([id]) => isDay(raw.opened[id])).map(([id]) => [id, raw.opened[id]])) : {};
  const has = new Set(base === 'new' ? [] : pointsOf.keys());
  const tracked = Array.isArray(raw.tracked) ? [...new Set(raw.tracked)].filter((id) => Number.isInteger(id) && secret(id) && !has.has(id)).slice(0, FOLLOW_MAX) : first.tracked;
  const bindings = {};
  if (base === 'listener' && raw.bindings && typeof raw.bindings === 'object') {
    for (const [volume, b] of Object.entries(raw.bindings)) {
      if (!VOLUMES[volume] || !b || ![0, 1, 2].includes(b.design)) continue;
      bindings[volume] = {
        design: b.design, title: text(b.title, TITLE_MAX), note: text(b.note, NOTE_MAX), favorite: typeof b.favorite === 'string' ? b.favorite : null,
        marks: (Array.isArray(b.marks) ? b.marks : []).filter((m) => m && typeof m.id === 'string' && typeof m.bookId === 'string' && Number.isFinite(m.position))
          .map((m) => ({ id: m.id, bookId: m.bookId, label: m.label ? text(m.label, 80) : null, position: m.position })),
      };
    }
  }
  const on = (value) => typeof value === 'boolean';
  return Object.freeze({
    base, opened, tracked, bindings,
    seen: Array.isArray(raw.seen) ? raw.seen.filter((id) => pointsOf.has(id)) : [],
    pin: tracked.includes(raw.pin) ? raw.pin : null,
    mode: pick('mode', (x) => MODES.includes(x)), visibleMode: pick('visibleMode', (x) => MODES.slice(0, 3).includes(x)),
    counter: pick('counter', on), columns: pick('columns', (x) => x === 3 || x === 4),
    reminder: pick('reminder', (x) => ['off', 'auto', 'fixed'].includes(x)), minute: pick('minute', (x) => Number.isInteger(x) && x >= 0 && x < 1440), allowed: pick('allowed', on),
    gone: Array.isArray(raw.gone) ? raw.gone.filter((id) => typeof id === 'string') : [],
  });
}

/** One listener's record. `persist`: the visitor's. */
function createRecord(first, persist) {
  let state = first;
  let held = false;
  const listeners = new Set();
  const save = () => {
    if (!persist || held) return;
    try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* not remembered, still works */ }
  };
  const put = (next) => { state = next; for (const fn of [...listeners]) fn(); };
  const set = (patch) => { put(Object.freeze({ ...state, ...patch })); save(); };
  if (persist) {
    registerRehearsable({
      name: 'story', snapshot: () => state, // replaced, never changed in place
      restore: (copy) => { if (copy !== state) put(copy); },
      hold() { held = true; }, release() { held = false; save(); },
    });
  }
  return { get state() { return state; }, set, subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); } };
}

let stored = null;
try { stored = JSON.parse(localStorage.getItem(KEY)); } catch { /* blocked or damaged: the prepared listener */ }
const visitor = createRecord(clean(stored), true);
const apart = new WeakMap(); // a phone's own library → the record of its new listener

export function recordFor(phone) {
  const lib = libraryFor(phone);
  if (!lib.state.heard) return visitor;
  if (!apart.has(lib)) apart.set(lib, createRecord(NEWCOMER, false));
  return apart.get(lib);
}

/* ---------- what follows from it ---------- */

/** Everything the pages draw (StoryState). Days count from 1970, times are seconds. */
export function storyOf(phone) {
  const { state } = recordFor(phone);
  const { heard } = libraryFor(phone).state;
  const day = today();
  const full = state.base === 'listener';
  const kept = state.base === 'kept'; // badges without their dates
  const awards = new Map();
  let listening = full ? Math.floor(HEARD / 60) : 0;
  if (state.base !== 'new') {
    for (const [id, points, ago, volume] of EARNED) {
      awards.set(id, { id, points, secret: secret(id), claimed: true, day: full ? day - ago : null, receipt: full ? day - ago : 0, volume: full ? volume : null, seen: !NEW.includes(id) || state.seen.includes(id) || kept });
    }
    for (const [id, points, ago] of SEALED) {
      const claimed = id in state.opened;
      awards.set(id, { id, points, secret: secret(id), claimed, day: full ? day - ago : null, receipt: claimed && full ? state.opened[id] + 0.5 : 0, volume: claimed && full ? 3 : null, seen: claimed || kept || state.seen.includes(id) });
    }
  }
  const claimed = [...awards.values()].filter((a) => a.claimed).sort((a, b) => b.receipt - a.receipt);
  const sealed = [...awards.values()].filter((a) => !a.claimed);
  const badges = claimed.reduce((sum, a) => sum + a.points, 0);
  const level = levelAt(listening + badges);
  const shown = state.mode !== 'hidden';
  const counting = shown && state.counter;
  const pending = counting ? [...awards.values()].filter((a) => !a.seen).sort((a, b) => a.day - b.day) : [];

  const completions = full ? FINISHED.map(([bookId, ago, volume]) => ({ bookId, day: day - ago, volume })) : [];
  for (const book of engine.state.books) { // finished on this page: the Stats screen counts them too
    if (!book.completed || book.kind !== 'books' || completions.some((c) => c.bookId === book.id) || state.gone.includes(book.id) || (heard && !heard.includes(book.id))) continue;
    completions.push({ bookId: book.id, day, volume: level.volume });
  }
  return {
    ...state, awards, claimed, sealed, level, shown, counting, pending, completions, day, unlocked: awards.size > 0,
    points: { listening, extra: 0, badges }, content: full ? HEARD : 0, contentWall: full ? HEARD_WALL : 0, gold: 0,
    secrets: claimed.filter((a) => a.secret).length,
  };
}

/** The numbers of one volume. `total`: all listening by the clock, from the Stats record. */
export function volumeStats(story, volume, total) {
  const own = VOLUMES[volume];
  if (story.base !== 'listener' || !own) return { wall: 0, content: 0, best: 0, genre: null };
  const before = Object.entries(VOLUMES).filter(([n]) => n < volume);
  const rest = (all, key) => Math.max(0, all - before.reduce((sum, [, v]) => sum + v[key] * 60, 0));
  return { wall: own.wall ? own.wall * 60 : rest(total, 'wall'), content: own.content ? own.content * 60 : rest(story.content, 'content'), best: own.best, genre: own.genre };
}

/** The books of a phone that badges count: not courses, not podcasts. */
export function audiobooksOf(phone) {
  const lib = libraryFor(phone);
  const here = new Set(lib.allShelves()[0].bookIds);
  return engine.state.books.filter((b) => here.has(b.id) && b.kind === 'books');
}
export const bookNow = (id) => engine.book(id) ?? BOOKS.find((b) => b.id === id) ?? null;

/* ---------- what the listener can change ---------- */

export function openSeals(phone, ids) {
  const record = recordFor(phone);
  const waiting = storyOf(phone).sealed.filter((a) => ids.includes(a.id));
  if (waiting.length) record.set({ opened: { ...record.state.opened, ...Object.fromEntries(waiting.map((a) => [a.id, today()])) } });
}
export function markSeen(phone, id) {
  const record = recordFor(phone);
  const award = storyOf(phone).awards.get(id);
  if (award?.claimed && !award.seen) record.set({ seen: [...record.state.seen, id] });
}
export function follow(phone, id) {
  const record = recordFor(phone);
  const { tracked, pin } = record.state;
  if (!secret(id)) return;
  if (tracked.includes(id)) record.set({ tracked: tracked.filter((x) => x !== id), pin: pin === id ? null : pin });
  else if (tracked.length < FOLLOW_MAX) record.set({ tracked: [...tracked, id] });
}
export function pinRiddle(phone, id) {
  const record = recordFor(phone);
  if (record.state.tracked.includes(id)) record.set({ pin: record.state.pin === id ? null : id });
}
/** Turning the counter off, or hiding the badges, counts everything as looked at: it does not come back. */
export function setDisplay(phone, patch) {
  const record = recordFor(phone);
  const { state } = record;
  const next = { ...patch };
  if (patch.show !== undefined) {
    delete next.show;
    if (patch.show && state.mode === 'hidden') next.mode = state.visibleMode;
    if (!patch.show && state.mode !== 'hidden') Object.assign(next, { mode: 'hidden', visibleMode: state.mode });
  }
  if (next.mode === 'hidden' || next.counter === false) next.seen = [...pointsOf.keys()];
  record.set(next);
}
export function bind(phone, volume, binding) {
  const record = recordFor(phone);
  if (volume < storyOf(phone).level.volume) record.set({ bindings: { ...record.state.bindings, [volume]: binding } });
}
/** The history is gone: with `badges` everything, without it the badges stay, undated, with the points of the claimed ones. */
export function clearRecord(phone, { badges }) {
  const record = recordFor(phone);
  const { state } = record;
  record.set({ base: badges || state.base === 'new' ? 'new' : 'kept', opened: badges ? {} : state.opened, seen: [], bindings: {}, gone: engine.state.books.filter((b) => b.completed).map((b) => b.id) });
}
