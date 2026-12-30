/**
 * The listening queue: ListeningQueue.kt, SmartQueueScorer.kt and QueueAdvance.kt on the books a library has. Only the listener puts books
 * in it; what Arlen would suggest is a list of its own. A book whose folder has gone is in neither.
 *
 *   queue                 → the visitor's own, of the common library: one for every phone that shows it, and for the page
 *   queueFor(lib)         → the queue of the library a phone shows, lib = libraryFor(phone, opts): chapter 2's phone has its own
 *   queue.view()          → { books, entries: [{ id, book, reason, status }], suggestions: [{ id, book, reason }], proposed, auto, message, finished }
 *   queue.add(id) .playNext(id) .remove(id) .undoRemove() .move(id, ±1) .toFront(id) .play(id) .replace(shown) .setAuto(bool)
 *   queue.subscribe(fn) → off
 * A reason is [string key, ...arguments], so every phone says it in its own language. All of it: docs/spec2/api-store.md.
 */
import { keyOf } from '../../edition.js';
import { announce, appTIn, engine, registerRehearsable } from '../../index.js';
import { library, narratorOf, organizer } from '../../library/store.js';
import { prefs } from '../../../site/prefs.js';

const KEY = keyOf('arlen-site:queue:v1');
export const QUEUE_LIMIT = 5; // ListeningQueue.kt: SMART_QUEUE_LIMIT
const RANKED = 8; // SmartQueueScorer.kt: rankSmartQueue's default limit
const CONFIRMATION_MS = 7000; // AppViewModel.kt
const ERROR_MS = 12000;
const UNDO_MS = 20000;
/** The example's owner has lined these up. Every later queue is the visitor's; an emptied one stays empty. */
const EXAMPLE = ['treasure-island', 'the-time-machine', 'the-call-of-the-wild', 'the-wind-in-the-willows'];

/* The two dates the scorer needs and the player does not keep. Days since each book was added: the three the
   library calls "just added" are the newest. The last listening: the order is the player's, the days are invented. */
const ADDED = { 'the-war-of-the-worlds': 1, 'italiano-2': 2, 'the-call-of-the-wild': 3, 'the-lantern-hour': 9, 'kettle-and-compass': 12 };
const ADDED_LONG_AGO = 45;
const HEARD_DAYS = [0, 1, 3, 6, 10, 15, 21];

const recency = (days, maximum, horizon) => maximum * Math.min(1, Math.max(0, 1 - days / horizon));
const tally = (list) => list.reduce((map, x) => map.set(x, (map.get(x) ?? 0) + 1), new Map());

/** rankSmartQueue(): the same weights, the same order of reasons, ties by id. */
export function rank(books, limit = RANKED, tagsOf = organizer.tagsOf, daysHere = () => null) {
  const heard = books.filter((b) => b.playedAt > 0).sort((a, b) => b.playedAt - a.playedAt);
  const finished = books.filter((b) => b.completed);
  const tags = tally(finished.flatMap((b) => tagsOf(b).map((x) => x.toLowerCase())));
  const authors = tally(finished.filter((b) => b.author).map((b) => b.author.toLowerCase()));
  const narrators = tally(finished.map(narratorOf).filter(Boolean).map((x) => x.toLowerCase()));
  return books.filter((b) => !b.completed).map((book) => {
    const progress = book.duration > 0 ? Math.min(1, Math.max(0, book.position / book.duration)) : 0;
    const started = progress > 0 ? 75 + Math.max(0, 1 - Math.abs(progress - 0.5) * 2) * 45 : 0;
    const place = heard.indexOf(book);
    const played = place < 0 ? 0 : recency(HEARD_DAYS[place] ?? 30, 35, 30);
    const added = recency(daysHere(book.id) ?? ADDED[book.id] ?? ADDED_LONG_AGO, 18, 60);
    const byTag = tagsOf(book).reduce((sum, x) => sum + (tags.get(x.toLowerCase()) ?? 0), 0);
    const byAuthor = authors.get(book.author?.toLowerCase()) ?? 0;
    const byNarrator = narrators.get(narratorOf(book)?.toLowerCase()) ?? 0;
    const reason = progress > 0 ? ['discover_reason_continue', Math.min(99, Math.max(1, Math.floor(progress * 100)))]
      : byTag ? ['discover_reason_tags'] : byAuthor ? ['discover_reason_author'] : byNarrator ? ['discover_reason_narrator'] : book.favorite ? ['discover_reason_favorite'] : ['discover_reason_recent'];
    return { id: book.id, reason, score: started + played + added + byTag * 24 + byAuthor * 18 + byNarrator * 14 + (book.favorite ? 12 : 0) };
  }).sort((a, b) => b.score - a.score || (a.id < b.id ? -1 : 1)).slice(0, limit);
}

