/**
 * The queue of downloads and the choices that go with it (PublicQueue.kt, DownloadStatus.kt). Nothing is really downloaded: the recording
 * lies on this page already, and a clock takes the book through the steps of the app in a few seconds. A finished book goes to the library
 * with lib.addDownload(); from then on the library is what knows about it.
 *
 *   const dl = downloadsOf(lib)          one for each library, lib = libraryFor(phone). Only the visitor's is saved.
 *   dl.state                             { languages, wifiOnly, folder, accepted, paused, jobs, kept }
 *   dl.jobs, dl.current, dl.ready        unfinished ones in their order · the one to show · finished books, the newest first
 *   dl.phaseOf(job)                      'preparing' | 'downloading' | 'saving' | 'queued' | 'paused'
 *   dl.bytesOf(job)                      how much of it is there
 *   dl.order(recording, shelfIds)        dl.accept({ wifiOnly, folder }) comes first, once
 *   dl.pause(id, on) .pauseAll(on) .move(id, 'next' | 'up' | 'down') .cancel(id) .remove(bookId) .shelves(id, shelfIds)
 *   dl.set({ languages, wifiOnly, folder })
 *   dl.subscribe(fn) → off               fn('step') while bytes come in, fn('change') for everything else
 */
import { EDITION, keyOf } from '../edition.js';
import { registerRehearsable } from '../index.js';
import { downloadId } from '../library/downloads.js';
import { library } from '../library/store.js';

const KEY = keyOf('arlen-site:catalog:v1');
const PREPARE = 800;
const TRANSFER = 5200;
const SAVE = 900;
const STEP = 120;

/** The languages at first: the interface's own one, as in the app (PublicBrowser.kt, savedLanguages). */
const NEW = Object.freeze({ languages: Object.freeze([EDITION]), wifiOnly: true, folder: null, accepted: false, paused: false, jobs: Object.freeze([]), kept: Object.freeze({}) });

const word = (x, most = 300) => (typeof x === 'string' && x ? x.slice(0, most) : null);
const number = (x) => (Number.isFinite(x) && x > 0 ? x : 0);
const words = (list, most) => (Array.isArray(list) ? [...new Set(list.filter((x) => typeof x === 'string' && x.length < 80))].slice(0, most) : []);
/** A recording as it was ordered: all that a list needs, so no list has to load the catalogue. */
function goodJob(x) {
  if (!word(x?.id, 80) || !word(x.of, 80) || !word(x.title)) return null;
  return Object.freeze({
    id: x.id, of: x.of, title: x.title, author: word(x.author), reader: word(x.reader), version: word(x.version, 60), lang: word(x.lang, 12) ?? 'en', genre: word(x.genre, 200),
    cover: word(x.cover, 80), design: word(x.design, 8), seconds: number(x.seconds), bytes: number(x.bytes),
    shelfIds: words(x.shelfIds, 50), paused: x.paused === true, active: x.active === true, ms: Math.min(number(x.ms), PREPARE + TRANSFER + SAVE),
  });
}
function stored() {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY)) ?? {};
    const jobs = (Array.isArray(raw.jobs) ? raw.jobs : []).map(goodJob).filter((x, i, all) => x && all.findIndex((y) => y?.id === x.id) === i).slice(0, 20);
    const kept = Object.fromEntries(Object.entries(raw.kept && typeof raw.kept === 'object' ? raw.kept : {}).slice(0, 50).map(([id, x]) => [id, { bytes: number(x?.bytes), version: word(x?.version, 60) }]));
    return { languages: Array.isArray(raw.languages) ? words(raw.languages, 60) : NEW.languages, wifiOnly: raw.wifiOnly !== false, folder: word(raw.folder, 200), accepted: raw.accepted === true, paused: raw.paused === true, jobs, kept };
  } catch { return { ...NEW }; }
}

const everyone = new Set();
/** fn(lib) whenever a queue of any phone changes its shape: a book added, ready, cancelled, removed, paused. → off */
export function onDownloads(fn) { everyone.add(fn); return () => everyone.delete(fn); }

