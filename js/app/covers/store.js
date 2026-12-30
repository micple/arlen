/**
 * Which cover a book has, and the designs marked as favourites. paintCover reads it and paints again when it changes.
 *
 *   covers.of(book)               → { design: 'PR04' } or { picture: url }: what the book shows now
 *   covers.automatic(book)        → the same without the visitor's choice ("Automatic cover")
 *   covers.choice(bookId)         → the visitor's own choice, or null when the cover is automatic
 *   covers.choose(bookId, look)   → { design } or { picture }; null puts the automatic cover back
 *   covers.favorites              → ids of designs, the latest last
 *   covers.isFavorite(id), covers.toggleFavorite(id)
 *   covers.subscribe(fn)          → off
 *
 * A picture that is chosen may be a data: address, so that it is still there after a reload; one too large for the
 * browser's storage lasts for the visit.
 */
import { keyOf } from '../edition.js';
import { registerRehearsable } from '../rehearsal.js';
import { design, standIn } from './designs.js';

const KEY = keyOf('arlen-site:covers:v1');

/** The automatic covers of the site's first sixteen books (docs/spec2/CONTRACT.md, R8). The others bring their design along (books.js), and so do the Polish ones (books.pl.js). */
const TABLE = {
  'treasure-island': 'PR04', 'pride-and-prejudice': 'RO01', 'the-war-of-the-worlds': 'SF07', 'hound-of-the-baskervilles': 'HO01',
  frankenstein: 'HO06', 'the-time-machine': 'SF05', 'dr-jekyll-and-mr-hyde': 'PS08', 'alice-in-wonderland': 'FA04',
  'the-wind-in-the-willows': 'PR07', 'a-christmas-carol': 'LP08', 'around-the-world-in-eighty-days': 'PR08', 'the-call-of-the-wild': 'PR06',
  'italiano-1': 'UN15', 'italiano-2': 'UN03', 'kettle-and-compass': 'PR03', 'the-lantern-hour': 'UN02',
};

const cleanLook = (look) => {
  if (design(look?.design)) return Object.freeze({ design: look.design });
  if (typeof look?.picture === 'string' && look.picture) return Object.freeze({ picture: look.picture });
  return null;
};
function clean(raw) {
  const chosen = {};
  for (const [id, look] of Object.entries(raw?.chosen ?? {})) { const good = cleanLook(look); if (good) chosen[id] = good; }
  const favorites = Array.isArray(raw?.favorites) ? [...new Set(raw.favorites)].filter(design) : [];
  return Object.freeze({ chosen: Object.freeze(chosen), favorites: Object.freeze(favorites) });
}
function read() {
  try { return clean(JSON.parse(localStorage.getItem(KEY))); } catch { return clean(null); }
}

let state = read();
let held = false; // a showcase is running: nothing is written
const subscribers = new Set();

function save() {
  if (held) return;
  try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* it lasts for this visit */ }
}
function put(next) {
  state = clean(next);
  save();
  for (const fn of [...subscribers]) fn(state);
}

function automatic(book) {
  if (book.picture) return { picture: book.picture };
  return { design: design(book.design)?.id ?? TABLE[book.id] ?? standIn(book.id ?? book.title ?? '', book.section) };
}

export const covers = Object.freeze({
  get state() { return state; },
  get favorites() { return state.favorites; },
  of: (book) => state.chosen[book.id] ?? automatic(book),
  automatic,
  choice: (bookId) => state.chosen[bookId] ?? null,
  choose(bookId, look) {
    const { [bookId]: old, ...others } = state.chosen;
    const next = cleanLook(look);
    if (next || old) put({ ...state, chosen: next ? { ...others, [bookId]: next } : others });
  },
  isFavorite: (id) => state.favorites.includes(id),
  toggleFavorite(id) {
    const { favorites } = state;
    put({ ...state, favorites: favorites.includes(id) ? favorites.filter((x) => x !== id) : [...favorites, id] });
  },
  subscribe(fn) { subscribers.add(fn); return () => subscribers.delete(fn); },
});

registerRehearsable({
  name: 'covers',
  snapshot: () => state, // frozen: a change makes a new one
  restore(copy) { if (copy !== state) { state = copy; for (const fn of [...subscribers]) fn(state); } },
  hold() { held = true; },
  release() { held = false; save(); },
});
