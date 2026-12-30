/**
 * What the library shows: the chosen shelf, the layout, the quick filters, a check for new files,
 * the last search. The books themselves always come from the engine.
 *
 *   library                       the shared one: every phone agrees on the shelf
 *   createLibrary({ shelves, … })  a separate one, for a chapter with a different library
 *   libraryFor(phone, opts)       the one a phone uses. opts: { library } or { shelfId, bookIds, layout }
 */
import { inEdition, keyOf } from '../edition.js';
import { announce, appTIn, BOOKS, engine, registerRehearsable, tagLabel } from '../index.js';
import { prefs } from '../../site/prefs.js';
import { cleanDownload, downloadedBook, downloadId, isDownloadId } from './downloads.js';
import { folderOptions, genreKey, genreOf, genreTerms, keysAt } from './facts.js';
import { AUDIOBOOKS, LIBRARY_FOLDERS, OTHER_FOLDERS, SHELF_FOLDER, treeOf } from './folders.js';
import { createImport } from './import-draft.js';
import './model.strings.js';
import { cleanName, ORGANIZER_NAME_MAX, sameName } from './names.js';

export { genreTerms, narratorOf } from './facts.js';
export { cleanName, ORGANIZER_NAME_MAX };

/** The three shelves nobody makes: every book, the ones listened to, the ones from the catalogue. The last is there while it has a book. */
export const ALL = 'all';
export const RECENT = 'recent';
export const DOWNLOADS = 'downloads';
const KEY = keyOf('arlen-site:library:v1');
const CHECK_MS = 1100;
const RESULT_MS = 10000; // the app shows the outcome of a manual check for ten seconds
const RECENT_SEARCHES = 8;
const SEARCH_MAX = 120; // the search field's maxlength

/** They came to the example library after its first import and nobody has started them, the newest first: the "Just added" row. */
const JUST_ADDED = ['the-war-of-the-worlds', 'italiano-2', 'the-call-of-the-wild'];

/** One voice for the page, however many phones show this library; silent during a showcase. */
const say = (key, ...args) => announce(appTIn(prefs.get().siteLang, key, ...args));

/** What Android's folder chooser holds on a phone set up a moment ago: the books each folder leads to, on two shelves' folders (SUBFOLDERS). The other folders have none. */
const FOLDER_BOOKS = { [AUDIOBOOKS]: inEdition({
  en: ['the-war-of-the-worlds', 'frankenstein', 'around-the-world-in-eighty-days', 'the-call-of-the-wild'],
  pl: ['the-war-of-the-worlds', 'the-time-machine', 'around-the-world-in-eighty-days', 'treasure-island'],
}) };
/** A shelf's six colours (Shelves.kt), with the app's words for them. shelf.color is the place in this list. */
export const SHELF_COLORS = [['#F5A524', 'settings_accent_amber'], ['#E25D3A', 'queue_color_orange'], ['#7A9B7A', 'settings_accent_sage'], ['#8B7CD9', 'queue_color_violet'], ['#D95F8A', 'settings_accent_rose'], ['#6B8FC9', 'settings_accent_blue']];
const COLORS = SHELF_COLORS.length;
export const shelfTint = (shelf) => shelf.tint ?? SHELF_COLORS[shelf.color][0];
/** What stands on the coloured square: an icon's name, 'recent' | 'download' | 'learn' | 'headphones' | 'books'. */
export const shelfSymbol = (shelf) => ({ [RECENT]: 'recent', [DOWNLOADS]: 'download' }[shelf.id] ?? { courses: 'learn', shows: 'headphones' }[shelf.kind] ?? 'books');
const UNDO_MS = 20000; // the app's own time to change one's mind

const builtIn = new Set(BOOKS.map((b) => b.id));
const known = { has: (id) => builtIn.has(id) || isDownloadId(id) }; // a removed download may come back, so what was made of it is kept

/* ---------- filters (LibraryFilterDraft.kt, LibraryFacets.kt, LibrarySavedViews.kt) ---------- */

/** Everything the filter panel sets. The nine are fields of the library's state; a saved filter holds the same nine. folder: a key of facts.js or null; genres: keys, any of them. */
export const NO_FILTERS = Object.freeze({ listened: false, favorites: false, status: 'ALL', collection: null, tags: Object.freeze([]), authors: Object.freeze([]), folder: null, genres: Object.freeze([]), sort: 'NEWEST' });
export const STATUSES = ['ALL', 'NEW', 'STARTED', 'FINISHED'];
/** "Recently added": what came while the page was in use stands first, the newest before the others; the example's own books keep the order of their shelf. */
export const SORTS = ['NEWEST', 'TITLE', 'AUTHOR', 'LENGTH', 'PROGRESS'];
const RULES = Object.keys(NO_FILTERS);
export const rulesIn = (from) => Object.fromEntries(RULES.map((key) => [key, from[key]]));
export const sameRules = (a, b) => RULES.every((key) => (Array.isArray(a[key]) ? a[key].length === b[key].length && a[key].every((x) => b[key].includes(x)) : a[key] === b[key]));
/** How many kinds of condition narrow the shelf; the order alone hides nothing. */
export const ruleCount = (x) => Number(x.listened) + Number(x.favorites) + Number(x.status !== 'ALL') + Number(x.collection !== null) + Number(x.tags.length > 0) + Number(x.authors.length > 0)
  + Number(x.folder !== null) + Number(x.genres.length > 0);
/** Authors are compared without regard to case and spacing; '' stands for "Unknown author". */
export const authorKey = (book) => String(book.author ?? '').normalize('NFKC').trim().replace(/\s+/g, ' ').toLowerCase();
const STATUS_IS = { ALL: () => true, NEW: (b) => !(b.position > 0) && !b.completed, STARTED: (b) => b.position > 0 && !b.completed, FINISHED: (b) => b.completed };
const genreIn = (b) => genreKey(genreOf(b));
const matches = (b, x, history, tagsOf, placeOf) => STATUS_IS[x.status](b) && (!history || b.playedAt > 0) && (!x.favorites || b.favorite)
  && (x.collection === null || Boolean(organizer.categories.find((c) => c.id === x.collection)?.bookIds.includes(b.id)))
  && (!x.authors.length || x.authors.includes(authorKey(b))) && (!x.tags.length || x.tags.every((tag) => tagsOf(b).includes(tag)))
  && (x.folder === null || keysOf(placeOf(b)).includes(x.folder)) && (!x.genres.length || x.genres.includes(genreIn(b)));
const keysOf = (place) => (place ? keysAt(place) : []);
const by = (key) => (a, b) => { const [x, y] = [key(a), key(b)]; return x < y ? -1 : x > y ? 1 : 0; };
const ORDER = {
  TITLE: by((b) => b.title.toLowerCase()), AUTHOR: by((b) => String(b.author ?? '').trim().split(' ').at(-1).toLowerCase()),
  LENGTH: by((b) => -b.duration), PROGRESS: by((b) => -b.position / (b.duration || 1)),
};
/** Rules from the visitor's storage: anything that is not one is left out. */
function goodRules(x) {
  const words = (list) => (Array.isArray(list) ? [...new Set(list.filter((w) => typeof w === 'string' && w.length <= 200))].slice(0, 50) : []); // 200: a book's author may be that long
  return {
    listened: x?.listened === true, favorites: x?.favorites === true, status: STATUSES.includes(x?.status) ? x.status : 'ALL',
    collection: typeof x?.collection === 'string' ? x.collection : null, tags: words(x?.tags), authors: words(x?.authors),
    folder: typeof x?.folder === 'string' && x.folder.length <= 400 ? x.folder : null, genres: words(x?.genres), sort: SORTS.includes(x?.sort) ? x.sort : 'NEWEST',
  };
}

function stored() {
  try { return JSON.parse(localStorage.getItem(KEY)) ?? {}; } catch { return {}; }
}

/** What was made on a phone with a library of its own. The tags, favorites and bookmarks of the rest of the page do not exist there. */
const NOTHING_MADE = Object.freeze({ tagged: {}, hearts: [], marks: [] }); // book id → its tags; ids of favorites; ids of bookmarks
/** A phone on its first day, for set({ folders: false, heard: [] }). */
const FIRST_DAY = Object.freeze({ ...NOTHING_MADE, playedSince: 0, imported: false, importResult: null, importTipSeen: false, downloads: Object.freeze([]), added: Object.freeze({}), fresh: [], hidden: null, pending: [], scanStep: null, filesChecked: 0 });
/** The one shelf of a new installation. */
const STARTER = Object.freeze({ id: 'audiobooks', name: Object.freeze({ en: 'Audiobooks', pl: 'Audiobooki' }), color: 1, kind: 'books', folders: 0, bookIds: Object.freeze([]) });
const holders = new Map(); // id of a downloaded book → the libraries that have it: the player lets it go with the last one

