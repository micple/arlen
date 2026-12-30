/**
 * What the cover gallery remembers beside the favourites (those are in store.js): "Titles", the filter, and for each book the picture
 * of the listener's own with its crop. Saved as arlen-site:cover-gallery:v1, part of rehearsals. Loaded with the gallery only.
 *
 *   shelf.state               { titles, tags: ['1/8', …], favoritesOnly, photos: { [bookId]: { own, pinned } } }
 *   shelf.set({ titles?, tags?, favoritesOnly? })
 *   shelf.photosOf(bookId)    → { own: { picture, crop } | null, pinned: { from: 'own' | 'book', crop } | null }
 *   shelf.setPhotos(bookId, photos)
 * own: the whole picture, as a data: address; pinned: which picture the cover on show was cut from.
 */
import { keyOf } from '../edition.js';
import { registerRehearsable } from '../rehearsal.js';
import { DETAILS } from './gallery.data.js';

const KEY = keyOf('arlen-site:cover-gallery:v1');
export const TAG_KEYS = new Set(Object.values(DETAILS).flatMap(([tags]) => tags.flatMap((list, group) => list.map((i) => `${group}/${i}`))));
const NONE = Object.freeze({ own: null, pinned: null });

const cleanCrop = (raw) => (raw && ['book', 'square', 'free'].includes(raw.mode) && [raw.x, raw.y, raw.width, raw.height].every((n) => Number.isInteger(n) && n >= 0) && raw.width && raw.height
  ? Object.freeze({ mode: raw.mode, x: raw.x, y: raw.y, width: raw.width, height: raw.height }) : null);
function cleanPhotos(raw) {
  const own = typeof raw?.own?.picture === 'string' && raw.own.picture.startsWith('data:image/') ? Object.freeze({ picture: raw.own.picture, crop: cleanCrop(raw.own.crop) }) : null;
  const pinned = ['own', 'book'].includes(raw?.pinned?.from) ? Object.freeze({ from: raw.pinned.from, crop: cleanCrop(raw.pinned.crop) }) : null;
  return own || pinned ? Object.freeze({ own, pinned }) : null;
}
function clean(raw) {
  const photos = {};
  for (const [id, one] of Object.entries(raw?.photos ?? {})) { const good = cleanPhotos(one); if (good) photos[id] = good; }
  return Object.freeze({
    titles: raw?.titles === true, favoritesOnly: raw?.favoritesOnly === true,
    tags: Object.freeze(Array.isArray(raw?.tags) ? [...new Set(raw.tags)].filter((key) => TAG_KEYS.has(key)) : []), photos: Object.freeze(photos),
  });
}
function read() {
  try { return clean(JSON.parse(localStorage.getItem(KEY))); } catch { return clean(null); }
}

let state = read();
let held = false; // a showcase is running: nothing is written
const subscribers = new Set();
const tell = () => { for (const fn of [...subscribers]) fn(state); };
function save() {
  if (held) return;
  try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* it lasts for this visit */ }
}
function put(next) { state = clean(next); save(); tell(); }

export const shelf = Object.freeze({
  get state() { return state; },
  set: (change) => put({ ...state, ...change }),
  photosOf: (bookId) => state.photos[bookId] ?? NONE,
  setPhotos: (bookId, photos) => put({ ...state, photos: { ...state.photos, [bookId]: photos } }),
  subscribe(fn) { subscribers.add(fn); return () => subscribers.delete(fn); },
});

registerRehearsable({
  name: 'cover-gallery',
  snapshot: () => state, // frozen: a change makes a new one
  restore(copy) { if (copy !== state) { state = copy; tell(); } },
  hold() { held = true; },
  release() { held = false; save(); },
});