const MANUAL = ['discover_reason_manual'];
const manual = (id, reason = MANUAL) => ({ id, origin: 'manual', reason });
const REASONS = new Set(['continue', 'tags', 'author', 'narrator', 'favorite', 'recent', 'manual'].map((x) => `discover_reason_${x}`));

const example = () => ({ entries: EXAMPLE.map((id) => manual(id)), auto: false });
/** An order that an earlier visit left to Arlen was never the visitor's own: the example's queue stands there instead. */
function stored() {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY)) ?? {};
    const auto = raw.auto === true;
    if (raw.manual !== true || !Array.isArray(raw.entries)) return { ...example(), auto };
    const seen = new Set();
    const entries = raw.entries.filter((e) => e && typeof e.id === 'string' && Array.isArray(e.reason) && REASONS.has(e.reason[0]) && !seen.has(e.id) && seen.add(e.id))
      .map((e) => manual(e.id, e.reason[0] === 'discover_reason_continue' ? [e.reason[0], Math.min(99, Math.max(1, Math.floor(Number(e.reason[1])) || 1))] : [e.reason[0]]));
    return entries.length || !raw.entries.length ? { entries, auto } : { ...example(), auto }; // one of which nothing can be read is not an emptied one
  } catch { return example(); }
}

const say = (...message) => announce(appTIn(prefs.get().siteLang, ...message));
const drawnFrom = (b, tagsOf) => `${b.id}:${b.title}:${b.author}:${narratorOf(b)}:${b.duration > 0 ? Math.floor((b.position / b.duration) * 500) : 0}:${b.position > 0}:${b.completed}:${b.playedAt}:${b.favorite}:${tagsOf(b)}`;
let started = null; // { from, id }: the queue whose Play started this book, so its end goes on in the same one
let slept = false; // a sleep timer has stopped the player in this very moment