export function createLibrary({
  shelves = null, shelfId = null, layout = 'grid', justAdded = [], recents = [], media = () => true, folders = true, persist = false,
  heard = null, rules = NO_FILTERS, views = [], activeViews = {}, storage = FOLDER_BOOKS, loose = [], pieces = {}, downloads = [], added = {}, importTipSeen = false, // what Android's chooser finds; folders of the library that stand on no shelf
} = {}) {
  const listeners = new Set();
  let timer = 0; // of the message
  let job = null; // the folders being read now: { names, added, shelfId, timers }
  let removal = 0;
  let farewell = 0;
  let parting = 0;
  let s = {
    shelves, // null: the engine's, until the visitor makes, renames or deletes one
    removing: null, // { id, name, back, until }: a deleted shelf that can still be brought back
    loose, leaving: null, // folders on no shelf; { name, until }: a folder that can still be brought back
    detached: null, // { shelfId, name, at, bookIds, until }: a folder just taken off one shelf, which can still be put back
    pieces, // folder → its books, for the parts of a folder that was imported collection by collection
    results: {}, scanning: null, // folder → [added, updated, removed] by its latest check; the folders being checked now
    notice: null, // [string key, ...arguments]: what has just happened, for a few seconds
    shelfId, // null: the first shelf
    layout, // 'grid' | 'list'
    imported: folders, // a folder was imported on this phone at some time, also when it has gone since
    importResult: null, // { folders, books, shelfId, tip }: the last import, until it is closed; read it with importInfo()
    importTipSeen, // the import tip has been used up; later results are notices
    pending: [], scanStep: null, filesChecked: 0, // books of folders being read for the first time; 'searching' | 'grouping'; for "Files checked"
    downloads, // from the catalogue, the newest first; see downloads.js
    added, // book id → when it joined this library, for those that came after its first books
    ...rules, // the filters in force, see NO_FILTERS
    views, // saved filters: [{ id, name, shelfId, rules, collectionName }]
    activeViews, // shelf → the saved filter chosen there
    fresh: justAdded, hidden: null, // joined after the first books and not hidden, the newest first (the row shows those not started); ids just hidden, for Undo
    scan: null, // null | 'first' | 'again'
    checked: false, // "No changes" after a manual check
    folders, // false: no folder has been chosen yet
    query: '', everywhere: false, recents,
    heard, // ids played in this library; the others are new here. null: as the player has them
    playedSince: 0, // with `heard`: what was played up to here (playedAt) has been forgotten
    ...NOTHING_MADE,
  };

  let held = false; // a showcase is running: nothing is written
  function save() {
    if (!persist || held) return;
    const { shelfId: shelf, layout: how, recents: words } = s;
    // A shelf on its way out is not written down: after a reload it is gone.
    let after = s.shelves?.filter((x) => x.id !== s.removing?.id);
    let alone = s.removing ? orphans(after) : s.loose;
    if (s.leaving) { after = (after ?? editable()).map((x) => without(x, s.leaving.name)); alone = alone.filter((x) => x !== s.leaving.name); }
    try { localStorage.setItem(KEY, JSON.stringify({ titles: BOOKS.length, shelfId: shelf, layout: how, recents: words, shelves: after, loose: alone, pieces: s.pieces, rules: rulesIn(s), views: s.views.filter((x) => x.shelfId !== s.removing?.id), activeViews: s.activeViews, fresh: s.fresh, added: s.added, downloads: s.downloads, importTipSeen: s.importTipSeen })); } catch { /* not remembered, still works */ }
  }
  function set(patch) {
    // { tag } is the short way to "every book with this tag" (the book screen): nothing else narrows the shelf then.
    if ('tag' in patch) { const { tag, ...rest } = patch; patch = { ...NO_FILTERS, ...rest, tags: tag ? [tag] : [], sort: s.sort, activeViews: chosen(activeShelf().id, null) }; }
    if (patch.folders === false && 'heard' in patch) { dropJob(); patch = { ...FIRST_DAY, ...patch }; } // it begins again, empty
    if (Object.entries(patch).every(([key, value]) => s[key] === value)) return;
    const had = s.downloads;
    s = { ...s, ...patch };
    if (had !== s.downloads) shareDownloads(had);
    save();
    for (const fn of [...listeners]) fn(s);
  }

  /** The player has the downloaded books of every library on the page. */
  function shareDownloads(had) {
    const ids = s.downloads.map((x) => downloadId(x.catalogId));
    for (const x of had) {
      const id = downloadId(x.catalogId);
      if (ids.includes(id)) continue;
      const others = holders.get(id);
      others?.delete(listeners);
      if (others?.size) continue;
      holders.delete(id);
      if (engine.state.bookId === id) loadAnother();
      engine.removeBook(id); // it keeps the place, the bookmarks and the name for the day the book comes back
    }
    for (const x of [...s.downloads].reverse()) {
      const id = downloadId(x.catalogId);
      if (!holders.has(id)) { holders.set(id, new Set()); engine.addBook(downloadedBook(x)); }
      holders.get(id).add(listeners);
    }
  }
  const downloaded = () => s.downloads.map((x) => downloadId(x.catalogId));

  /** The player's books as this library knows them: one not played here yet has not been started, as after a first scan. */
  const fresh = new Map(); // book id → the player's book, and the same book as it is here
  function here(b) {
    if (!s.heard) return b;
    const played = s.heard.includes(b.id);
    const favorite = b.favorite && s.hearts.includes(b.id);
    const playedAt = b.playedAt > s.playedSince ? b.playedAt : 0;
    if (favorite === b.favorite && (played ? playedAt === b.playedAt : !(b.position > 0 || b.completed || b.playedAt))) return b;
    const old = fresh.get(b.id);
    if (old?.of === b && old.played === played && old.playedAt === playedAt && old.book.favorite === favorite) return old.book;
    const book = { ...b, favorite, playedAt, ...(!played && { position: 0, completed: false, playedAt: 0, progress: 0, percent: 0, status: 'new' }) };
    fresh.set(b.id, { of: b, played, playedAt, book });
    return book;
  }
  const booksOf = (state = engine.state) => (s.heard ? state.books.map(here) : state.books);
  const tagsOf = (b) => (s.heard ? s.tagged[b.id] ?? [] : organizer.tagsOf(b));
  const fits = (b, x, history) => matches(b, x, history, tagsOf, placeOf);
  let marked = { from: null, by: null, list: null }; // the same bookmarks give the same list, so nobody draws it twice

  /** The visitor's shelves, or the single first shelf of a new installation. */
  const ownShelves = (state) => s.shelves ?? (state.shelves.length ? state.shelves
    : [{ ...STARTER, folders: 1, bookIds: state.books.map((b) => b.id) }]);

  /** A shelf with the books put on it and taken off it by hand (shelf.picks: book id → true | false). `every`: what the library has. */
  function filled(shelf, every) {
    const { picks = {} } = shelf;
    const off = (id) => picks[id] === false || s.pending.includes(id);
    const more = Object.keys(picks).filter((id) => picks[id] && every.includes(id) && !shelf.bookIds.includes(id));
    return more.length || shelf.bookIds.some(off) ? { ...shelf, bookIds: [...shelf.bookIds.filter((id) => !off(id)), ...more] } : shelf;
  }
  /** Every shelf in the app's order: All books, Recently listened, Downloads while it has a book, then the visitor's. */
  function allShelves(state = engine.state) {
    const own = ownShelves(state);
    const loaded = downloaded().filter((id) => state.books.some((b) => b.id === id));
    const every = [...new Set([...own.flatMap((x) => x.bookIds), ...booksIn(s.loose)])].filter((id) => !s.pending.includes(id)).concat(loaded);
    const byId = new Map(booksOf(state).map((b) => [b.id, b]));
    return [
      { id: ALL, system: true, nameKey: 'shelf_main_name', color: 1, kind: 'books', bookIds: every },
      { id: RECENT, system: true, nameKey: 'shelf_recent_name', color: 5, kind: 'books', bookIds: every.filter((id) => byId.get(id)?.playedAt > 0) },
      ...(loaded.length ? [{ id: DOWNLOADS, system: true, nameKey: 'catalog_downloaded', color: 2, tint: '#387D70', kind: 'books', bookIds: loaded }] : []),
      ...own.map((x) => filled(x, every)),
    ];
  }

  function activeShelf(state = engine.state) {
    const list = allShelves(state);
    return list.find((x) => x.id === s.shelfId) ?? (s.shelfId === DOWNLOADS ? list[0] : list.find((x) => !x.system) ?? list[0]);
  }

  /** Where a book lies: { source, path }, the source being a folder of this library; null for a downloaded one. */
  let places = { of: [], map: new Map() };
  function placeOf(b) {
    const now = [s.shelves, s.loose, s.pieces, engine.state.shelves];
    if (now.some((x, i) => x !== places.of[i])) places = { of: now, map: new Map() };
    if (!places.map.has(b.id)) {
      const source = allFolders().find((name) => booksIn([name]).includes(b.id));
      let path = null;
      if (source) {
        let at = tree.has(source) ? source : above(source) ?? source; // the loose files of a divided folder lie in the folder itself
        path = [at];
        while (at) { at = tree.has(source) && tree.get(at)?.folders.find((x) => tree.get(x).bookIds.includes(b.id)); if (at) path.push(at); }
      }
      places.map.set(b.id, source ? { source, path: path.join('/') } : null);
    }
    return places.map.get(b.id);
  }

  /** Everything the library screen draws, worked out the way the app does it. */
  function view(state = engine.state) {
    const shelf = activeShelf(state);
    const byId = new Map(booksOf(state).map((b) => [b.id, b]));
    const onShelf = shelf.bookIds.map((id) => byId.get(id)).filter(Boolean);
    const rules = rulesNow();
    const history = shelf.id === RECENT || rules.listened;
    const books = onShelf.filter((b) => fits(b, rules, history));
    if (history) books.sort((a, b) => b.playedAt - a.playedAt); else books.sort(ORDER[rules.sort] ?? newest);
    const views = s.views.filter((x) => x.shelfId === shelf.id);
    const saved = views.find((x) => x.id === s.activeViews[shelf.id]) ?? null;
    const missing = saved ? missingIn(saved.rules) : null;
    const broken = Boolean(missing) && (missing.collection || missing.folder || missing.tags.length > 0);
    const here = new Set(shelf.bookIds);
    const every = allShelves(state)[0].bookIds;
    // An emptied library has nothing in the player, nor has a phone of its own on which this book was not played.
    const mini = Boolean(media(state, s)) && !(persist && !every.length) && (!s.heard || (s.heard.includes(state.bookId) && every.includes(state.bookId)));
    const begun = (list) => list.filter((b) => b.position > 0 && !b.completed).sort((a, b) => b.playedAt - a.playedAt);
    const last = history ? null : begun(books)[0] ?? null;
    const started = history ? [] : begun(onShelf);
    const fresh = history ? [] : newcomers(books, s.fresh);
    return {
      shelf, books, mini,
      rules, history,
      filters: ruleCount(rules),
      views, saved, modified: Boolean(saved) && !sameRules(saved.rules, rules),
      broken, missing, // the saved filter asks for something that is gone: { tags: [], collection: bool, folder: bool }
      // Books of other shelves that these authors and tags would find.
      outside: shelf.id === RECENT || !(rules.tags.length + rules.authors.length) || rules.collection !== null || rules.folder !== null || broken ? 0
        : booksOf(state).filter((b) => !here.has(b.id) && has(b.id) && fits(b, rules, history)).length,
      // The bar at the bottom already holds that book, so the card would repeat it.
      continueBook: last && !(mini && last.id === state.bookId) ? last : null,
      // The continue card: the book listened to last that can be played now. Also when it is in the player; never beside a filter.
      resume: ruleCount(rules) ? null : started.find((b) => !isLeaving(b.id)) ?? null,
      loadedHere: here.has(state.bookId), // the player's book stands on this shelf; if not, the card says "On this shelf"
      started, // for "All started (n)": the whole shelf's, the latest first
      justAdded: fresh,
      canUndo: !history && Boolean(s.hidden?.length) && newcomers(books, [...s.hidden, ...s.fresh]).some((b) => s.hidden.includes(b.id)),
      total: onShelf.length, // the count of the pill, whatever the filters
      layouts: shelf.kind !== 'shows', // podcasts are always rows
    };
  }

  const newest = (a, b) => (s.added[b.id] ?? 0) - (s.added[a.id] ?? 0);
  /** recentlyAdded(), LibraryHome.kt: joined after the first books and not started; a row with the whole shelf in it would say nothing. */
  function newcomers(books, ids) {
    const list = ids.map((id) => books.find((b) => b.id === id)).filter((b) => b && !(b.position > 0) && !b.completed && !(b.playedAt > 0));
    return list.length < books.length ? list : [];
  }
  /** What goes into the state with books that have just joined; `before`: what the library had. Its first books are not news. */
  function joining(ids, before) {
    const fresh = ids.filter((id) => !before.includes(id));
    if (!before.length || !fresh.length) return {};
    const now = Date.now();
    return { added: { ...s.added, ...Object.fromEntries(fresh.map((id) => [id, now])) }, fresh: [...fresh, ...s.fresh.filter((id) => !fresh.includes(id))] };
  }
  const parted = (ids) => ({ fresh: s.fresh.filter((id) => !ids.includes(id)), hidden: s.hidden?.filter((id) => !ids.includes(id)) ?? null, added: Object.fromEntries(Object.entries(s.added).filter(([id]) => !ids.includes(id))) });
  const isLeaving = (id) => Boolean(s.leaving) && goesWith(s.leaving.name).includes(id);

  /* ---- filters, and the ones the visitor saved ---- */

  /** What a saved filter asks for and nobody has any more. An author or a genre without books only finds nothing, as in the app. */
  const folderThere = (key) => booksOf().some((b) => keysOf(placeOf(b)).includes(key));
  const missingIn = (rules) => ({
    tags: rules.tags.length ? rules.tags.filter((tag) => !booksOf().some((b) => tagsOf(b).includes(tag))) : [],
    collection: rules.collection !== null && !categoryOf(rules.collection), folder: rules.folder !== null && !folderThere(rules.folder),
  });

  const categoryOf = (id) => organizer.categories.find((c) => c.id === id);
  const activeView = (shelfId) => s.views.find((x) => x.id === s.activeViews[shelfId] && x.shelfId === shelfId) ?? null;
  /** The filters in force. A category or a folder that is gone no longer narrows the shelf, unless a saved filter asks for it. */
  function rulesNow() {
    const rules = rulesIn(s);
    if (rules.collection !== null && !categoryOf(rules.collection) && activeView(activeShelf().id)?.rules.collection !== rules.collection) rules.collection = null;
    if (rules.folder !== null && !folderThere(rules.folder) && activeView(activeShelf().id)?.rules.folder !== rules.folder) rules.folder = null;
    return rules;
  }
  /** What a shelf starts with: its saved filter when one is chosen there, else none. */
  const startOf = (shelfId) => activeView(shelfId)?.rules ?? NO_FILTERS;
  const chosen = (shelfId, id) => { const { [shelfId]: _, ...rest } = s.activeViews; return id ? { ...rest, [shelfId]: id } : rest; };
  function explainCleared() {
    if (s.views.some((x) => x.shelfId === activeShelf().id)) tell({}, 'filters_cleared_saved_views_kept', { key: 'library_views' });
  }
  const viewName = (raw) => cleanName(raw);
  const nameTaken = (name, shelfId, exceptId) => s.views.find((x) => x.shelfId === shelfId && x.id !== exceptId && sameName(x.name, name));
  const writeView = (id, patch) => s.views.map((x) => (x.id === id ? { ...x, ...patch } : x));

  const filters = {
    /** For the panel: a copy to change, and what it was made from. */
    draft: () => ({ shelfId: activeShelf().id, viewId: activeView(activeShelf().id)?.id ?? null, original: rulesNow(), edited: rulesNow(), target: null }),
    /** How many books a draft would show. */
    count({ shelfId, edited, target }) {
      const list = allShelves();
      const ids = list.find((x) => x.id === (target ?? shelfId))?.bookIds ?? [];
      return booksOf().filter((b) => ids.includes(b.id) && fits(b, edited, shelfId === RECENT || edited.listened)).length;
    },
    /** The authors, tags, folders and genres of the shelf, each { id, count, label }, with their books counted; a chosen one stays even when it has none left. No rows: the panel has no such entry. */
    options(rules) {
      const { bookIds } = activeShelf();
      const all = booksOf();
      const scoped = bookIds.map((id) => all.find((b) => b.id === id)).filter(Boolean);
      const tally = (keysOf, chosenOnes) => {
        const counts = new Map(chosenOnes.map((key) => [key, 0]));
        for (const b of scoped) for (const key of keysOf(b)) counts.set(key, (counts.get(key) ?? 0) + 1);
        return [...counts];
      };
      return {
        authors: tally((b) => [authorKey(b)], rules.authors).map(([id, count]) => ({ id, count, label: (scoped.find((b) => authorKey(b) === id) ?? all.find((b) => authorKey(b) === id))?.author?.trim() || id }))
          .sort((a, b) => Number(!a.id) - Number(!b.id) || by((x) => x.id)(a, b)),
        tags: tally(tagsOf, rules.tags).map(([id, count]) => ({ id, count, label: tagLabel(id) })).sort((a, b) => a.label.localeCompare(b.label, prefs.get().siteLang)),
        // { …, loose: true }: "Files outside subfolders" belongs after the label.
        folders: folderOptions(scoped.map(placeOf), rules.folder),
        genres: tally((b) => (genreIn(b) ? [genreIn(b)] : []), rules.genres).map(([id, count]) => ({ id, count, label: genreOf(scoped.find((b) => genreIn(b) === id) ?? {}) ?? id }))
          .sort(by((x) => x.label.toLowerCase())),
      };
    },
    /** False when the shelf or the filters have changed since the draft was made: nothing is overwritten. */
    apply({ shelfId, viewId, original, edited, target }) {
      const here = activeShelf().id;
      if (shelfId !== here || viewId !== (activeView(here)?.id ?? null) || !sameRules(original, rulesNow())) return false;
      if (target) {
        if (s.removing?.id === target || !editable().some((x) => x.id === target)) return false;
        set({ ...edited, collection: null, listened: here === RECENT || edited.listened, sort: here === RECENT ? startOf(target).sort : edited.sort, shelfId: target, activeViews: chosen(target, null), checked: false, notice: null });
        return true;
      }
      if (sameRules(original, edited)) return true;
      set(edited);
      if (ruleCount(original) && !ruleCount(edited)) explainCleared();
      return true;
    },
    toggle(key) {
      set({ [key]: !s[key] });
      if (!ruleCount(rulesNow())) explainCleared();
    },
    clear() {
      const { filters: count, saved } = api.view();
      set({ ...NO_FILTERS, sort: s.sort, activeViews: chosen(activeShelf().id, null) });
      if (count || saved) explainCleared();
    },
    showInAllBooks() { set({ ...rulesNow(), collection: null, shelfId: ALL, activeViews: chosen(ALL, null), checked: false, notice: null }); },
    /* Saved filters. Each returns null, or why not as [string key, ...arguments]. */
    select(id) {
      if (!id) { filters.clear(); return; }
      const shelfId = activeShelf().id;
      const found = s.views.find((x) => x.id === id && x.shelfId === shelfId);
      if (found) set({ ...found.rules, activeViews: chosen(shelfId, id) });
    },
    saveAs(raw) {
      const shelfId = activeShelf().id;
      const name = viewName(raw);
      if (!name) return ['saved_view_name_empty'];
      const same = nameTaken(name, shelfId);
      if (same) return ['saved_view_exists', same.name];
      const rules = rulesNow();
      const id = `f${Date.now().toString(36)}${s.views.length}`;
      tell({ views: [...s.views, { id, name, shelfId, rules, collectionName: categoryOf(rules.collection)?.name ?? null }], activeViews: chosen(shelfId, id) }, 'saved_view_saved', name);
      return null;
    },
    saveChanges() {
      const mine = activeView(activeShelf().id);
      if (!mine) return;
      const rules = rulesNow();
      tell({ views: writeView(mine.id, { rules, collectionName: categoryOf(rules.collection)?.name ?? mine.collectionName }) }, 'saved_view_changes_saved', mine.name);
    },
    revert() { set({ ...startOf(activeShelf().id) }); },
    rename(id, raw) {
      const mine = s.views.find((x) => x.id === id);
      const name = viewName(raw);
      if (!mine) return ['saved_view_unavailable'];
      if (!name) return ['saved_view_name_empty'];
      const same = nameTaken(name, mine.shelfId, id);
      if (same) return ['saved_view_exists', same.name];
      tell({ views: writeView(id, { name }) }, 'saved_view_renamed', name);
      return null;
    },
    /** The copy gets the first free number, and is the one shown. Changes not saved yet stay on screen, on the original. */
    copy(id) {
      const mine = s.views.find((x) => x.id === id);
      if (!mine) return;
      let n = 2;
      const numbered = () => { const end = ` (${n})`; return mine.name.slice(0, ORGANIZER_NAME_MAX - end.length) + end; };
      while (nameTaken(numbered(), mine.shelfId)) n++;
      const name = numbered();
      const copy = { ...mine, id: `f${Date.now().toString(36)}${s.views.length}`, name };
      const still = sameRules(rulesIn(s), mine.rules);
      tell({ views: [...s.views, copy], ...(still && { activeViews: chosen(mine.shelfId, copy.id) }) }, 'saved_view_saved', name);
    },
    remove(id) {
      const mine = s.views.find((x) => x.id === id);
      if (!mine) return;
      const active = s.activeViews[mine.shelfId] === id;
      tell({ views: s.views.filter((x) => x !== mine), ...(active && { ...NO_FILTERS, sort: s.sort, activeViews: chosen(mine.shelfId, null) }) }, 'saved_view_removed', mine.name);
    },
    /** A saved filter that asks for a deleted category, folder or tag goes on without it. */
    dropMissing(id) {
      const mine = s.views.find((x) => x.id === id);
      if (!mine) return;
      const gone = missingIn(mine.rules);
      const good = (rules) => ({
        tags: rules.tags.filter((tag) => !gone.tags.includes(tag)), collection: gone.collection && rules.collection === mine.rules.collection ? null : rules.collection,
        folder: gone.folder && rules.folder === mine.rules.folder ? null : rules.folder,
      });
      tell({ views: writeView(id, { rules: { ...mine.rules, ...good(mine.rules) }, ...(gone.collection && { collectionName: null }) }), ...good(s) }, 'saved_view_changes_saved', mine.name);
    },
  };

  /* ---- the visitor's own shelves ---- */

  /** As they are kept: the books of their folders, without what was put on or taken off by hand. Every change begins here. */
  const editable = () => ownShelves(engine.state);
  const shown = (shelf) => (typeof shelf.name === 'string' ? shelf.name : shelf.name[prefs.get().siteLang] ?? shelf.name.en);
  const booksIn = (list) => [...new Set(list.flatMap((folder) => storage[folder] ?? s.pieces[folder] ?? tree.get(folder)?.bookIds ?? []))].filter((id) => engine.state.books.some((b) => b.id === id));

  /* ---- the folders it is read from ---- */

  /** A shelf from before folders had names has one of the demo's, or as many as it counted. */
  const namesOf = (x) => x.from ?? ((x.folders ?? 1) ? [SHELF_FOLDER[x.id] ?? AUDIOBOOKS] : []);
  const withFolders = (x, from, bookIds) => ({ ...x, from, folders: from.length, bookIds });
  /** The shelf without that folder: a book that another of its folders has too stays. */
  function without(x, name) {
    const from = namesOf(x).filter((n) => n !== name);
    if (from.length === namesOf(x).length) return x;
    const rest = booksIn(from);
    const gone = booksIn([name]);
    return withFolders(x, from, x.bookIds.filter((id) => rest.includes(id) || !gone.includes(id)));
  }
  const tree = treeOf(storage);
  const above = (name) => tree.get(name)?.parent ?? (s.pieces[name] && !tree.has(name) ? AUDIOBOOKS : null);
  const isInside = (name, folder) => { for (let up = above(name); up; up = above(up)) if (up === folder) return true; return false; };
  /** A folder inside one that the library reads already, or around one: the app does not read the same files twice. */
  const overlaps = (name) => allFolders().some((x) => isInside(name, x) || isInside(x, name));
  /** Every folder in the library, in the order of the shelves. */
  const allFolders = () => [...new Set([...editable().flatMap(namesOf), ...s.loose])];
  /** What stands on no shelf once the shelves are these: the folder and its books stay in "All books". */
  const orphans = (shelves) => allFolders().filter((name) => !shelves.some((x) => namesOf(x).includes(name)));
  const has = (id) => allShelves()[0].bookIds.includes(id);
  /** The books that came with folders. */
  const fromFolders = () => [...new Set([...editable().flatMap((x) => x.bookIds), ...booksIn(s.loose)])];
  /** The books that leave the library with a folder. */
  const goesWith = (name) => {
    const stay = new Set([...editable().flatMap((x) => without(x, name).bookIds), ...booksIn(s.loose.filter((x) => x !== name))]);
    return fromFolders().filter((id) => !stay.has(id));
  };
  function waitForFarewell() {
    clearTimeout(farewell);
    if (!s.leaving) return;
    farewell = setTimeout(() => {
      if (!s.leaving || held) return; // a showcase has the library; release() starts this wait again
      const { name } = s.leaving;
      const ids = goesWith(name);
      // The books leave; their places, bookmarks, tags and hearts wait for them (history_disconnect_detail).
      tell({ shelves: editable().map((x) => without(x, name)), loose: s.loose.filter((x) => x !== name), leaving: null, ...parted(ids) }, 'history_disconnected', name);
      loadAnother();
    }, Math.max(0, s.leaving.until - Date.now()));
  }
  /** The app empties its player when the loaded book goes. This page's player always holds one: the last of those that stay. */
  function loadAnother() {
    const { books, bookId } = engine.state;
    if (has(bookId)) return;
    const next = books.filter((b) => has(b.id)).sort((a, b) => b.playedAt - a.playedAt)[0];
    if (next) engine.selectBook(next.id, { play: false }); else engine.pause();
  }
  /**
   * Looks through some folders. `added`: the books a folder that has just come brings; they are in sight when it has been read.
   * `shelfId`: the shelf an import opened, for its tip. quiet: the line on screen stays as it is; said: and nothing is read out.
   */
  function look(names, { added = null, quiet = false, said = false, shelfId = null } = {}) {
    endLook({ quiet: true });
    clearTimeout(timer);
    const files = booksIn(names).reduce((sum, id) => sum + (engine.book(id)?.fileCount ?? 0), 0);
    job = {
      names, added, shelfId,
      timers: [
        setTimeout(() => set({ filesChecked: Math.ceil(files / 2) }), CHECK_MS * 0.3),
        setTimeout(() => set({ filesChecked: files, scanStep: 'grouping' }), CHECK_MS * 0.6),
        setTimeout(() => endLook(), CHECK_MS),
      ],
    };
    set({
      scan: 'again', scanning: names, scanStep: 'searching', filesChecked: 0, pending: added ?? [], checked: false,
      ...(added?.length && { importResult: null }), ...(!quiet && { notice: added ? ['message_source_added_shelf', names[0]] : null }),
    });
    if (added && !quiet) say('message_source_added_shelf', names[0]); else if (!said) say('root_status_scanning');
  }
  function dropJob() { for (const id of job?.timers ?? []) clearTimeout(id); job = null; }
  /** The folders have been read; quiet: something else begins, so the result is only kept. */
  function endLook({ quiet = false } = {}) {
    if (!job) return;
    const { names, added, shelfId } = job;
    dropJob();
    const results = { ...s.results };
    for (const name of names) delete results[name];
    const found = added?.length ? ['scan_changes', added.length, 0, 0] : null;
    if (found) for (const name of names) results[name] = [names.length > 1 ? booksIn([name]).filter((x) => added.includes(x)).length : added.length, 0, 0];
    set({
      scan: null, scanning: null, scanStep: null, pending: [], results,
      ...(found && { importResult: { folders: names, books: added.length, shelfId, tip: shelfId !== null } }), ...(!quiet && { checked: !found, notice: found }),
    });
    if (quiet) return;
    say(...(found ?? ['scan_no_changes']));
    clearTimeout(timer);
    timer = setTimeout(() => set({ checked: false, notice: null }), RESULT_MS);
  }

  /** An argument { key } is one of the app's own words, said in whatever language the screen has. */
  function tell(patch, ...notice) {
    clearTimeout(timer);
    set({ ...patch, checked: false, notice });
    say(...notice.map((x) => (x?.key ? appTIn(prefs.get().siteLang, x.key) : x)));
    timer = setTimeout(() => set({ notice: null }), RESULT_MS);
  }
  function waitForUndo() {
    clearTimeout(removal);
    if (!s.removing) return;
    removal = setTimeout(() => {
      if (!s.removing) return; // a showcase has the shelves; restore() starts this wait again
      const { id, name } = s.removing;
      const stay = editable().filter((x) => x.id !== id);
      tell({ shelves: stay, loose: orphans(stay), removing: null, views: s.views.filter((x) => x.shelfId !== id) }, 'message_shelf_removed', name);
    }, Math.max(0, s.removing.until - Date.now()));
  }

  /** The folder has left the shelf already; after twenty seconds it can no longer be put back with one press. */
  function waitForReturn() {
    clearTimeout(parting);
    if (!s.detached) return;
    parting = setTimeout(() => {
      if (!s.detached || held) return; // as above: release() starts this wait again
      const { name } = s.detached;
      tell({ detached: null }, 'message_folder_detached', name);
    }, Math.max(0, s.detached.until - Date.now()));
  }

  const api = {
    /** Shelf names are compared as the app does it: without regard to case or spacing. */
    nameInUse: (name, exceptId) => editable().some((x) => x.id !== exceptId && sameName(shown(x), name)),
    freeColor() {
      const used = new Set(editable().map((x) => x.color));
      return Array.from({ length: COLORS }, (_, i) => i).find((i) => !used.has(i)) ?? 0;
    },
    knowsFolder: (folder) => booksIn([folder]).length > 0,
    /** The new shelf is the one on screen at once. Folders are looked through, as after "Create & scan". */
    createShelf({ name, kind, color, folders: from = [] }) {
      const shelf = { id: `own-${Date.now().toString(36)}`, name, color, kind, folders: from.length, from: [...from], bookIds: booksIn(from) };
      const before = allShelves()[0].bookIds;
      const unread = from.filter((x) => !allFolders().includes(x));
      const added = booksIn(unread).filter((x) => !before.includes(x));
      const patch = { shelves: [...editable(), shelf], loose: s.loose.filter((x) => !from.includes(x)), shelfId: shelf.id, ...NO_FILTERS, folders: true, ...(from.length && { imported: true }), ...joining(added, before) };
      if (!from.length) { tell(patch, 'message_shelf_created', name); return; }
      tell({ ...patch, ...(unread.length && { pending: added }) }, 'message_shelf_created_scanning', name, from.length);
      if (unread.length) look(unread, { added, quiet: true, said: true });
    },
    /** An empty shelf for one book, from "Book shelves". Null, or why not as [string key, ...arguments]. The open shelf stays. */
    createShelfFor(bookId, raw) {
      const name = cleanName(raw);
      if (!name) return ['message_shelf_name_empty'];
      if (api.nameInUse(name)) return ['message_shelf_exists', name];
      set({ shelves: [...editable(), { id: `own-${Date.now().toString(36)}${editable().length}`, name, color: api.freeColor(), kind: 'books', folders: 0, from: [], bookIds: [], picks: has(bookId) ? { [bookId]: true } : {} }] });
      return null;
    },
    /** The visitor's shelves and whether this book stands on each: [{ shelf, on }]. */
    shelvesOf: (bookId) => allShelves().filter((x) => !x.system && x.id !== s.removing?.id).map((shelf) => ({ shelf, on: shelf.bookIds.includes(bookId) })),
    /** One book on or off one shelf, whatever its folder does. At once and without a message; the book stays in the library. */
    putOnShelf(bookId, shelfId, on) {
      const mine = editable().find((x) => x.id === shelfId);
      if (!mine || !has(bookId)) return false;
      const { [bookId]: _, ...picks } = mine.picks ?? {};
      if (mine.bookIds.includes(bookId) !== Boolean(on)) picks[bookId] = Boolean(on);
      set({ shelves: editable().map((x) => (x === mine ? { ...x, picks } : x)) });
      return true;
    },
    updateShelf(id, { name, kind, color }) {
      const next = editable().map((x) => (x.id === id ? { ...x, kind, color, name: name === shown(x) ? x.name : name, touched: true } : x));
      set({ shelves: next });
      say('message_shelf_updated');
    },
    /** Links a folder to a shelf (to none for "All books" and "Recently listened") and looks through it. */
    addFolder(id, folder) {
      if (s.leaving) { tell({}, 'history_disconnect_pending'); return; }
      if (overlaps(folder)) { tell({}, 'import_overlap'); return; }
      const before = allShelves()[0].bookIds;
      const own = editable();
      const shelf = own.find((x) => x.id === id);
      const patch = shelf ? {
        shelves: own.map((x) => (x.id === id && !namesOf(x).includes(folder) ? withFolders(x, [...namesOf(x), folder], [...new Set([...x.bookIds, ...booksIn([folder])])]) : x)),
        loose: s.loose.filter((x) => x !== folder),
      } : { loose: allFolders().includes(folder) ? s.loose : [...s.loose, folder] };
      const added = booksIn([folder]).filter((x) => !before.includes(x));
      set({ ...patch, folders: true, imported: true, pending: added, ...joining(added, before) });
      look([folder], { added });
    },
    /** The folders of one shelf, or of the whole library: [{ name, bookIds }]. A book in two of them counts in the first. */
    foldersOf(id) {
      const shelf = editable().find((x) => x.id === id);
      const seen = new Set();
      const here = shelf ? shelf.bookIds : fromFolders();
      return (shelf ? namesOf(shelf) : allFolders()).map((name) => ({ name, bookIds: booksIn([name]).filter((x) => here.includes(x) && !seen.has(x) && seen.add(x)) }));
    },
    /** Off one shelf only: the folder and its books stay in the library. */
    detachFolder(id, name) {
      const shelves = editable().map((x) => (x.id === id ? without(x, name) : x));
      set({ shelves, loose: orphans(shelves) });
    },
    /** Out of the library with its books, after twenty seconds in which it can be undone. */
    removeFolder(name) {
      if (s.leaving) { tell({}, 'history_disconnect_pending'); return; }
      if (!allFolders().includes(name)) return;
      if (goesWith(name).includes(engine.state.bookId)) engine.pause();
      clearTimeout(timer);
      set({ leaving: { name, until: Date.now() + UNDO_MS }, checked: false, notice: null });
      say('source_removing', name);
      waitForFarewell();
    },
    undoRemoveFolder() {
      if (!s.leaving) return;
      const { name } = s.leaving;
      clearTimeout(farewell);
      tell({ leaving: null }, 'message_kept_named', name);
    },
    /** detachFolder with twenty seconds to change one's mind: the shelf editor's "Detach". One at a time, as in the app. */
    detachForUndo(id, name) {
      if (s.detached) { tell({}, 'message_finish_folder_change'); return; }
      const shelf = editable().find((x) => x.id === id);
      const at = shelf ? namesOf(shelf).indexOf(name) : -1;
      if (at < 0) return;
      api.detachFolder(id, name);
      set({ detached: { shelfId: id, name, at, bookIds: shelf.bookIds, until: Date.now() + UNDO_MS } });
      say('shelves_detached_name', name);
      waitForReturn();
    },
    undoDetach() {
      if (!s.detached) return;
      const { shelfId: id, name, at, bookIds } = s.detached;
      clearTimeout(parting);
      const shelves = editable().map((x) => {
        if (x.id !== id || namesOf(x).includes(name)) return x;
        const back = [...bookIds.filter((b) => x.bookIds.includes(b) || booksIn([name]).includes(b)), ...x.bookIds];
        return withFolders(x, namesOf(x).toSpliced(at, 0, name), [...new Set(back)]);
      });
      tell({ shelves, loose: orphans(shelves).filter((x) => x !== name), detached: null }, 'message_folder_restored', name);
    },
    /**
     * What "Import collections" can make of a folder (CollectionImportPlanner.kt): { whole, folders, split }, each row
     * { name, known, blocked, subfolders, bookIds }. known: in the library already; blocked: it overlaps one that is.
     * split: the folder is in the library whole, and its parts can become folders of their own. canCombine: some parts are in the
     * library already, and the rest may join them on one shelf. The window itself uses startImport().
     */
    planImport(name, others) {
      const have = allFolders();
      const inside = (tree.get(name)?.folders ?? []).map((sub) => [sub, booksIn([sub])]).filter(([, ids]) => ids.length);
      const rest = booksIn([name]).filter((id) => !inside.some(([, ids]) => ids.includes(id)));
      const mine = have.find((x) => s.pieces[x] && s.pieces[x].join() === rest.join() && rest.length); // "Other recordings", in the language it was imported in
      const parts = inside.length && rest.length ? [...inside, [mine ?? others, rest]] : inside;
      const besides = have.filter((x) => x !== name); // the folder itself is no obstacle to its own parts
      const under = (folder) => tree.get(folder)?.folders.length ?? 0;
      const row = ([part, bookIds]) => ({ name: part, subfolders: under(part), known: have.includes(part), blocked: !have.includes(part) && besides.some((x) => isInside(part, x) || isInside(x, part) || (isInside(name, x) && !tree.has(part))), bookIds });
      const folders = parts.map(row);
      const split = have.includes(name);
      const blocked = !split && (overlaps(name) || folders.some((x) => x.known));
      return {
        whole: { name, subfolders: under(name), known: split, blocked, bookIds: booksIn([name]) }, folders,
        split: split && folders.length > 0, canCombine: blocked && folders.length > 0 && !folders.some((x) => x.blocked),
      };
    },
    /** The choices of the import window for one folder: see import-draft.js. others: t('import_others'). organize: opened to divide a folder of the library. */
    startImport(folder, others, { organize = false } = {}) {
      return createImport({
        folder, organize, plan: api.planImport(folder, others), nameOf: shown, foldersOn: namesOf,
        shelves: () => (starter() ? [] : editable().filter((x) => x.id !== s.removing?.id)),
        isEmpty: (x) => !namesOf(x).length && !x.bookIds.length && !Object.keys(x.picks ?? {}).length && !organizer.categories.some((c) => c.shelfId === x.id),
        waiting: () => s.leaving, open: (id) => api.selectShelf(id), confirm: (plan, targets) => api.importShelves(plan, targets),
      });
    },
    /** targets: [{ folder, name, shelfId }]; without shelfId a shelf of that name is made. All or nothing: returns null, or why not as [key, ...args]. */
    importShelves(plan, targets) {
      if (s.leaving || s.removing || s.detached) return ['message_finish_folder_change'];
      const wholly = targets.some((x) => x.folder === plan.whole.name);
      const divides = plan.split && !wholly;
      const rows = [plan.whole, ...plan.folders];
      const had = allShelves()[0].bookIds;
      let own = editable();
      if (starter()) own = [];
      let list = allFolders();
      const parts = plan.folders.map((x) => x.name);
      if (divides) {
        own = own.map((x) => (namesOf(x).includes(plan.whole.name) ? withFolders(x, namesOf(x).flatMap((n) => (n === plan.whole.name ? parts : [n])), x.bookIds) : x));
        list = list.flatMap((n) => (n === plan.whole.name ? parts : [n]));
      }
      const into = new Set();
      for (const [i, { folder, name, shelfId }] of targets.entries()) {
        const { bookIds } = rows.find((x) => x.name === folder);
        const names = plan.canCombine && folder === plan.whole.name ? parts : [folder];
        list.push(...names.filter((x) => !list.includes(x)));
        const link = (x) => (names.every((n) => namesOf(x).includes(n)) ? x : withFolders(x, [...new Set([...namesOf(x), ...names])], [...new Set([...x.bookIds, ...bookIds])]));
        if (shelfId) { own = own.map((x) => (x.id === shelfId ? link(x) : x)); into.add(shelfId); continue; }
        if (own.some((x) => sameName(shown(x), name))) return ['message_shelf_exists', name];
        const used = new Set(own.map((x) => x.color));
        const id = `own-${Date.now().toString(36)}${i}`;
        own = [...own, { id, name, kind: 'books', color: Array.from({ length: COLORS }, (_, c) => c).find((c) => !used.has(c)) ?? 0, folders: names.length, from: names, bookIds }];
        into.add(id);
      }
      const added = [...new Set(targets.flatMap((x) => rows.find((r) => r.name === x.folder).bookIds))].filter((x) => !had.includes(x));
      const seen = divides ? parts : targets.flatMap((x) => (plan.canCombine && x.folder === plan.whole.name ? parts : [x.folder])).filter((n) => !rows.find((r) => r.name === n).known);
      const opened = into.size === 1 ? [...into][0] : ALL;
      set({
        shelves: own, loose: list.filter((n) => !own.some((x) => namesOf(x).includes(n))),
        pieces: { ...s.pieces, ...Object.fromEntries(plan.folders.filter((x) => list.includes(x.name)).map((x) => [x.name, x.bookIds])) },
        shelfId: opened, ...startOf(opened), folders: true, imported: true, pending: added, ...joining(added, had),
        importResult: { folders: [], books: 0, shelfId: opened, tip: true }, // nothing new to read: the tip still shows where the shelves are
      });
      if (seen.length) look(seen, { added, quiet: true, shelfId: opened });
      return null;
    },
    /**
     * What the library says about the last import, or null: { tip, added, books, shelves, example }. tip: the dark box under the pill, once and
     * only on the shelf the import opened; else the notice that waits until it is closed. added: false when there was nothing new, and the text
     * is only "8 books". shelves: how many got something, 0 when it is not said. example: the shelf the tip's sentence names, null for start_tip.
     */
    importInfo(state = engine.state) {
      const r = s.importResult;
      if (!r || s.scan) return null;
      const list = allShelves(state);
      const shelf = activeShelf(state);
      const tip = r.tip && !s.importTipSeen && shelf.id === r.shelfId;
      if (!tip && !r.books) return null;
      const own = list.filter((x) => !x.system && x.id !== s.removing?.id && x.bookIds.length);
      const shelves = r.books ? own.filter((x) => namesOf(x).some((n) => r.folders.includes(n))).length : own.length;
      return { tip, added: r.books > 0, books: r.books || shelf.bookIds.length, shelves: tip && shelf.id !== ALL ? 0 : shelves, example: tip ? (shelf.id === ALL ? own[0] ?? null : list[0]) : null };
    },
    /** X on the tip or on the notice, and "Show shelves" on either. The tip never comes again. */
    closeImportInfo() { if (s.importResult) set({ importResult: null, ...(api.importInfo()?.tip && { importTipSeen: true }) }); },

    /* The catalogue's books. */
    /** Puts a finished download in the library and on "Downloads". raw: see downloads.js; shelfIds: also on these shelves. Returns the book's id, or null when no book can be made of it. */
    addDownload(raw, { shelfIds = [] } = {}) {
      const def = cleanDownload({ ...raw, at: Date.now() });
      if (!def) return null;
      const id = downloadId(def.catalogId);
      if (downloaded().includes(id)) return id;
      const before = allShelves()[0].bookIds;
      const own = editable();
      set({
        downloads: [def, ...s.downloads], folders: true, ...joining([id], before), ...(!before.length && { shelfId: ALL }),
        ...(own.some((x) => shelfIds.includes(x.id)) && { shelves: own.map((x) => (shelfIds.includes(x.id) ? { ...x, picks: { ...x.picks, [id]: true } } : x)) }),
      });
      return id;
    },
    /** Out of the library at once. Its place, bookmarks, tags and shelves wait in case it is downloaded again. */
    removeDownload(id) {
      if (downloaded().includes(id)) set({ downloads: s.downloads.filter((x) => downloadId(x.catalogId) !== id), ...parted([id]) });
    },
    /** Ids of the downloaded books, the newest first. The books themselves: bookOf(id), with downloaded, catalogId, picture, genre. */
    get downloaded() { return downloaded(); },
    /** Days since a book joined, or null for one that was there from the start. */
    daysHere: (id) => (s.added[id] ? (Date.now() - s.added[id]) / 86400000 : null),
    /** For search: { folder: 'Science fiction › The War of the Worlds' | null, genre: 'Sci-Fi' | null, genreWords } */
    detailsOf(book) {
      const genre = genreOf(book);
      return { folder: placeOf(book)?.path.replaceAll('/', ' › ') ?? null, genre: genreKey(genre) ? genre : null, genreWords: genreKey(genre) ? genreTerms(genre) : '' };
    },
    /** The book goes with a folder that is being disconnected: for twenty seconds it can neither be played nor opened. */
    isLeaving,
    /** Where a folder is on the phone's storage, as the app writes it: 'Audiobooks › Adventure'. */
    pathOf(name) {
      const path = [];
      for (let at = name; at; at = above(at)) if (tree.has(at)) path.unshift(at);
      return path.join(' › ') || name;
    },
    /** A message of the app's, for the few seconds it stays on the library screen. */
    tell: (...notice) => tell({}, ...notice),
    goesWith, has, loadAnother,
    /** Writes down what is kept, as after any change. */
    keep: save,
    /** Every folder of the phone's storage that this library knows, for Android's chooser. */
    get storage() { return Object.keys(storage); },
    /** The same with everything inside, see treeOf. */
    tree, overlaps,
    booksIn: (folder) => booksIn([folder]),
    /** Gone from use at once, for good after twenty seconds. The last shelf stays. */
    deleteShelf(id) {
      const own = editable();
      const shelf = own.find((x) => x.id === id);
      if (!shelf || own.length < 2) return;
      if (s.removing) { tell({}, 'message_finish_shelf_removal'); return; }
      const back = activeShelf().id;
      const patch = { shelves: own, removing: { id, name: shown(shelf), back, until: Date.now() + UNDO_MS } };
      if (back === id) { const next = own.find((x) => x.id !== id).id; Object.assign(patch, { shelfId: next, ...startOf(next) }); }
      set({ ...patch, checked: false, notice: null });
      say('shelves_removing_name', patch.removing.name);
      waitForUndo();
    },
    undoDelete() {
      if (!s.removing) return;
      const { name, back } = s.removing;
      clearTimeout(removal);
      tell({ removing: null, ...(activeShelf().id !== back && { shelfId: back, ...startOf(back) }) }, 'message_kept_named', name);
    },
    get state() { return s; },
    set,
    /** A phone with a library of its own is as on its first day again; the grid or the list too. Only for such a phone. */
    startOver() {
      if (persist) return;
      clearTimeout(timer);
      for (const id of [removal, farewell, parting]) clearTimeout(id);
      set({
        ...NO_FILTERS, folders: false, heard: [], shelves: [STARTER], shelfId: null, loose: [], pieces: {}, results: {}, views: [], activeViews: {}, layout: 'grid', query: '', everywhere: false, recents: [],
        removing: null, leaving: null, detached: null, scan: null, scanning: null, checked: false, notice: null,
      });
    },
    /** For showcases (js/app/rehearsal.js, or a chapter with a library of its own). A check for new files is not carried over. */
    snapshot() { endLook({ quiet: true }); return { ...s, scan: null, scanning: null, checked: false, notice: null }; },
    restore(copy) { clearTimeout(timer); dropJob(); set(copy); waitForUndo(); waitForFarewell(); waitForReturn(); },
    hold() { endLook({ quiet: true }); held = true; },
    release() { held = false; save(); waitForFarewell(); waitForReturn(); },
    subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); },
    allShelves, activeShelf, view, booksOf,
    /** One book as this library knows it; undefined when unknown. */
    bookOf(id) { const b = engine.book(id); return b && here(b); },
    /* Tags, favorites and bookmarks: the visitor's own, or only what was made on a phone with a library of its own. */
    tagsOf,
    addTag(id, raw) {
      if (!s.heard) return organizer.addTag(id, raw);
      const name = cleanName(raw);
      const b = engine.book(id);
      if (!name || !b) return 'empty';
      if (tagsOf(b).some((tag) => sameName(tag, name))) return 'exists';
      const same = Object.values(s.tagged).flat().find((tag) => sameName(tag, name)); // its first spelling, as in the app
      set({ tagged: { ...s.tagged, [id]: [...tagsOf(b), same ?? name] } });
      return 'added';
    },
    removeTag(id, name) {
      if (!s.heard) organizer.removeTag(id, name);
      else if (s.tagged[id]?.includes(name)) set({ tagged: { ...s.tagged, [id]: s.tagged[id].filter((tag) => tag !== name) } });
    },
    toggleFavorite(id) {
      if (!s.heard) { engine.toggleFavorite(id); return; }
      const on = !api.bookOf(id)?.favorite;
      set({ hearts: [...s.hearts.filter((x) => x !== id), ...(on ? [id] : [])] });
      engine.setFavorite(id, on);
    },
    /** Of engine.state.allBookmarks, those that exist here: not the ones of a book whose folder is away. */
    marksOf(list) {
      const here = allShelves()[0].bookIds;
      const by = `${here}|${s.heard ? s.marks : ''}`;
      if (marked.from !== list || marked.by !== by) {
        const good = list.filter((m) => here.includes(m.bookId) && (!s.heard || s.marks.includes(m.id)));
        marked = { from: list, by, list: good.length === list.length ? list : good };
      }
      return marked.list;
    },
    /** A bookmark was made on this phone. */
    keepMark({ id }) { if (s.heard && !s.marks.includes(id)) set({ marks: [...s.marks, id] }); },
    /** A book was started on a phone of this library: from now on it is as the player has it. Opening its page is not listening. */
    played(id) {
      if (s.heard && !s.heard.includes(id)) set({ heard: [...s.heard, id] });
    },
    /** "Recently listened" starts from nothing. Places, what is finished and what was begun here stay. */
    forgetPlayed() {
      if (s.heard) set({ playedSince: Math.max(0, ...engine.state.books.map((b) => b.playedAt)) }); else engine.forgetPlayed();
    },
    /** Choosing a shelf starts it with its own saved filter, or without any, as in the app. */
    selectShelf(id) {
      if (id === s.removing?.id || !allShelves().some((x) => x.id === id)) return;
      if (activeShelf().id === id) return;
      clearTimeout(timer);
      set({ shelfId: id, ...startOf(id), checked: false, notice: null });
    },
    /** Filters, sort order and saved filters: draft, count, options, apply, toggle, clear, showInAllBooks; select, saveAs, saveChanges, revert, rename, copy, remove, dropMissing. */
    filters,
    /** Quietly; filters.clear() also says where the saved ones are. */
    clearFilters: () => set({ ...NO_FILTERS, sort: s.sort, activeViews: chosen(activeShelf().id, null) }),
    /** "Hide this row"; undoHide() while view().canUndo. Without ids: the books the row shows now. */
    hideJustAdded(ids = api.view().justAdded.map((b) => b.id)) { if (ids.length) set({ hidden: ids, fresh: s.fresh.filter((id) => !ids.includes(id)) }); },
    undoHide() { if (s.hidden) set({ fresh: [...s.hidden, ...s.fresh], hidden: null }); },
    /** Once took an opened book out of "Just added". In the app only listening and hiding do that now, so this does nothing. */
    seen() {},
    /** "Scan now": looks again (in the folders of the open shelf, or in some), finds the same files, says so. */
    check(names = api.foldersOf(activeShelf().id).map((f) => f.name)) {
      if (s.leaving) tell({}, 'history_disconnect_pending'); else if (names.length) look(names); else tell({}, 'scan_add_folder_first');
    },
    /** Kept once a result has been opened from it, newest first. */
    rememberSearch() {
      const query = s.query.trim();
      if (query.length < 2) return;
      const same = query.toLowerCase();
      set({ recents: [query, ...s.recents.filter((q) => q.toLowerCase() !== same)].slice(0, RECENT_SEARCHES) });
    },
  };
  /** The first shelf of a new installation, still untouched: an import takes its place. */
  function starter() {
    const own = editable();
    return own.length === 1 && own[0].id === 'audiobooks' && !own[0].touched && !allFolders().length && !own[0].bookIds.length && !Object.keys(own[0].picks ?? {}).length
      && !s.downloads.length && !organizer.categories.some((c) => c.shelfId === own[0].id) ? own[0] : null;
  }
  if (s.downloads.length) shareDownloads([]);
  return api;
}