function createDownloads(lib, persist) {
  const listeners = new Set();
  let s = persist ? stored() : { ...NEW };
  let held = false;
  let timer = 0;
  let last = 0;
  let known = lib.state.downloads;
  let begun = lib.state.folders;

  function save() {
    if (!persist || held) return;
    try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* not remembered, still works */ }
  }
  function tell(what) {
    for (const fn of [...listeners]) fn(what);
    if (what === 'change') for (const fn of [...everyone]) fn(lib);
  }
  function set(patch) {
    s = { ...s, ...patch };
    run();
    save();
    tell('change');
  }

  const waits = (job) => job.paused || s.paused;
  const active = () => s.jobs.find((x) => x.active && !waits(x)) ?? s.jobs.find((x) => !waits(x)) ?? null;
  const change = (id, patch) => s.jobs.map((x) => (x.id === id ? Object.freeze({ ...x, ...patch }) : x));

  /** One book at a time, as in the app: the clock runs only while one of them can go on. */
  function run() {
    const next = active();
    if (next && !next.active) s = { ...s, jobs: s.jobs.map((x) => (x.active !== (x === next) ? Object.freeze({ ...x, active: x === next }) : x)) };
    if (next && !timer) { last = performance.now(); timer = setTimeout(step, STEP); }
    if (!next) { clearTimeout(timer); timer = 0; }
  }
  function step() {
    timer = 0;
    const job = active();
    if (!job) return;
    const ms = job.ms + Math.min(performance.now() - last, 1000); // a page asleep in the background goes on from where it was
    if (ms >= PREPARE + TRANSFER + SAVE) { finish(job); return; }
    const before = api.phaseOf(job);
    s = { ...s, jobs: change(job.id, { ms }) };
    const after = api.phaseOf(api.job(job.id));
    run();
    tell(before === after ? 'step' : 'change');
  }
  function finish(job) {
    s = { ...s, jobs: s.jobs.filter((x) => x.id !== job.id), kept: { ...s.kept, [job.id]: { bytes: job.bytes, version: job.version } } };
    run();
    save();
    lib.addDownload({
      catalogId: job.id, of: job.of, title: job.title, author: job.author, reader: job.reader === '*' ? null : job.reader, lang: job.lang, genre: job.genre,
      picture: job.cover && `assets/catalog-covers/${job.cover}`, design: job.design,
    }, { shelfIds: job.shelfIds });
    // The library has told its subscribers, and with them this store's.
  }

  const api = {
    get state() { return s; },
    get jobs() { return s.jobs; },
    /** The running one, else the first that can go on by itself, else the first. */
    get current() { return active() ?? s.jobs[0] ?? null; },
    /** [{ id: the recording's, book, bytes, version }], the newest first */
    get ready() {
      return lib.state.downloads.map((x) => ({ id: x.catalogId, book: lib.bookOf(downloadId(x.catalogId)), ...(s.kept[x.catalogId] ?? { bytes: 0, version: null }) })).filter((x) => x.book);
    },
    get any() { return s.jobs.length > 0 || lib.state.downloads.length > 0; },
    job: (id) => s.jobs.find((x) => x.id === id) ?? null,
    readyOf: (id) => (lib.state.downloads.some((x) => x.catalogId === id) ? api.ready.find((x) => x.id === id) ?? null : null),
    phaseOf(job) {
      if (waits(job)) return 'paused';
      if (!job.active) return 'queued';
      return job.ms < PREPARE ? 'preparing' : job.ms < PREPARE + TRANSFER ? 'downloading' : 'saving';
    },
    bytesOf: (job) => Math.round(job.bytes * Math.min(1, Math.max(0, (job.ms - PREPARE) / TRANSFER))),
    /** The one confirmation: network, folder and terms for every later download. */
    accept({ wifiOnly, folder }) { set({ wifiOnly, folder, accepted: true }); },
    order(recording, shelfIds = []) {
      const job = goodJob({ ...recording, shelfIds, paused: false, active: false, ms: 0 });
      if (!job || api.job(job.id) || api.readyOf(job.id)) return false;
      set({ jobs: [...s.jobs, job] });
      return true;
    },
    pause(id, on) { set({ jobs: change(id, { paused: on, active: false }) }); },
    pauseAll(on) { set({ paused: on }); },
    /** Among those that wait; the running one keeps its place. */
    move(id, how) {
      const waiting = s.jobs.filter((x) => !x.active);
      const from = waiting.findIndex((x) => x.id === id);
      const to = how === 'next' ? 0 : how === 'up' ? from - 1 : from + 1;
      if (from < 0 || to < 0 || to >= waiting.length) return;
      waiting.splice(to, 0, ...waiting.splice(from, 1));
      set({ jobs: s.jobs.map((x) => (x.active ? x : waiting.shift())) });
    },
    cancel(id) { set({ jobs: s.jobs.filter((x) => x.id !== id) }); },
    remove(bookId) { lib.removeDownload(bookId); },
    shelves(id, shelfIds) { set({ jobs: change(id, { shelfIds: [...shelfIds] }) }); },
    set,
    subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); },
    snapshot: () => s,
    restore(copy) { s = copy; clearTimeout(timer); timer = 0; run(); tell('change'); },
    hold() { save(); held = true; },
    release() { held = false; save(); },
  };

  lib.subscribe((now) => {
    const again = begun && !now.folders && !persist; // startOver(): a first day again
    begun = now.folders;
    if (again) s = { ...NEW };
    if (!again && known === now.downloads) return;
    known = now.downloads;
    run();
    tell('change');
  });
  if (persist) addEventListener('pagehide', save); // the bytes that are there already
  run();
  return api;
}

const stores = new WeakMap(); // library → its queue
export function downloadsOf(lib) {
  if (!stores.has(lib)) {
    const own = createDownloads(lib, lib === library);
    stores.set(lib, own);
    if (lib === library) registerRehearsable({ name: 'catalog', snapshot: own.snapshot, restore: own.restore, hold: own.hold, release: own.release });
  }
  return stores.get(lib);
}