function createQueue(lib, common = null) {
  const listeners = new Set();
  let held = false; // a showcase is running: nothing is written
  let timer = 0;
  let s = { ...(common ? { entries: [] } : stored()), message: null }; // replaced with every change, never changed in place
  let removed = null; // { entry, at }: what "Undo" puts back, for as long as its message is there
  let ranked = []; // every book that is not finished, the best first
  let rankedFrom = '';

  let written = s;
  function save() {
    if (held || common) return;
    written = s;
    const { entries, auto } = s;
    try { localStorage.setItem(KEY, JSON.stringify({ entries, manual: true, auto })); } catch { /* not remembered, still works */ }
  }
  function tell() { for (const fn of [...listeners]) fn(); }
  function set(patch) {
    s = { ...s, ...patch };
    save();
    tell();
  }

  /** The books this phone has, as its library knows them. */
  function here() {
    const has = new Set(lib.allShelves()[0].bookIds);
    return lib.booksOf().filter((b) => has.has(b.id));
  }
  const byId = (id) => here().find((b) => b.id === id);

  /** The ranking follows listening and the folders. Cheap enough for five times a second. */
  function follow() {
    const books = here();
    const from = `${engine.state.bookId}|${books.map((b) => drawnFrom(b, lib.tagsOf)).join('|')}`;
    if (from === rankedFrom) return;
    rankedFrom = from;
    ranked = rank(books, Infinity, lib.tagsOf, lib.daysHere);
    // A book that has left the library leaves the queue for good, as its row does in the app's database.
    const stay = s.entries.filter((e) => books.some((b) => b.id === e.id));
    if (stay.length < s.entries.length) { s = { ...s, entries: stay }; save(); }
    tell();
  }

  /** The app's line above the mini-player. */
  function post(key, { args = [], error = false, undo = false, old = key, ...patch } = {}) {
    clearTimeout(timer);
    timer = setTimeout(quiet, error ? ERROR_MS : undo ? UNDO_MS : CONFIRMATION_MS);
    if (!undo) removed = null;
    set({ ...patch, message: { key: old, text: [key, ...args], error, undo } });
    say(key, ...args);
  }
  function quiet() { clearTimeout(timer); removed = null; if (s.message) set({ message: null }); }
  const sayPlace = (id) => {
    const book = byId(id);
    announce({ text: book.title, lang: book.lang }, `. ${appTIn(prefs.get().siteLang, 'queue_position', s.entries.findIndex((e) => e.id === id) + 1)}`);
  };
  function place(id, to) {
    const entries = [...s.entries];
    const from = entries.findIndex((e) => e.id === id);
    if (from < 0) return false;
    entries.splice(Math.min(entries.length - 1, Math.max(0, to(from))), 0, ...entries.splice(from, 1));
    set({ entries });
    return true;
  }

  /** The book in the player of this library's phones, or null. */
  const loaded = () => (lib.view().mini ? engine.state.bookId : null);
  const playable = (id) => Boolean(byId(id)) && !lib.isLeaving(id);
  /** What comes after a book, in the order the queue goes round (selectQueueAdvance). */
  function after(id) {
    const at = s.entries.findIndex((e) => e.id === id);
    return at < 0 ? s.entries : [...s.entries.slice(at + 1), ...s.entries.slice(0, at)];
  }
  function insert(id, at) {
    if (!byId(id)) { post('detail_missing_title', { error: true }); return false; }
    if (s.entries.some((e) => e.id === id)) { post('message_book_already_up_next'); return false; }
    post('message_added_up_next', { entries: s.entries.toSpliced(at, 0, manual(id)) });
    return true;
  }

  const queue = {
    subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); },
    view() {
      const books = here();
      const own = (list) => list.map((e) => ({ ...e, book: books.find((b) => b.id === e.id) })).filter((e) => e.book);
      const now = loaded();
      const next = after(now).find((e) => playable(e.id))?.id;
      const status = (id) => (id === now ? (engine.state.playing || engine.state.waiting ? 'playing' : 'paused') : now && id === next ? 'next' : null);
      return {
        books, entries: own(s.entries).map((e) => ({ ...e, status: status(e.id) })),
        suggestions: own(ranked.filter((e) => e.id !== now && !s.entries.some((x) => x.id === e.id)).slice(0, RANKED)),
        proposed: own(ranked.slice(0, QUEUE_LIMIT)), // for "Replace queue": it may name the queue's own books and the one in the player
        auto: common ? common.view().auto : s.auto, message: s.message,
        finished: books.filter((b) => b.completed).sort((a, b) => b.playedAt - a.playedAt)[0] ?? null,
        ranked: own(ranked.slice(0, RANKED + s.entries.length)), manual: true, // for the screen of Preview 13
      };
    },
    /** At the end. */
    add: (id) => insert(id, s.entries.length),
    /** Right after the book in the player, or first when that one is not in the queue. */
    playNext: (id) => insert(id, s.entries.findIndex((e) => e.id === loaded()) + 1),
    /** The place (from 1), or 0. */
    placeOf: (id) => s.entries.findIndex((e) => e.id === id) + 1,
    remove(id) {
      const at = s.entries.findIndex((e) => e.id === id);
      if (at < 0) return;
      const gone = { entry: s.entries[at], at };
      const title = byId(id)?.title;
      removed = gone;
      post(title ? 'queue_removed_title' : 'message_removed_up_next', { args: title ? [title] : [], undo: true, old: 'message_removed_up_next', entries: s.entries.toSpliced(at, 1) });
    },
    /** While message.undo: the book is back where it stood. */
    undoRemove() {
      if (!removed) return;
      const { entry, at } = removed;
      if (!byId(entry.id) || s.entries.some((e) => e.id === entry.id)) { post('queue_restore_failed', { error: true }); return; }
      set({ entries: s.entries.toSpliced(at, 0, entry) });
      quiet();
      sayPlace(entry.id);
    },
    move(id, delta) {
      const from = s.entries.findIndex((e) => e.id === id);
      if (from < 0 || !s.entries[from + delta]) return;
      place(id, () => from + delta);
      sayPlace(id);
    },
    toFront(id) { if (s.entries[0]?.id !== id && place(id, () => 0)) sayPlace(id); },
    /** Play in a row of the queue. The order stays as it is. False when the app refuses: the book's folder is on its way out. */
    play(id) {
      if (lib.isLeaving(id)) { post('message_undo_source_before_playback', { error: true }); return false; }
      started = { from: queue, id };
      engine.selectBook(id, { play: true });
      lib.played(id);
      return true;
    },
    /** Replace queue, after both lists were shown: `shown` = { current, proposed }, ids. */
    replace({ current, proposed }) {
      const next = ranked.slice(0, QUEUE_LIMIT);
      const same = (a, b) => a.join('|') === b.join('|');
      if (!next.length || !same(s.entries.map((e) => e.id), current) || !same(next.map((e) => e.id), proposed)) { post('queue_changed', { error: true }); return false; }
      post('ux_player_queue_replaced', { entries: next.map((e) => manual(e.id, e.reason)) });
      return true;
    },
    /** "Auto-play next" is a setting of the app, the same on every phone. */
    setAuto(auto) { if (common) common.setAuto(auto); else set({ auto }); },
    /** For a showcase: the queue as if the proposal had just been accepted, without a message. */
    automatic() { quiet(); set({ entries: ranked.slice(0, QUEUE_LIMIT).map((e) => manual(e.id, e.reason)) }); },
    /** The queue does not fill itself any more. */
    refresh() {},
    /**
     * A book has ended: it leaves, what stood after it moves to the front and what stood before it goes to the end, whether or not
     * "Auto-play next" is on. With `go` the first that can be played starts, unless the listener has started something meanwhile.
     */
    advance(bookId, { go = queue.view().auto } = {}) {
      const next = after(bookId);
      if (s.entries.some((e) => e.id === bookId)) set({ entries: next });
      const first = go && next.find((e) => playable(e.id));
      if (!first || engine.state.bookId !== bookId || engine.state.playing) return;
      started = { from: queue, id: first.id };
      engine.selectBook(first.id, { play: true });
      lib.played(first.id);
    },
  };

  if (!common) {
    registerRehearsable({
      name: 'queue',
      snapshot: () => ({ ...s, message: null }), // never changed in place
      restore(copy) {
        clearTimeout(timer);
        removed = null;
        s = copy;
        rankedFrom = '';
        follow();
      },
      hold() { held = true; },
      release() { held = false; if (s.auto !== written.auto || s.entries !== written.entries) save(); },
    });
  } else common.subscribe(tell); // for "Auto-play next"
  engine.subscribe(follow);
  organizer.subscribe(follow);
  lib.subscribe(follow);
  follow();
  return queue;
}

export const queue = createQueue(library);
const queues = new WeakMap([[library, queue]]);
export function queueFor(lib) {
  if (!queues.has(lib)) queues.set(lib, createQueue(lib, queue));
  return queues.get(lib);
}

/* The book leaves the queue its Play stood in, else the visitor's. A timer that stops at the end of the book stops there. */
engine.on('sleep-end', () => { slept = true; setTimeout(() => { slept = false; }); });
engine.on('book-end', ({ bookId, stopped = false }) => queueMicrotask(() => {
  const own = started?.id === bookId ? started.from : queue;
  own.advance(bookId, { go: own.view().auto && !stopped && !slept });
}));