const saved = stored();
/* Shelves written down when the example had fewer titles would hide the others. The example's own stand there instead. */
if (Array.isArray(saved.shelves) && saved.titles !== BOOKS.length) for (const key of ['shelves', 'loose', 'pieces', 'shelfId']) delete saved[key];
const pairs = (value) => (value && typeof value === 'object' && !Array.isArray(value) ? Object.entries(value) : []);
const strings = (list) => (Array.isArray(list) ? list.filter((q) => typeof q === 'string' && q.trim() && q.length <= SEARCH_MAX).slice(0, RECENT_SEARCHES) : []);
/** Parts of a folder that was imported collection by collection, with the books they hold. */
const piecesStored = Object.fromEntries(pairs(saved.pieces).slice(0, 50).filter(([, ids]) => Array.isArray(ids)).map(([name, ids]) => [name, ids.filter((id) => known.has(id))]).filter(([, ids]) => ids.length));
/** Only folders there are: an unknown name would stand in "Folders" without a book in it. */
const foldersThere = new Set([...treeOf(LIBRARY_FOLDERS).keys(), ...OTHER_FOLDERS, ...Object.keys(piecesStored)]);
function folderNames(list) {
  const good = Array.isArray(list) ? [...new Set(list.filter((x) => foldersThere.has(x)))] : [];
  return good.length || list?.length === 0 ? good : null; // null: nothing of it can be read
}
const ownStored = (list) => {
  if (!Array.isArray(list)) return null;
  const good = list.filter((x) => x && typeof x.id === 'string' && /^[\w-]+$/.test(x.id) && Array.isArray(x.bookIds) && (typeof x.name === 'string' ? cleanName(x.name) : typeof x.name?.en === 'string'))
    .map((x) => ({ id: x.id, name: x.name, color: Number.isInteger(x.color) && x.color >= 0 && x.color < COLORS ? x.color : 1, kind: ['books', 'courses', 'shows'].includes(x.kind) ? x.kind : 'books', bookIds: x.bookIds.filter((id) => known.has(id)), folders: Number.isInteger(x.folders) ? x.folders : 1, ...(folderNames(x.from) && { from: folderNames(x.from), folders: folderNames(x.from).length }), ...(x.touched === true && { touched: true }),
      ...(pairs(x.picks).length && { picks: Object.fromEntries(pairs(x.picks).filter(([id, on]) => known.has(id) && typeof on === 'boolean')) }) }));
  return good.length ? good : null;
};
const viewsStored = (list) => (Array.isArray(list) ? list : []).filter((x) => x && typeof x.id === 'string' && typeof x.shelfId === 'string' && typeof x.name === 'string' && cleanName(x.name)).slice(0, 100)
  .map((x) => ({ id: x.id, name: cleanName(x.name), shelfId: x.shelfId, rules: goodRules(x.rules), collectionName: typeof x.collectionName === 'string' ? x.collectionName : null }));
const viewsKept = viewsStored(saved.views);
export const library = createLibrary({
  rules: goodRules(saved.rules),
  views: viewsKept,
  activeViews: Object.fromEntries(pairs(saved.activeViews).filter(([, id]) => viewsKept.some((x) => x.id === id))),
  shelves: ownStored(saved.shelves),
  storage: LIBRARY_FOLDERS,
  loose: folderNames(saved.loose) ?? [],
  pieces: piecesStored,
  persist: true,
  justAdded: Array.isArray(saved.fresh) ? saved.fresh.filter((id) => known.has(id)) : JUST_ADDED,
  added: Object.fromEntries(pairs(saved.added).filter(([id, at]) => known.has(id) && Number.isFinite(at))),
  downloads: (Array.isArray(saved.downloads) ? saved.downloads : []).map(cleanDownload).filter((x, i, all) => x && all.findIndex((y) => y?.catalogId === x.catalogId) === i),
  importTipSeen: saved.importTipSeen === true,
  shelfId: typeof saved.shelfId === 'string' ? saved.shelfId : null,
  layout: saved.layout === 'list' ? 'list' : 'grid',
  recents: strings(saved.recents),
});

registerRehearsable({ name: 'library', snapshot: library.snapshot, restore: library.restore, hold: library.hold, release: library.release });

/** The library of a phone that has just been set up: createPhone(mount, { library: emptyLibrary() }). opts: those of createLibrary, for example storage. */
export const emptyLibrary = (opts = {}) => createLibrary({ folders: false, heard: [], shelves: [STARTER], ...opts });

const booksFirst = new WeakSet();
/** A phone that opens with books in sight: "Just added" is hidden there, and a short screen rests a little lower. */
export const showBooksFirst = (phone) => booksFirst.add(phone);
export const isBooksFirst = (phone) => booksFirst.has(phone);

const ofPhone = new WeakMap();
const ofOptions = new WeakMap(); // a language change draws the screen again with the same options

export function libraryFor(phone, opts = {}) {
  if (opts.library) ofPhone.set(phone, opts.library);
  else if (opts.shelfId || opts.bookIds || opts.layout) {
    if (!ofOptions.has(opts)) ofOptions.set(opts, localLibrary(opts));
    ofPhone.set(phone, ofOptions.get(opts));
  }
  return ofPhone.get(phone) ?? phone.library ?? library;
}

function localLibrary({ shelfId, bookIds, layout }) {
  let shelves = null;
  if (bookIds) {
    const ids = bookIds.filter((id) => known.has(id) || engine.state.books.some((b) => b.id === id));
    const own = engine.state.shelves;
    const id = shelfId ?? own[0]?.id ?? 'audiobooks';
    const base = own.find((x) => x.id === id) ?? { id, name: AUDIOBOOKS, color: 1, kind: 'books' };
    shelves = own.length ? own.map((x) => (x.id === id ? { ...x, bookIds: ids } : x)) : [{ ...base, bookIds: ids }];
  }
  return createLibrary({ shelves, storage: LIBRARY_FOLDERS, shelfId: shelfId ?? null, layout: layout ?? library.state.layout, justAdded: JUST_ADDED });
}

/** A shelf's name is the owner's own text: it follows the site's language, not the app's. */
export function shelfName(phone, shelf) {
  if (shelf.nameKey) return phone.t(shelf.nameKey);
  return typeof shelf.name === 'string' ? shelf.name : shelf.name[prefs.get().siteLang] ?? shelf.name.en;
}

/* ---------- tags and categories (added for the book screen) ---------- */

/**
 * The visitor's own order: tags on books, and categories on shelves. Shared by every phone.
 *
 *   organizer.tagsOf(book)                       → string[]; the visitor's list, else the demo book's
 *   organizer.addTag(bookId, name)               → 'added' | 'exists' | 'empty'
 *   organizer.removeTag(bookId, name)
 *   organizer.categories                         → [{ id, name, shelfId, bookIds, color }]; color: 0–4 of CATEGORY_COLORS
 *   organizer.categoriesOn(shelfId)              → the same of one shelf, by name
 *   organizer.renameCategory(id, name)           → 'renamed' | 'exists' | 'empty'
 *   organizer.cycleColor(id)                     the next of the five colours
 *   organizer.deleteCategory(id)                 at once (the Categories screen)
 *   organizer.removeCategory(id, done)           after twenty seconds in which undoRemoveCategory() keeps it (the shelf editor); false while another one waits
 *   organizer.removing                           → null | { id, name, until }
 *   organizer.createCategory({ name, shelfId, bookId }) → 'created' | 'exists' | 'empty'
 *   organizer.toggleCategory(id, bookId)
 *   organizer.subscribe(fn) → off
 */

/** The app's five category colours (AppViewModel.COLLECTION_COLORS), with its words for them. */
export const CATEGORY_COLORS = [['#D97745', 'queue_color_orange'], ['#4F7CAC', 'settings_accent_blue'], ['#6A9A72', 'settings_accent_green'], ['#9A6AA0', 'settings_accent_plum'], ['#B28A35', 'settings_accent_gold']];

function createOrganizer(key) {
  const listeners = new Set();
  const names = (value) => (Array.isArray(value) ? [...new Set(value.filter((x) => typeof x === 'string' && x && cleanName(x) === x))] : []); // as they were written
  let held = false; // a rehearsal is running: nothing it does is written down
  let s = { tags: {}, categories: [], removing: null };
  let removal = 0;
  let whenGone = null;
  try {
    const raw = JSON.parse(localStorage.getItem(key)) ?? {};
    s = {
      tags: Object.fromEntries(pairs(raw.tags).filter(([id, list]) => known.has(id) && Array.isArray(list)).map(([id, list]) => [id, names(list)])),
      categories: (Array.isArray(raw.categories) ? raw.categories : [])
        .filter((c) => c && /^[\w-]+$/.test(c.id) && typeof c.shelfId === 'string' && typeof c.name === 'string' && cleanName(c.name))
        .map((c) => ({ id: c.id, name: cleanName(c.name), shelfId: c.shelfId, bookIds: names(c.bookIds).filter((id) => known.has(id)), color: Number.isInteger(c.color) && CATEGORY_COLORS[c.color] ? c.color : 0 })),
      removing: null,
    };
  } catch { /* nothing stored, or not ours */ }

  let written = s;
  function save() {
    if (held) return;
    written = s;
    try { localStorage.setItem(key, JSON.stringify({ tags: s.tags, categories: s.categories.filter((c) => c.id !== s.removing?.id) })); } catch { /* not remembered, still works */ }
  }
  function set(next) {
    s = next;
    save();
    for (const fn of [...listeners]) fn(s);
  }
  const book = (id) => engine.state.books.find((b) => b.id === id);
  const tagsOf = (b) => s.tags[b.id] ?? b.tags;
  const without = (id) => s.categories.filter((c) => c.id !== id);
  function waitForUndo() {
    clearTimeout(removal);
    if (!s.removing) return;
    removal = setTimeout(() => {
      if (!s.removing || held) return; // a rehearsal is running; release() starts this wait again
      const { id, name } = s.removing;
      set({ ...s, categories: without(id), removing: null });
      whenGone?.(name);
    }, Math.max(0, s.removing.until - Date.now()));
  }

  registerRehearsable({
    name: 'organizer',
    snapshot: () => s, // never changed in place
    restore: (old) => { if (old !== s) set(old); waitForUndo(); },
    hold: () => { held = true; },
    release: () => { held = false; if (s !== written) save(); waitForUndo(); },
  });

  return {
    tagsOf,
    get categories() { return s.categories; },
    subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); },
    addTag(bookId, raw) {
      const name = cleanName(raw);
      const b = book(bookId);
      if (!name || !b) return 'empty';
      if (tagsOf(b).some((tag) => sameName(tagLabel(tag), name))) return 'exists';
      // A tag another book has already keeps its first spelling, as in the app.
      const same = engine.state.books.flatMap(tagsOf).find((tag) => sameName(tagLabel(tag), name));
      set({ ...s, tags: { ...s.tags, [bookId]: [...tagsOf(b), same ?? name] } });
      return 'added';
    },
    removeTag(bookId, name) {
      const b = book(bookId);
      if (b?.tags && tagsOf(b).includes(name)) set({ ...s, tags: { ...s.tags, [bookId]: tagsOf(b).filter((tag) => tag !== name) } });
    },
    createCategory({ name: raw, shelfId, bookId, color = 0 }) {
      const name = cleanName(raw);
      if (!name || !shelfId) return 'empty';
      if (s.categories.some((c) => c.shelfId === shelfId && sameName(c.name, name))) return 'exists';
      set({ ...s, categories: [...s.categories, { id: `c${Date.now().toString(36)}${s.categories.length}`, name, shelfId, bookIds: bookId ? [bookId] : [], color }] });
      return 'created';
    },
    categoriesOn: (shelfId) => s.categories.filter((c) => c.shelfId === shelfId).sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' })),
    get removing() { return s.removing; },
    renameCategory(id, raw) {
      const name = cleanName(raw);
      const mine = s.categories.find((c) => c.id === id);
      if (!name || !mine) return 'empty';
      if (s.categories.some((c) => c.id !== id && c.shelfId === mine.shelfId && sameName(c.name, name))) return 'exists';
      set({ ...s, categories: s.categories.map((c) => (c.id === id ? { ...c, name } : c)) });
      return 'renamed';
    },
    cycleColor(id) { set({ ...s, categories: s.categories.map((c) => (c.id === id ? { ...c, color: (c.color + 1) % CATEGORY_COLORS.length } : c)) }); },
    deleteCategory(id) { set({ ...s, categories: without(id), removing: s.removing?.id === id ? null : s.removing }); },
    removeCategory(id, done) {
      const mine = s.categories.find((c) => c.id === id);
      if (s.removing || !mine) return false;
      whenGone = done;
      set({ ...s, removing: { id, name: mine.name, until: Date.now() + UNDO_MS } });
      waitForUndo();
      return true;
    },
    undoRemoveCategory() { clearTimeout(removal); if (s.removing) set({ ...s, removing: null }); },
    toggleCategory(id, bookId) {
      set({
        ...s,
        categories: s.categories.map((c) => (c.id !== id ? c
          : { ...c, bookIds: c.bookIds.includes(bookId) ? c.bookIds.filter((x) => x !== bookId) : [...c.bookIds, bookId] })),
      });
    },
  };
}
export const organizer = createOrganizer(keyOf('arlen-site:organizer:v1'));

{ // Filters from storage that ask for an author or a tag nobody has would show an empty shelf. A saved filter may: the visitor sees which one it is.
  const { authors, tags, views } = library.state;
  const inViews = (key) => views.flatMap((x) => x.rules[key]);
  const there = { authors: new Set([...engine.state.books.map(authorKey), ...inViews('authors')]), tags: new Set([...engine.state.books.flatMap(organizer.tagsOf), ...inViews('tags')]) };
  const good = { authors: authors.filter((x) => there.authors.has(x)), tags: tags.filter((x) => there.tags.has(x)) };
  if (good.authors.length < authors.length || good.tags.length < tags.length) library.set(good);
}

library.loadAnother(); // a folder removed just before the last visit ended
