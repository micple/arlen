/**
 * The one player behind every replica and the site's dock. All times are SECONDS.
 * Reference: docs/kit-api.md, and docs/spec2/api-engine.md for what came with Arlen Preview 14.
 * Two clocks drive it. A book with a recording that the visitor started is timed by the recording (sound.js); everything
 * else, demonstrations included, by the silent clock below.
 */
import { prefs } from '../site/prefs.js';
import { BOOKS, featuredFor, SHELVES } from './books.js';
import { EDITION, keyOf } from './edition.js';
import { registerRehearsable } from './rehearsal.js';

const KEY = keyOf('arlen-site:engine:v1');
const FADE_SECONDS = 30;
const MESSAGE_MS = 7000;
const ERROR_MS = 12000;
const UNDO_MS = 20000;
const LONG_JUMP = 300; // SeekUndo.kt: more than five minutes
const RETURN_SECONDS = 30; // of playing
const MORE_SECONDS = 15 * 60;
const CHAPTER_OVER = 0.25; // a chapter with less than this left counts as over
const BREAKS = [[3600, 15], [120, 5]]; // away for this long → this much is heard again
const SAMPLE = { from: 120, length: 30, short: 150 }; // PublicCatalog.kt: sampleWindow
const SAVE_EVERY_MS = 5000; // the app saves the position every five seconds while playing
export const SPEED = Object.freeze({ min: 0.5, max: 3, step: 0.05, presets: Object.freeze([0.8, 1, 1.25, 1.5, 1.75, 2]) });
export const SKIP_CHOICES = Object.freeze([10, 15, 30, 60]);
export const GAP_CHOICES = Object.freeze([0, 1, 2, 3, 5]);
export const SLEEP_CHOICES = Object.freeze([5, 10, 15, 30, 45, 60]);
export const BOOKMARK_NAME_MAX = 80;
export const BOOK_LABEL_MAX = 200; // the app's MAX_BOOK_LABEL

const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));
const num = (value, fallback) => (Number.isFinite(value) ? value : fallback);
/** The app's PlaybackSpeedPolicy.normalize. */
export const normalizeSpeed = (x) => clamp(Math.round(clamp(num(x, 1), SPEED.min, SPEED.max) * 20) / 20, SPEED.min, SPEED.max);

/** The app's listeningPercent: the nearest whole number, but 0 and 100 only at the very ends. */
export function listeningPercent(position, duration) {
  if (position <= 0 || duration <= 0) return 0;
  return position >= duration ? 100 : clamp(Math.round((position * 100) / duration), 1, 99);
}
const minuteOfDay = (n) => Number.isInteger(n) && n >= 0 && n < 1440;
/** Hours are minutes after midnight. The app's SleepSchedule.valid. */
const validSchedule = ({ start, end, minutes }) => minuteOfDay(start) && minuteOfDay(end) && start !== end
  && Number.isInteger(minutes) && minutes >= 1 && minutes <= 999;

const subscribers = new Set();
const handlers = new Map();

let data = {}; // which books are loaded: the demo's, or a fixture's. A new object for each
let added = []; // books that joined while the page runs: finished downloads
let originals = BOOKS; // as they came with their files
let books = BOOKS; // the same, with the listener's own titles and authors
let shelves = SHELVES;
let byId = new Map(books.map((b) => [b.id, b]));
let persistent = true;
let held = false; // a rehearsal is on: nothing goes to storage
let timeScale = 1;
let nextId = 1;
let messageTimer = 0;
let undoing = null; // { id, run }: what the button in the message with this id does
let m; // the mutable model
let snapshot;

/* ---------- model ---------- */

function freshEntry(book) {
  return {
    position: book.start?.position ?? 0,
    speed: book.start?.speed ?? null, // null: none of its own yet, so the default (speedOf)
    completed: Boolean(book.start?.completed),
    chapterGap: null,
    favorite: Boolean(book.favorite),
    playedAt: 0,
  };
}

const speedOf = (entry) => entry.speed ?? m.defaultSpeed;
/** The app saves a book's speed with its first saved position; from then on the default does not touch it. */
const ownSpeed = (entry) => { entry.speed ??= m.defaultSpeed; };

/** What an earlier visit left about books that are not here yet. It waits, and is saved again, until addBook brings the book. */
const NOTHING_PARKED = Object.freeze({ bookId: null, entries: {}, bookmarks: [], names: {}, sleepPoints: {} });

function freshModel() {
  const entries = {};
  // Books that already have a position were "listened to" in library order, the featured one last.
  let order = 1;
  for (const b of [...books].reverse()) {
    entries[b.id] = freshEntry(b);
    if (b.start) entries[b.id].playedAt = order++;
  }
  const first = featuredFor(prefs.get().siteLang);
  const bookId = byId.has(first.id) ? first.id : books[0].id;
  if (bookId === first.id) Object.assign(entries[bookId], first.start);
  entries[bookId].playedAt = order;
  return {
    bookId, entries, playing: false, bookmarks: bookId === first.id ? [...(first.bookmarks ?? [])] : [], gapLeft: 0,
    skipBack: 30, skipForward: 30, progressScope: 'chapter', defaultSpeed: 1, defaultGap: 0,
    shake: false, fade: true, sleep: null, message: null, names: {},
    schedule: Object.freeze({ enabled: false, start: 22 * 60, end: 6 * 60, minutes: 20 }),
    mutedUntil: 0, cancelledNight: null, car: false, sleepPoints: {},
    seekUndo: false, back: null, rewindAfterBreak: false, broke: null, // back: { position, left }; broke: { bookId, position, at }
    sample: null, interrupted: null, parked: NOTHING_PARKED,
  };
}

const label = (value) => (typeof value === 'string' && value.trim() ? value.trim().slice(0, BOOK_LABEL_MAX) : null);
/** Puts m.names on the books. A book nobody renamed stays the very same object. */
function nameBooks() {
  const old = byId;
  books = originals.map((book) => {
    const own = m.names[book.id];
    if (!own) return book;
    const was = old.get(book.id);
    return was && was.title === own.title && was.author === own.author ? was : Object.freeze({ ...book, ...own });
  });
  if (books.every((book, i) => book === originals[i])) books = originals;
  byId = new Map(books.map((b) => [b.id, b]));
}

const pairs = (value) => (value && typeof value === 'object' ? Object.entries(value) : []);
/** Puts what was saved about a book into its fresh entry. */
function readEntry(book, own, entry) {
  own.position = clamp(num(entry.position, own.position), 0, book.duration);
  // An untouched book has no speed of its own. Visits before that was so stored 1 for it.
  const untouched = !entry.position && !entry.playedAt && !entry.completed && (entry.speed ?? 1) === 1;
  own.speed = untouched || entry.speed === null ? null : Number.isFinite(entry.speed) ? normalizeSpeed(entry.speed) : own.speed;
  own.completed = entry.completed === true;
  own.chapterGap = GAP_CHOICES.includes(entry.chapterGap) ? entry.chapterGap : null;
  if (typeof entry.favorite === 'boolean') own.favorite = entry.favorite;
  own.playedAt = Number.isSafeInteger(entry.playedAt) && entry.playedAt >= 0 ? entry.playedAt : own.playedAt;
}
/** The name of an example bookmark that an earlier visit has saved without one: then they had none. A visitor can rename or delete one, never leave it nameless. */
const exampleName = ({ id, bookId }) => featuredFor().bookmarks.find((b) => b.id === id && b.bookId === bookId)?.label ?? null;
/** The saved bookmarks of the books that are here. */
function readMarks(saved) {
  const seen = new Set();
  const marks = [];
  for (const b of saved) {
    const book = byId.get(b?.bookId);
    if (!book || !Number.isFinite(b.position) || typeof b.id !== 'string' || seen.has(b.id)) continue;
    seen.add(b.id);
    marks.push(Object.freeze({
      id: b.id, bookId: b.bookId, position: clamp(b.position, 0, book.duration),
      label: typeof b.label === 'string' && b.label.trim() ? b.label.slice(0, BOOKMARK_NAME_MAX) : exampleName(b),
      createdAt: num(b.createdAt, 0),
    }));
  }
  return marks;
}

function restore() {
  const model = freshModel();
  let raw;
  try { raw = JSON.parse(localStorage.getItem(KEY)); } catch { return model; }
  if (!raw || typeof raw !== 'object') return model;
  model.bookmarks = []; // the two examples are for a first visit; a returning visitor keeps what they have
  const parked = { ...NOTHING_PARKED, entries: {}, names: {}, sleepPoints: {} };
  if (byId.has(raw.bookId)) model.bookId = raw.bookId;
  else if (typeof raw.bookId === 'string') parked.bookId = raw.bookId;
  for (const [id, entry] of pairs(raw.entries)) {
    if (!entry || typeof entry !== 'object') continue;
    if (byId.has(id)) readEntry(byId.get(id), model.entries[id], entry); else parked.entries[id] = entry;
  }
  if (Array.isArray(raw.bookmarks)) {
    const saved = raw.bookmarks.slice(0, 500);
    model.bookmarks = readMarks(saved);
    parked.bookmarks = saved.filter((b) => typeof b?.bookId === 'string' && !byId.has(b.bookId));
  }
  for (const [id, at] of pairs(raw.sleepPoints)) {
    if (!Number.isFinite(at)) continue;
    if (byId.has(id)) model.sleepPoints[id] = clamp(at, 0, byId.get(id).duration); else parked.sleepPoints[id] = at;
  }
  if (raw.schedule && validSchedule(raw.schedule)) {
    const { start, end, minutes } = raw.schedule;
    model.schedule = Object.freeze({ enabled: raw.schedule.enabled === true, start, end, minutes });
  }
  model.mutedUntil = num(raw.mutedUntil, 0);
  model.seekUndo = raw.seekUndo === true;
  model.rewindAfterBreak = raw.rewindAfterBreak === true;
  if (model.rewindAfterBreak && byId.has(raw.broke?.bookId) && Number.isFinite(raw.broke.position) && Number.isFinite(raw.broke.at)) {
    model.broke = { bookId: raw.broke.bookId, position: raw.broke.position, at: raw.broke.at };
  }
  if (SKIP_CHOICES.includes(raw.skipBack)) model.skipBack = raw.skipBack;
  if (SKIP_CHOICES.includes(raw.skipForward)) model.skipForward = raw.skipForward;
  if (Number.isFinite(raw.defaultSpeed)) model.defaultSpeed = normalizeSpeed(raw.defaultSpeed);
  if (GAP_CHOICES.includes(raw.defaultGap)) model.defaultGap = raw.defaultGap;
  if (raw.progressScope === 'book') model.progressScope = 'book';
  if (typeof raw.shake === 'boolean') model.shake = raw.shake;
  if (typeof raw.fade === 'boolean') model.fade = raw.fade;
  // raw.playing is not read: after a reload every book is paused at its place, as in the app.
  for (const [id, own] of pairs(raw.names)) {
    if (label(own?.title)) (byId.has(id) ? model : parked).names[id] = { title: label(own.title), author: label(own.author) };
  }
  model.parked = parked;
  return model;
}

let saveTimer = 0;
let lastSave = 0;
function saveNow() {
  clearTimeout(saveTimer);
  saveTimer = 0;
  lastSave = performance.now();
  if (!persistent || held) return;
  const { skipBack, skipForward, progressScope, shake, fade, defaultSpeed, defaultGap, playing, schedule, mutedUntil, seekUndo, rewindAfterBreak, broke, parked } = m;
  const all = (name) => ({ ...parked[name], ...m[name] });
  try {
    localStorage.setItem(KEY, JSON.stringify({
      bookId: parked.bookId ?? m.bookId, entries: all('entries'), bookmarks: [...m.bookmarks, ...parked.bookmarks], names: all('names'), sleepPoints: all('sleepPoints'),
      skipBack, skipForward, progressScope, shake, fade, defaultSpeed, defaultGap, playing, schedule, mutedUntil, seekUndo, rewindAfterBreak, broke,
    }));
  } catch { /* storage full or blocked: the visit still works, it just is not remembered */ }
}
const saveSoon = () => { if (persistent && !held && !saveTimer) saveTimer = setTimeout(saveNow, 250); };

/* ---------- the time of day: the visitor's own clock, unless a demonstration or a test brings one ---------- */

let dial = null; // { fn } or { at, since }: goes on from `at` with the engine's time, so also in fast motion
let dialInRun = false; // set by a demonstration
let minuteTimer = 0;

const now = () => (!dial ? Date.now() : dial.fn ? Number(dial.fn()) : dial.at + (performance.now() - dial.since) * timeScale);
/** Moments noted by one clock mean nothing to another. */
const FORGET_TIMES = { mutedUntil: 0, cancelledNight: null, broke: null };
const rebase = () => { if (dial && !dial.fn) dial = { at: now(), since: performance.now() }; };

/** When tonight's hours end, or null outside them. The start belongs to them, the end does not. SleepSchedule.windowEnd. */
function nightEnd() {
  const { enabled, start, end } = m.schedule;
  if (!enabled) return null;
  const date = new Date(now());
  const minute = date.getHours() * 60 + date.getMinutes();
  if (start < end ? minute < start || minute >= end : minute >= end && minute < start) return null;
  if (start > end && minute >= start) date.setDate(date.getDate() + 1);
  return date.setHours(Math.floor(end / 60), end % 60, 0, 0);
}
/** Paused, nothing else would notice that the hours have begun or ended. */
function watchMinutes() {
  clearTimeout(minuteTimer);
  minuteTimer = 0;
  if (!m.schedule.enabled || m.playing || document.hidden) return;
  minuteTimer = setTimeout(() => {
    const night = nightEnd();
    if ((night !== null) !== (snapshot.canMuteTonight || snapshot.mutedTonight) || (night !== null && now() < m.mutedUntil) !== snapshot.mutedTonight) publish();
    watchMinutes();
  }, 60000 - (Date.now() % 60000) + 50);
}

/** The bedtime schedule, after every change and with every tick. Bedtime.action. */
function bedtime(events) {
  if (held && !dial) return; // a demonstration has nothing to do with the visitor's evening
  const muted = now() < m.mutedUntil;
  const off = m.car || !m.schedule.enabled;
  if (m.sleep) {
    if (!m.sleep.automatic || (!off && !muted)) return;
    m.sleep = null;
    events.push(['sleep-cancel', { automatic: true }]);
    return;
  }
  if (off || muted || !m.playing || m.gapLeft > 0 || (resting && heard)) return;
  const night = nightEnd();
  if (night === null || night === m.cancelledNight) return;
  setTimer(m.schedule.minutes, true);
  events.push(['sleep-set', { mode: 'fixed', minutes: m.schedule.minutes, automatic: true }]);
}

/* ---------- the sound: the visitor's own press on Play starts it, and nothing else ---------- */

const PRESSES = new Set(['click', 'pointerdown', 'pointerup', 'touchend', 'keydown', 'keyup']);
const audioBase = findBase();
const broken = new Set(); // files that could not be played, until the visitor presses Play again
const pointers = new Set(); // held down on a slider: a drag moves the sound when it ends
let heard = false; // the visitor pressed Play: what plays now is to be heard
let heardBefore = false; // the same, put aside while a demonstration runs
let resting = 0; // a moment of silence after a demonstration
let passingOn = false; // a heard book has just ended: "Auto-play next" may go on aloud
let audio = null;
let sound = null; // sound.js, once it is here
let asked = false; // it is on its way
let synced = null; // { url, position }: the place the recording was last known to be at

/** Where the recordings of this library are, or null: then there is no sound. `?audio=` is for tests, on this site only. */
function findBase() {
  const meta = document.querySelector(`meta[name="arlen-audio-base${EDITION === 'pl' ? '-pl' : ''}"]`)?.content;
  if (!meta) return null;
  try {
    const page = new URL(location.href);
    const own = page.searchParams.get('audio');
    const test = own && new URL(own.endsWith('/') ? own : `${own}/`, document.baseURI);
    return (test && test.origin === page.origin ? test : new URL(meta, document.baseURI)).href;
  } catch { return null; }
}
const fileOf = (book, index) => {
  const file = audioBase ? book.recording?.files[index] : null;
  return file ? audioBase + file : null;
};
const fileNow = () => fileOf(byId.get(m.bookId), chapterIndexAt(byId.get(m.bookId).chapters, m.entries[m.bookId].position));
/** The file that is the clock now, or null: the silent clock. */
function recording() {
  if (!heard || !m.playing || held || timeScale !== 1) return null;
  const url = fileNow();
  return url && !broken.has(url) ? url : null;
}

const pressed = () => !held && Boolean(globalThis.event?.isTrusted) && PRESSES.has(globalThis.event.type);
/** Something starts to play: is it to be heard? */
function listen() {
  if (pressed()) { heard = true; broken.clear(); } else if (!m.playing) heard = passingOn;
}
/** Runs inside the visitor's press: that is when Safari lets an element sound, also later and with other files. */
function element() {
  const el = new Audio();
  el.preload = 'none';
  el.load();
  return el;
}
let module = null; // sound.js on its way, or here
const soundModule = () => (module ??= import('./sound.js').catch((error) => { module = null; throw error; }));
function prepare() {
  audio ??= element();
  if (sound || asked) return;
  asked = true;
  soundModule().then(({ createSound }) => {
    sound = createSound(audio, {
      change: () => publish(),
      ended: fileEnded,
      failed: lose,
      paused: () => engine.pause(),
      played: () => { if (!held && timeScale === 1 && (!m.playing || m.gapLeft > 0)) { passingOn = true; engine.play(); passingOn = false; } }, // a media key
    });
    publish();
  }, () => { asked = false; lose(recording()); });
}
function lose(url) {
  synced = null;
  if (url) broken.add(url);
  last = performance.now();
  clock();
  publish();
}

/** The engine's place follows the recording, unless the visitor has just asked for another one. */
function follow() {
  const at = sound?.place() ?? null;
  const entry = m.entries[m.bookId];
  if (at === null || !synced || synced.position !== entry.position || synced.url !== recording()) return;
  const book = byId.get(m.bookId);
  const chapter = book.chapters[chapterIndexAt(book.chapters, entry.position)];
  synced.position = entry.position = clamp(chapter.start + at, chapter.start, Math.max(chapter.start, chapter.end - 0.01));
}
/** The recording follows the engine: called with every change. */
function lead() {
  const url = recording();
  if (url && !sound) prepare();
  if (!sound) return;
  if (!url || resting) { sound.rest(); return; }
  const entry = m.entries[m.bookId];
  if (synced?.url !== url || synced.position !== entry.position) {
    if (pointers.size && synced) return;
    const { chapters } = byId.get(m.bookId);
    synced = { url, position: entry.position };
    sound.go(url, entry.position - chapters[chapterIndexAt(chapters, entry.position)].start);
  }
  if (m.gapLeft > 0) sound.rest(); else sound.play({ rate: speedOf(entry), volume: fadeLevel() });
}

/* A sample has an element of its own: the book's recording stays where it was. */
let sampleAudio = null;
let sampleSound = null;
let sampleOf = null; // the m.sample.id the element was given last
function prepareSample() {
  sampleAudio ??= element();
  if (sampleSound) return;
  soundModule().then(({ createSound }) => {
    sampleSound ??= createSound(sampleAudio, {
      change: () => publish(),
      ended: () => stopSample('done'),
      failed: () => stopSample('failed'),
      paused: () => stopSample('stopped'),
      played: () => {},
    });
    publish();
  }, () => stopSample('failed'));
}
function leadSample() {
  if (!sampleSound) return;
  const s = m.sample;
  if (!s?.heard) { if (sampleOf !== null) { sampleOf = null; sampleSound.drop(); } return; }
  if (sampleOf !== s.id) { sampleOf = s.id; sampleSound.go(s.url, s.from); }
  sampleSound.play({ rate: 1, volume: 1 });
}
/** Thirty seconds from the second minute; from the middle of a recording under two and a half minutes. Null: nothing to play. */
function sampleWindow(book) {
  const total = book?.duration;
  if (!(total > 0) || !book.recording?.files?.length) return null;
  const at = total >= SAMPLE.short ? SAMPLE.from : Math.max(0, (total - SAMPLE.length) / 2);
  const index = chapterIndexAt(book.chapters, at);
  const { start, end } = book.chapters[index];
  return { url: fileOf(book, index), from: at - start, length: Math.min(SAMPLE.length, end - at) };
}
function passSample(seconds, events) {
  const s = m.sample;
  if (!s) return;
  if (s.heard) {
    const at = sampleOf === s.id ? sampleSound.place() : null;
    if (at !== null) s.position = clamp(at - s.from, 0, s.length);
  } else s.position = Math.min(s.length, s.position + seconds);
  if (s.position >= s.length) endSample(events, 'done');
}
function endSample(events, reason) {
  if (!m.sample) return;
  const { bookId } = m.sample;
  m.sample = null;
  events.push(['sample-end', { bookId, reason }]);
}
const stopSample = (reason) => { if (m.sample) change((events) => endSample(events, reason)); };

function soundState() {
  if (!audioBase) return 'off';
  if (!byId.get(m.bookId).recording) return 'none';
  if (!heard || !m.playing || held || resting || timeScale !== 1) return 'off';
  if (!recording()) return 'failed';
  return sound?.on || m.gapLeft > 0 ? 'on' : 'loading';
}

function fileEnded() {
  if (!recording() || synced?.position !== m.entries[m.bookId].position) return;
  const events = [];
  endChapter(events);
  bedtime(events);
  finish(events);
  clock();
}

const press = ({ isTrusted, isPrimary, pointerId, target }) => {
  if (!isTrusted) return;
  if (isPrimary) pointers.clear();
  if (target.closest?.('[role="slider"]')) pointers.add(pointerId);
};
const lift = ({ isTrusted, pointerId }) => {
  if (isTrusted && pointers.delete(pointerId) && !pointers.size && recording() && synced?.position !== m.entries[m.bookId].position) publish();
};
if (audioBase) {
  addEventListener('pointerdown', press, { capture: true, passive: true });
  for (const type of ['pointerup', 'pointercancel']) addEventListener(type, lift, { capture: true, passive: true });
}

/* One drag is one jump, however many places it passes: what a jump sets off waits for the finger to lift. */
let grip = null; // { id, bookId, from }
addEventListener('pointerdown', ({ pointerId, isPrimary, target }) => {
  if (isPrimary || !grip) grip = target.closest?.('[role="slider"]') ? { id: pointerId, bookId: null, from: null } : null;
}, { capture: true, passive: true });
for (const type of ['pointerup', 'pointercancel']) {
  addEventListener(type, ({ pointerId }) => {
    const mine = grip;
    if (mine?.id !== pointerId) return;
    setTimeout(() => { // the slider's own listener comes first, with the last place
      if (grip === mine) grip = null;
      if (mine.from !== null && mine.bookId === m.bookId && (m.seekUndo || m.sleep?.mode === 'chapter')) change((events) => arrive(mine.from, events));
    });
  }, { capture: true, passive: true });
}

/* ---------- snapshot ---------- */

function chapterIndexAt(chapters, position) {
  let lo = 0;
  let hi = chapters.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (chapters[mid].start <= position + 1e-6) lo = mid; else hi = mid - 1;
  }
  return Math.max(0, lo);
}

const views = new Map(); // book id → last view, reused while nothing about the book changed
function bookView(book) {
  const e = m.entries[book.id];
  const speed = speedOf(e);
  const old = views.get(book.id);
  if (old && old.source === book && old.position === e.position && old.speed === speed
    && old.completed === e.completed && old.favorite === e.favorite && old.playedAt === e.playedAt) return old.view;
  const progress = e.completed ? 1 : book.duration > 0 ? clamp(e.position / book.duration, 0, 1) : 0; // finished is finished, wherever it was left
  const view = Object.freeze({
    ...book, position: e.position, speed, completed: e.completed, favorite: e.favorite, playedAt: e.playedAt,
    progress, percent: e.completed ? 100 : listeningPercent(e.position, book.duration),
    status: e.completed ? 'finished' : e.position > 0 ? 'started' : 'new',
  });
  views.set(book.id, { source: book, position: e.position, speed, completed: e.completed, favorite: e.favorite, playedAt: e.playedAt, view });
  return view;
}

let marksSource = null;
let marksBook = null;
let marksCache = [];
function bookmarksOfBook() {
  if (marksSource !== m.bookmarks || marksBook !== m.bookId) {
    marksSource = m.bookmarks;
    marksBook = m.bookId;
    marksCache = Object.freeze(m.bookmarks.filter((b) => b.bookId === m.bookId).sort((a, b) => a.position - b.position));
  }
  return marksCache;
}

/** The volume of the last half minute before a timed stop: 1, falling to 0. A chapter's end comes nearer in the book's time. */
function fadeLevel() {
  if (!m.sleep || !m.fade) return 1;
  if (m.sleep.mode === 'fixed') return clamp(m.sleep.remaining / FADE_SECONDS, 0, 1);
  const entry = m.entries[m.bookId];
  return clamp((m.sleep.target - entry.position) / (FADE_SECONDS * speedOf(entry)), 0, 1);
}

let pointCache = null;
function pointView(bookId, position) {
  if (pointCache?.bookId !== bookId || pointCache.position !== position) pointCache = Object.freeze({ bookId, position });
  return pointCache;
}

function derive() {
  const book = byId.get(m.bookId);
  const entry = m.entries[m.bookId];
  const { position } = entry;
  const speed = speedOf(entry);
  const chapterIndex = chapterIndexAt(book.chapters, position);
  const chapter = book.chapters[chapterIndex];
  const chapterDuration = Math.max(0, chapter.end - chapter.start);
  const chapterPosition = clamp(position - chapter.start, 0, chapterDuration);
  const bookLeft = Math.max(0, book.duration - position);
  const progress = book.duration > 0 ? clamp(position / book.duration, 0, 1) : 0;
  const s = m.sleep;
  const sleep = Object.freeze({
    active: Boolean(s),
    mode: s?.mode ?? null, // 'fixed' | 'chapter'
    minutes: s?.minutes ?? null, // the length it was set to: the choice to mark
    duration: s?.duration ?? null, // the same in seconds
    remaining: s?.mode === 'fixed' ? s.remaining : null,
    target: s?.mode === 'chapter' ? s.target : null, // the place in the book where it stops
    automatic: Boolean(s?.automatic), // the bedtime schedule started it
    canExtend: s?.mode === 'fixed',
    canShake: Boolean(s && s.mode === 'fixed' && m.shake && s.duration > s.remaining),
    shake: m.shake,
    fade: m.fade,
  });
  const night = nightEnd();
  const muted = night !== null && now() < m.mutedUntil;
  const waiting = m.playing && m.gapLeft > 0;
  return Object.freeze({
    bookId: m.bookId,
    book,
    title: book.title,
    author: book.author,
    playing: m.playing && !waiting, // what the Play button shows
    waiting, // the silence between two chapters: it goes on by itself, or at once with play()
    sound: soundState(), // 'off' | 'loading' | 'on' (heard) | 'none' (no recording) | 'failed'
    completed: entry.completed,
    favorite: entry.favorite,
    position,
    duration: book.duration,
    progress,
    percent: listeningPercent(position, book.duration),
    speed,
    bookLeft,
    bookLeftAtSpeed: bookLeft / speed,
    chapters: book.chapters,
    chapterIndex,
    chapterCount: book.chapters.length,
    chapter,
    chapterTitle: chapter.title,
    chapterPosition,
    chapterDuration,
    chapterLeft: chapterDuration - chapterPosition,
    chapterProgress: chapterDuration > 0 ? chapterPosition / chapterDuration : 0,
    chapterGap: entry.chapterGap, // null: the book follows defaultGap
    defaultGap: m.defaultGap,
    defaultSpeed: m.defaultSpeed,
    bookmarks: bookmarksOfBook(),
    allBookmarks: m.bookmarks,
    sleep,
    fadeLevel: fadeLevel(), // the bars and the real volume
    sleepPoint: m.bookId in m.sleepPoints ? pointView(m.bookId, m.sleepPoints[m.bookId]) : null,
    schedule: m.schedule,
    canMuteTonight: night !== null && !muted,
    mutedTonight: muted,
    carMode: m.car,
    seekReturn: m.back?.view ?? null,
    seekUndo: m.seekUndo,
    rewindAfterBreak: m.rewindAfterBreak,
    sample: m.sample && Object.freeze({
      bookId: m.sample.bookId, phase: m.sample.heard && !sampleSound?.on ? 'loading' : 'playing',
      position: m.sample.position, duration: m.sample.length, heard: m.sample.heard,
    }),
    interrupted: m.interrupted,
    skipBack: m.skipBack,
    skipForward: m.skipForward,
    progressScope: m.progressScope,
    timeScale,
    message: m.message,
    books: books.map(bookView),
    shelves,
  });
}

function publish({ save = false } = {}) {
  const prev = snapshot;
  lead();
  leadSample();
  snapshot = derive();
  if (save) saveSoon();
  for (const fn of [...subscribers]) {
    try { fn(snapshot, prev); } catch (error) { console.error('[engine] subscriber failed', error); }
  }
}

function emit(type, detail) {
  for (const fn of [...(handlers.get(type) ?? [])]) {
    try { fn(detail, snapshot); } catch (error) { console.error(`[engine] "${type}" handler failed`, error); }
  }
}

/* ---------- the clock: one timer for the whole site ---------- */

let timer = 0;
let frame = 0;
let last = 0;

const aloud = () => Boolean(recording() || m.sample?.heard);
const needsClock = () => Boolean(m.playing || m.sleep?.mode === 'fixed' || m.sample) && timeScale > 0 && (!document.hidden || aloud()); // a hidden page goes on being heard

function schedule() {
  if (timer || frame) return;
  // Real time moves a bar by a fraction of a pixel per tick. Compressed time needs every frame.
  if (timeScale > 4) frame = requestAnimationFrame(tick);
  else timer = setTimeout(tick, 200);
}

function clock() {
  watchMinutes();
  if (needsClock()) {
    if (!timer && !frame) { last = performance.now(); schedule(); }
  } else {
    clearTimeout(timer);
    cancelAnimationFrame(frame);
    timer = frame = 0;
  }
}

function tick() {
  timer = frame = 0;
  if (!needsClock()) return;
  const time = performance.now();
  // Browsers slow the timers of a hidden page down; with a recording that time was really heard.
  const dt = Math.min(aloud() ? 120 : 1, Math.max(0, (time - last) / 1000));
  last = time;
  const events = advance(dt * timeScale);
  passSample(dt * timeScale, events);
  bedtime(events);
  finish(events);
  if (m.playing && time - lastSave > SAVE_EVERY_MS) saveNow();
  if (needsClock()) schedule(); else watchMinutes();
}
/** After time has passed: what it brought about is shown first, then told. */
function finish(events) {
  if (events.length) saveSoon();
  publish();
  if (events.some(([type]) => type === 'book-end')) { passingOn = heard; setTimeout(() => { passingOn = false; }); }
  for (const [type, detail] of events) emit(type, detail);
}

/** The place is at the end of a chapter: what comes now. */
function endChapter(events) {
  const book = byId.get(m.bookId);
  const entry = m.entries[m.bookId];
  const index = chapterIndexAt(book.chapters, entry.position);
  const gap = entry.chapterGap ?? m.defaultGap; // the app's ChapterGapPolicy.effective
  entry.position = book.chapters[index].end;
  const stopped = m.sleep?.mode === 'chapter' && entry.position >= m.sleep.target - 1e-6;
  if (stopped) expire(events);
  if (index === book.chapters.length - 1) {
    m.playing = false;
    m.broke = null; // an end is no break
    entry.position = book.duration;
    entry.completed = true;
    events.push(['book-end', { bookId: book.id, stopped }]); // stopped: the timer's work, so nothing follows
  } else if (book.format === 'files' && gap && m.playing) {
    m.gapLeft = gap; // silence after each file
  }
}

/** The timer has done its work. The schedule keeps quiet until Play is pressed again. */
function expire(events) {
  const { mode } = m.sleep;
  m.sleep = null;
  m.cancelledNight = nightEnd();
  halt();
  events.push(['sleep-end', { mode }]);
}
/** Playing stops where it is; from here the break counts. Not from a silence between two files. */
function halt() {
  const { position } = m.entries[m.bookId];
  if (m.playing && m.rewindAfterBreak && !m.gapLeft && position < byId.get(m.bookId).duration) m.broke = { bookId: m.bookId, position, at: now() };
  m.playing = false;
  m.gapLeft = 0;
}

/** Lets `seconds` of the listener's time pass. */
function advance(seconds) {
  const events = [];
  if (m.back && m.playing && !m.gapLeft && (recording() ? sound?.on : !(resting && heard))) {
    m.back.left -= seconds;
    if (m.back.left <= 0) m.back = null;
  }
  let play = seconds;
  let sleepEnds = false;
  if (m.sleep?.mode === 'fixed') {
    if (seconds >= m.sleep.remaining) { play = m.sleep.remaining; sleepEnds = true; }
    m.sleep.remaining = Math.max(0, m.sleep.remaining - seconds);
  }
  const book = byId.get(m.bookId);
  const entry = m.entries[m.bookId];
  const speed = speedOf(entry);
  const byRecording = Boolean(recording());
  if (byRecording && !m.gapLeft) follow();
  while (m.playing && play > 1e-9 && !(resting && heard)) {
    if (m.gapLeft > 0) {
      const used = Math.min(m.gapLeft, play);
      m.gapLeft -= used;
      play -= used;
      continue;
    }
    if (byRecording) break;
    const { end } = book.chapters[chapterIndexAt(book.chapters, entry.position)];
    const target = entry.position + play * speed;
    if (target < end) { entry.position = target; break; }
    play -= (end - entry.position) / speed;
    endChapter(events);
  }
  if (sleepEnds) expire(events);
  return events;
}

/* ---------- commands ---------- */

/**
 * What was asked for in the same breath, that is in one handler: selectBook, gotoChapter and play together mean
 * "play this chapter", also in a finished book, and a move within a book just opened is no jump.
 */
const breath = { placed: false, opened: false };
function mark(name) {
  if (breath[name]) return;
  breath[name] = true;
  queueMicrotask(() => { breath[name] = false; });
}

/** `jump`: the listener went there on purpose, along the wave or by chapters. Long ones offer the way back. */
function moveTo(position, events, { jump = false } = {}) {
  const book = byId.get(m.bookId);
  const entry = m.entries[m.bookId];
  const from = entry.position;
  entry.position = clamp(num(position, from), 0, book.duration);
  ownSpeed(entry);
  // Moving about in a finished book leaves it finished, until it plays. A demonstration that moves a book wants it going on.
  if (held) entry.completed = entry.completed && entry.position >= book.duration;
  m.gapLeft = 0;
  m.broke = null;
  mark('placed');
  if (grip && jump) {
    if (grip.from === null || grip.bookId !== m.bookId) Object.assign(grip, { bookId: m.bookId, from });
  } else arrive(jump && !breath.opened ? from : null, events);
}
/** The end of a move that began at `from` (null: not a jump). */
function arrive(from, events) {
  const { position } = m.entries[m.bookId];
  if (from !== null && m.seekUndo && Math.abs(position - from) > LONG_JUMP) {
    m.back = { position: from, left: RETURN_SECONDS, view: Object.freeze({ position: from }) };
  }
  if (m.sleep?.mode === 'chapter' && position >= m.sleep.target - 1e-6) expire(events);
}

/** The timer remembers where in the book it was set: one place for each book, the newest wins. */
const keepPoint = () => { m.sleepPoints = { ...m.sleepPoints, [m.bookId]: m.entries[m.bookId].position }; };
function setTimer(minutes, automatic = false) {
  m.sleep = { mode: 'fixed', minutes, duration: minutes * 60, remaining: minutes * 60, automatic };
  keepPoint();
}
/** To the end of the chapter that plays now: it stays that place, wherever the listener goes. */
function setChapterTimer() {
  const { position } = m.entries[m.bookId];
  const chapter = byId.get(m.bookId).chapters.find((c) => c.end > position + CHAPTER_OVER);
  m.sleep = chapter ? { mode: 'chapter', target: chapter.end } : null;
  if (chapter) keepPoint();
  return Boolean(chapter);
}
const without = (object, id) => { const { [id]: _, ...others } = object; return others; };

function change(fn) {
  const said = m.message;
  const events = [];
  follow(); // so that a skip starts from what is heard now
  fn(events);
  if (m.playing) { m.interrupted = null; endSample(events, 'stopped'); }
  bedtime(events);
  clock();
  publish({ save: true });
  if (m.message && m.message !== said) emit('message', m.message);
  for (const [type, detail] of events) emit(type, detail);
}
/** A move the visitor asked for, as against playing on. */
function move(fn) {
  const before = snapshot.chapterIndex;
  change(fn);
  if (snapshot.chapterIndex !== before) emit('chapter', { index: snapshot.chapterIndex });
}

const say = (key, ...args) => post({ key, args });
/** `undo`: a function; the message then has `undo: true` and lives longer, and engine.undo() runs it. */
function post(said, undo = null) {
  clearTimeout(messageTimer);
  const message = Object.freeze({ id: nextId++, ...said, ...(undo && { undo: true }) });
  m.message = message;
  undoing = undo && { id: message.id, run: undo };
  messageTimer = setTimeout(() => { if (m.message === message) { m.message = null; publish(); } }, undo ? UNDO_MS : said.error ? ERROR_MS : MESSAGE_MS);
}

export const engine = {
  get state() { return snapshot; },

  /** fn(state, prev) after every change. Not called at once: read `engine.state` first. */
  subscribe(fn) { subscribers.add(fn); return () => subscribers.delete(fn); },

  /**
   * Moments: 'sleep-end' {mode}, 'book-end' {bookId, stopped}, 'bookmark' {bookmark}, 'shake' {}, 'sample-end' {bookId, reason}.
   * By command only, never by playing on: 'chapter' {index}, 'speed' {speed}, 'sleep-extend' {minutes}, 'message' {key, args}.
   * 'sleep-set' {mode, minutes, automatic?} and 'sleep-cancel' {automatic?} also come from the bedtime schedule: automatic.
   */
  on(type, fn) {
    if (!handlers.has(type)) handlers.set(type, new Set());
    handlers.get(type).add(fn);
    return () => handlers.get(type).delete(fn);
  },

  /** Puts a book in the player where it was left. Keeps playing (or paused) unless told. */
  selectBook(id, { play } = {}) {
    if (!byId.has(id)) return false;
    change(() => {
      open(id);
      if (play) start();
      else {
        if (play === false) halt();
        if (m.playing) begin();
      }
      m.entries[id].playedAt = newestPlay() + 1;
    });
    return true;
  },
  /** During the silence between two chapters: goes on at once. */
  play() { if (!m.playing || m.gapLeft > 0) change(() => { start(); m.entries[m.bookId].playedAt = newestPlay() + 1; }); },
  pause() { if (m.playing) change(halt); },
  toggle() { if (m.playing && !m.gapLeft) engine.pause(); else engine.play(); },
  /** Plays a book from a chapter (from 0) or a place, also a finished one, in one change. A chapter of the loaded book counts as a jump. */
  playFrom(id, { chapter = null, position = null } = {}) {
    const book = byId.get(id);
    const at = chapter === null ? position : book?.chapters[chapter]?.start;
    if (!book || !Number.isFinite(at)) return false;
    move((events) => {
      const loaded = id === m.bookId;
      open(id);
      moveTo(at, events, { jump: loaded && chapter !== null });
      start();
      m.entries[id].playedAt = newestPlay() + 1;
    });
    return true;
  },
  /** "Listen again", "Listen from the beginning": from 0:00, playing. */
  replay(id = m.bookId) { return engine.playFrom(id, { position: 0 }); },
  /** `jump: false`: not the listener's own long jump, so no way back is offered (a bookmark, a script). */
  seek(seconds, { jump = true } = {}) { move((events) => moveTo(seconds, events, { jump })); },
  /** Negative = back. Crosses chapter boundaries. */
  skip(seconds) { move((events) => moveTo(m.entries[m.bookId].position + num(seconds, 0), events)); },
  /** Back to where the last long jump began: state.seekReturn. */
  returnFromSeek() {
    if (!m.back) return false;
    move((events) => { const { position } = m.back; m.back = null; moveTo(position, events); });
    return true;
  },
  /** "Undo a long seek" and "Rewind after a break": off at first. */
  setSeekUndo(on) { change(() => { m.seekUndo = Boolean(on); if (!on) m.back = null; }); },
  setRewindAfterBreak(on) { change(() => { m.rewindAfterBreak = Boolean(on); if (!on) m.broke = null; }); },
  /** Always the previous/next chapter, never the start of the current one. */
  nextChapter() { engine.gotoChapter(snapshot.chapterIndex + 1); },
  prevChapter() { engine.gotoChapter(snapshot.chapterIndex - 1); },
  /** An offset of the whole chapter is the start of the next one, as after a drag to the wave's very end. */
  gotoChapter(index, offset = 0, { jump = true } = {}) {
    const chapter = byId.get(m.bookId).chapters[index];
    if (!chapter) return;
    const into = Math.max(0, num(offset, 0));
    move((events) => moveTo(into >= chapter.end - chapter.start ? chapter.end : chapter.start + into, events, { jump }));
  },
  setSpeed(x) {
    const speed = normalizeSpeed(x);
    if (speed === speedOf(m.entries[m.bookId])) return;
    change(() => { m.entries[m.bookId].speed = speed; });
    emit('speed', { speed });
  },
  /** Silence after each file of this book: 0, 1, 2, 3, 5 seconds, or null = same as settings. */
  setChapterGap(seconds) {
    change(() => { m.entries[m.bookId].chapterGap = GAP_CHOICES.includes(seconds) ? seconds : null; });
  },

  /** One book as in state.books: with its place, speed and the listener's own title and author. */
  book: (id) => snapshot.books.find((b) => b.id === id),
  /** The app's editor. A blank title changes nothing; a blank author is an unknown one. */
  setBookDetails(id, { title, author } = {}) {
    const original = originals.find((b) => b.id === id);
    if (!original || !label(title)) return false;
    change(() => {
      const { [id]: _, ...others } = m.names;
      const own = { title: label(title), author: label(author) };
      m.names = own.title === original.title && own.author === original.author ? others : { ...others, [id]: own };
      nameBooks();
    });
    return true;
  },

  /**
   * Books that left the library with their folder: as in the app, their place, speed, pause, bookmarks, heart and
   * corrected names go with them. That they were finished, and when they were heard, stays. Unknown ids are ignored.
   */
  forgetBooks(ids) {
    const gone = new Set(ids.filter((id) => byId.has(id)));
    if (!gone.size) return;
    change(() => {
      for (const id of gone) {
        const entry = m.entries[id];
        Object.assign(entry, { position: entry.completed ? byId.get(id).duration : 0, speed: null, chapterGap: null, favorite: false });
      }
      if (m.bookmarks.some((b) => gone.has(b.bookId))) m.bookmarks = m.bookmarks.filter((b) => !gone.has(b.bookId));
      if (Object.keys(m.names).some((id) => gone.has(id))) {
        m.names = Object.fromEntries(Object.entries(m.names).filter(([id]) => !gone.has(id)));
        nameBooks();
      }
      if (Object.keys(m.sleepPoints).some((id) => gone.has(id))) m.sleepPoints = Object.fromEntries(Object.entries(m.sleepPoints).filter(([id]) => !gone.has(id)));
      if (gone.has(m.bookId)) Object.assign(m, { playing: false, sleep: null, gapLeft: 0, back: null, broke: null });
    });
  },

  /** When books were last played is forgotten ("Clear listening history"): nothing is in "Recently listened" until it is played again. Everything else stays. */
  forgetPlayed() {
    playsForgotten = newestPlay(); // the count goes on: a phone with a library of its own remembers where it was
    change(() => {
      for (const entry of Object.values(m.entries)) entry.playedAt = 0;
      m.parked = { ...m.parked, entries: Object.fromEntries(Object.entries(m.parked.entries).map(([id, entry]) => [id, { ...entry, playedAt: 0 }])) };
    });
  },

  /**
   * A book that joins while the page runs, shaped like makeBook()'s: a finished download. What an earlier visit left about
   * it comes back: place, speed, bookmarks, and its seat in the player. A known id gets the new data. False for the demo's own.
   */
  addBook(book) {
    if (!book?.id || BUILT_IN.has(book.id) || !book.chapters?.length || !(book.duration > 0)) return false;
    const { id } = book;
    added = added.some((b) => b.id === id) ? added.map((b) => (b.id === id ? book : b)) : [...added, book];
    if (!persistent) return true; // a fixture shows its own books only
    change(() => {
      const known = byId.has(id);
      originals = [...BOOKS, ...added];
      nameBooks();
      if (known) { m.entries[id].position = Math.min(m.entries[id].position, book.duration); return; }
      const { parked } = m;
      m.entries[id] = freshEntry(book);
      if (parked.entries[id]) readEntry(book, m.entries[id], parked.entries[id]);
      const marks = readMarks(parked.bookmarks.filter((b) => b.bookId === id));
      if (marks.length) m.bookmarks = [...m.bookmarks, ...marks];
      if (parked.names[id]) { m.names = { ...m.names, [id]: parked.names[id] }; nameBooks(); }
      if (id in parked.sleepPoints) m.sleepPoints = { ...m.sleepPoints, [id]: clamp(parked.sleepPoints[id], 0, book.duration) };
      if (parked.bookId === id && !m.playing) open(id);
      m.parked = {
        bookId: parked.bookId === id ? null : parked.bookId, entries: without(parked.entries, id), names: without(parked.names, id),
        sleepPoints: without(parked.sleepPoints, id), bookmarks: parked.bookmarks.filter((b) => b.bookId !== id),
      };
    });
    return true;
  },
  /** It leaves the library. Its place, speed, bookmarks and name are kept for addBook. False for the demo's own and unknown ones. */
  removeBook(id) {
    if (BUILT_IN.has(id) || !added.some((b) => b.id === id)) return false;
    added = added.filter((b) => b.id !== id);
    if (!persistent) return true;
    change(() => {
      if (m.bookId === id) {
        halt();
        open(BOOKS.reduce((a, b) => (m.entries[b.id].playedAt > m.entries[a.id].playedAt ? b : a)).id);
      }
      const { parked } = m;
      const keep = (name) => (id in m[name] ? { ...parked[name], [id]: m[name][id] } : parked[name]);
      m.parked = { bookId: parked.bookId, entries: keep('entries'), names: keep('names'), sleepPoints: keep('sleepPoints'), bookmarks: [...parked.bookmarks, ...m.bookmarks.filter((b) => b.bookId === id)] };
      if (m.bookmarks.some((b) => b.bookId === id)) m.bookmarks = m.bookmarks.filter((b) => b.bookId !== id);
      m.entries = without(m.entries, id);
      m.names = without(m.names, id);
      m.sleepPoints = without(m.sleepPoints, id);
      views.delete(id);
      originals = [...BOOKS, ...added];
      nameBooks();
    });
    return true;
  },

  /**
   * One of the app's messages in state.message: `args` as for the kit's strings, a time as { time: seconds }.
   * `undo`: a function for the message's button. It stays 7 s, an error 12 s, one with undo 20 s.
   */
  say(key, args = [], { undo = null, error = false, owner } = {}) {
    change(() => post({ key, args, ...(error && { error: true }), ...(owner && { owner }) }, undo));
  },
  /** The message's Undo. Give its id, so that a late press cannot undo something else. */
  undo(id = m.message?.id) {
    if (!m.message || m.message.id !== id || undoing?.id !== id) return false;
    const { run } = undoing;
    undoing = null;
    change(() => { m.message = null; });
    run();
    return true;
  },
  /** Shows one of the app's error messages: state.message with `error: true`, meant for `owner` (a phone). See play.js. */
  refuse(key, owner) { change(() => post({ key, args: [], error: true, owner })); },

  setFavorite(id, on) {
    if (byId.has(id) && m.entries[id].favorite !== Boolean(on)) change(() => { m.entries[id].favorite = Boolean(on); });
  },
  toggleFavorite(id = m.bookId) { if (byId.has(id)) engine.setFavorite(id, !m.entries[id].favorite); },

  /** Saves this place. A second tap within the same second keeps the bookmark and its name, and only corrects the place. */
  addBookmark() {
    let bookmark;
    change(() => {
      const { position } = m.entries[m.bookId];
      const old = markInSecond(m.bookId, position);
      bookmark = Object.freeze(old ? { ...old, position } : { id: `b${Date.now().toString(36)}${nextId++}`, bookId: m.bookId, position, label: null, createdAt: Date.now() });
      m.bookmarks = old ? m.bookmarks.map((b) => (b === old ? bookmark : b)) : [...m.bookmarks, bookmark];
      say('message_bookmark_saved', { time: position });
    });
    emit('bookmark', { bookmark });
    return bookmark;
  },
  renameBookmark(id, name) {
    const label = String(name ?? '').trim().slice(0, BOOKMARK_NAME_MAX);
    if (!label || !m.bookmarks.some((b) => b.id === id)) return false;
    change(() => {
      m.bookmarks = m.bookmarks.map((b) => (b.id === id ? Object.freeze({ ...b, label }) : b));
      say('message_bookmark_renamed');
    });
    return true;
  },
  /** `quiet` leaves out the app's "Bookmark deleted." message: for tidying up after a demonstration. */
  removeBookmark(id, { quiet = false } = {}) {
    const bookmark = m.bookmarks.find((b) => b.id === id);
    if (!bookmark) return null;
    change(() => {
      m.bookmarks = m.bookmarks.filter((b) => b.id !== id);
      if (!quiet) post({ key: 'message_bookmark_deleted', args: [] }, () => engine.restoreBookmark(bookmark));
    });
    return bookmark;
  },
  /** Puts back what removeBookmark returned. A new bookmark in the same second wins: then false, and the app's message for it. */
  restoreBookmark(bookmark) {
    const free = byId.has(bookmark?.bookId) && !m.bookmarks.some((b) => b.id === bookmark.id) && !markInSecond(bookmark.bookId, bookmark.position);
    change(() => {
      if (free) m.bookmarks = [...m.bookmarks, bookmark];
      post(free ? { key: 'listen_restored', args: [] } : { key: 'listen_restore_conflict', args: [], error: true });
    });
    return free;
  },
  gotoBookmark(id) {
    const bookmark = m.bookmarks.find((b) => b.id === id);
    if (!bookmark) return;
    if (bookmark.bookId !== m.bookId) engine.selectBook(bookmark.bookId);
    engine.seek(bookmark.position, { jump: false });
  },

  startSleep({ minutes, endOfChapter } = {}) {
    if (endOfChapter) {
      change((events) => { if (setChapterTimer()) events.push(['sleep-set', { mode: 'chapter', minutes: null }]); });
      return;
    }
    const whole = Math.round(num(minutes, 0));
    if (whole < 1 || whole > 999) return;
    change((events) => { setTimer(whole); events.push(['sleep-set', { mode: 'fixed', minutes: whole }]); });
  },
  /** The schedule then keeps quiet until Play is pressed again. */
  cancelSleep() {
    if (!m.sleep) return;
    change((events) => { m.sleep = null; m.cancelledNight = nightEnd(); events.push(['sleep-cancel', {}]); });
  },
  /** "15 more minutes": later than the present end, as often as you like. Only a timer of minutes has them. */
  extendSleep() {
    if (m.sleep?.mode !== 'fixed') return false;
    change((events) => { m.sleep = { ...m.sleep, remaining: m.sleep.remaining + MORE_SECONDS }; keepPoint(); events.push(['sleep-extend', { minutes: MORE_SECONDS / 60 }]); });
    return true;
  },
  /** "Timer started here": state.sleepPoint. Playing or paused stays as it is. */
  gotoSleepPoint() {
    if (!(m.bookId in m.sleepPoints)) return false;
    move((events) => moveTo(m.sleepPoints[m.bookId], events));
    return true;
  },
  removeSleepPoint(id = m.bookId) { if (id in m.sleepPoints) change(() => { m.sleepPoints = without(m.sleepPoints, id); }); },

  /** The bedtime schedule: any of { enabled, start, end, minutes }, hours as minutes after midnight. False, and nothing changes, when it cannot be. */
  setSchedule(patch) {
    const { enabled, start, end, minutes } = { ...m.schedule, ...patch };
    if (!validSchedule({ start, end, minutes })) return false;
    change(() => { m.schedule = Object.freeze({ enabled: Boolean(enabled), start, end, minutes }); });
    return true;
  },
  /** "Turn off for today": only during the hours. */
  muteTonight() {
    const night = nightEnd();
    if (night === null) return false;
    change(() => { m.mutedUntil = night; });
    return true;
  },
  /** Car mode is on the screen: the schedule starts nothing, and what it started is cancelled. Say false on leaving. */
  setCarMode(on) { if (m.car !== Boolean(on)) change(() => { m.car = Boolean(on); }); },
  /**
   * Another clock for the schedule and for breaks: '23:15' (today), a Date or milliseconds, which then go on with the engine's
   * time; or a function that returns them. null: the visitor's own again. A rehearsal puts it back by itself.
   */
  setClock(time = null) {
    if (typeof time === 'string') time = new Date().setHours(...time.split(':').map(Number), 0, 0);
    change(() => {
      if (Boolean(dial) !== (time !== null) || (held && !dialInRun)) Object.assign(m, FORGET_TIMES);
      dial = time === null ? null : typeof time === 'function' ? { fn: time } : { at: Number(time), since: performance.now() };
      dialInRun = held;
    });
  },

  /**
   * "Listen to a sample": 30 s of a recording from 2:00, `which` = a book's id or a book with a recording. The playing book
   * pauses and is then state.interrupted; nothing of its place or history changes. Read state.sample; 'sample-end' tells
   * { bookId, reason: 'done' | 'stopped' | 'failed' }. False: there is nothing to play.
   */
  playSample(which) {
    const book = typeof which === 'string' ? byId.get(which) ?? BOOKS.find((b) => b.id === which) : which;
    const window = sampleWindow(book);
    if (!window) return false;
    const press = pressed() && Boolean(window.url);
    if (press) prepareSample();
    change((events) => {
      endSample(events, 'stopped');
      if (m.playing) { m.interrupted = m.bookId; halt(); }
      m.sample = { id: nextId++, bookId: book.id, position: 0, heard: press, ...window };
    });
    return true;
  },
  stopSample() { stopSample('stopped'); },
  /** "Resume your book". */
  resumeInterrupted() {
    const id = m.interrupted;
    if (id === null || id !== m.bookId) return false;
    engine.play();
    return true;
  },
  /** 'shake' (default off) or 'fade' (default on). */
  setSleepOption(name, on) { if (name === 'shake' || name === 'fade') change(() => { m[name] = Boolean(on); }); },
  /** Restarts the full chosen time. False when there is nothing to restart, or when it would come sooner than the present end. */
  shake() {
    if (!m.shake || m.sleep?.mode !== 'fixed' || m.sleep.remaining >= m.sleep.duration) return false;
    change((events) => {
      m.sleep = { ...m.sleep, remaining: m.sleep.duration };
      keepPoint();
      say('message_sleep_timer_restarted');
      events.push(['shake', {}]);
    });
    return true;
  },

  setSkip(direction, seconds) {
    if (!SKIP_CHOICES.includes(seconds)) return;
    if (direction === 'back') change(() => { m.skipBack = seconds; });
    if (direction === 'forward') change(() => { m.skipForward = seconds; });
  },
  /** The speed for books that have none of their own yet. Books already opened keep theirs. */
  setDefaultSpeed(x) { change(() => { m.defaultSpeed = normalizeSpeed(x); }); },
  /** The pause for every book without its own: 0, 1, 2, 3 or 5 seconds. */
  setDefaultGap(seconds) { if (GAP_CHOICES.includes(seconds)) change(() => { m.defaultGap = seconds; }); },
  setProgressScope(scope) { if (scope === 'chapter' || scope === 'book') change(() => { m.progressScope = scope; }); },

  /** 1 = real time. 60 = a minute per second, for showcases. 0 freezes time. Never saved. */
  setTimeScale(n) {
    rebase();
    timeScale = Math.max(0, num(n, 1));
    clearTimeout(timer);
    cancelAnimationFrame(frame);
    timer = frame = 0;
    clock();
    publish();
  },

  /** Back to a first visit, storage included. */
  reset() {
    clearTimeout(messageTimer);
    timeScale = 1;
    dial = null;
    if (persistent && !held) try { localStorage.removeItem(KEY); } catch { /* nothing stored */ }
    change(() => { m = freshModel(); nameBooks(); });
  },

  /**
   * Swaps in other data for tests and the playground; nothing is saved while it is loaded.
   * { books, shelves?, bookId?, playing?, timeScale?, bookmarks?: [{position,label?}], clock?, sleep?: {minutes, remaining} | {endOfChapter},
   * sleepPoint?, seekReturn?, ...model } or null to go back.
   */
  loadFixture(fixture) {
    if (persistent) saveNow();
    clearTimeout(messageTimer);
    data = {};
    dial = null;
    originals = books = fixture?.books ?? [...BOOKS, ...added];
    shelves = fixture ? fixture.shelves ?? [] : SHELVES;
    byId = new Map(books.map((b) => [b.id, b]));
    persistent = !fixture;
    views.clear();
    m = fixture ? freshModel() : restore();
    nameBooks();
    timeScale = fixture?.timeScale ?? 1;
    if (fixture) {
      for (const key of ['bookId', 'playing', 'skipBack', 'skipForward', 'progressScope', 'shake', 'fade', 'defaultSpeed', 'defaultGap', 'schedule', 'seekUndo', 'rewindAfterBreak']) {
        if (key in fixture) m[key] = fixture[key];
      }
      const { clock: time, sleep, sleepPoint, seekReturn } = fixture;
      if (time) dial = { at: new Date().setHours(...time.split(':').map(Number), 0, 0), since: performance.now() };
      if (sleep?.minutes) { setTimer(sleep.minutes, sleep.automatic); m.sleep.remaining = sleep.remaining ?? m.sleep.remaining; }
      if (sleep?.endOfChapter) setChapterTimer();
      if (sleep) m.sleepPoints = {};
      if (sleepPoint !== undefined) m.sleepPoints = { [m.bookId]: sleepPoint };
      if (seekReturn !== undefined) m.back = { position: seekReturn, left: RETURN_SECONDS, view: Object.freeze({ position: seekReturn }) };
      m.bookmarks = (fixture.bookmarks ?? []).map((b, i) => Object.freeze({ id: `f${i}`, bookId: m.bookId, label: null, createdAt: i, ...b }));
    }
    clearTimeout(timer);
    cancelAnimationFrame(frame);
    timer = frame = 0;
    clock();
    publish();
  },
};

const BUILT_IN = new Set(BOOKS.map((b) => b.id));
const markInSecond = (bookId, position) => m.bookmarks.find((b) => b.bookId === bookId && Math.floor(b.position) === Math.floor(position));
let playsForgotten = 0; // the count of plays when they were last forgotten
const newestPlay = () => Object.values(m.entries).reduce((max, e) => Math.max(max, e.playedAt), playsForgotten);

/** Another book in the player, where it was left. Playing or paused stays. */
function open(id) {
  if (id !== m.bookId) {
    if (m.sleep?.mode === 'chapter') m.sleep = null;
    Object.assign(m, { gapLeft: 0, back: null, broke: null, interrupted: null });
    breath.placed = false;
    mark('opened');
  }
  if (m.parked.bookId) m.parked = { ...m.parked, bookId: null };
  m.bookId = id;
  ownSpeed(m.entries[id]);
}
/** Play was pressed, or something starts to play by itself. */
function start() {
  listen();
  if (!m.playing) m.cancelledNight = null;
  m.gapLeft = 0;
  m.playing = true;
  begin();
}
/** Pressing play on a finished book starts it again, unless a place was chosen with the same press. After a break a little is heard again. */
function begin() {
  const book = byId.get(m.bookId);
  const entry = m.entries[m.bookId];
  ownSpeed(entry);
  if ((entry.completed && !breath.placed) || entry.position >= book.duration) entry.position = 0;
  else if (m.broke?.bookId === m.bookId && Math.abs(entry.position - m.broke.position) <= 1) {
    const away = (now() - m.broke.at) / 1000;
    const again = BREAKS.find(([least]) => away >= least)?.[1] ?? 0;
    const chapter = book.chapters[chapterIndexAt(book.chapters, entry.position)];
    entry.position = Math.min(entry.position, Math.max(entry.position - again, chapter.start));
  }
  entry.completed = false;
  m.broke = null;
}

/** Everything that can change, copied: entries and the timer are changed in place while playing. */
const copyOf = (model) => ({
  ...model, message: null, sample: null, sleep: model.sleep && { ...model.sleep }, back: model.back && { ...model.back },
  entries: Object.fromEntries(Object.entries(model.entries).map(([id, entry]) => [id, { ...entry }])),
});

registerRehearsable({
  name: 'engine',
  snapshot: () => ({ data, added, timeScale, dial: dial && (dial.fn ? dial : { at: now() }), model: copyOf(m) }),
  restore(copy) {
    if (copy.data !== data) return; // other data was loaded meanwhile (tests)
    clearTimeout(messageTimer);
    undoing = null;
    dial = copy.dial && { since: performance.now(), ...copy.dial };
    dialInRun = false;
    if (added !== copy.added) {
      added = copy.added;
      if (persistent) originals = [...BOOKS, ...added];
    }
    m = copyOf(copy.model);
    nameBooks();
    engine.setTimeScale(copy.timeScale); // also restarts the clock and publishes
  },
  hold() {
    engine.stopSample();
    follow();
    if (saveTimer) saveNow();
    heardBefore = heard && m.playing;
    heard = false;
    held = true;
    lead(); // silent from here on
  },
  release() {
    held = false;
    heard = heardBefore && m.playing;
    heardBefore = false;
    if (dialInRun) { // the visitor took over: their own clock again, and nothing decided by the other one
      dial = null;
      dialInRun = false;
      Object.assign(m, FORGET_TIMES);
    }
    engine.stopSample();
    saveNow();
    if (heard) rest();
    else if (m.playing && fileNow()) stopUnheard();
    publish();
  },
});

/** The visitor's own book goes on a moment later: the press that ended the demonstration may be about to pause it. */
function rest() {
  clearTimeout(resting);
  resting = setTimeout(() => { resting = 0; publish(); }, 300);
}
/**
 * The visitor took a demonstration over while its book was playing, and had not started the sound: silence is no playing
 * of a recording, so it is paused once that press has done its work. If the press was on Pause, it is paused already.
 */
function stopUnheard() {
  const types = ['pointerup', 'pointercancel', 'keyup'];
  const done = () => {
    for (const type of types) removeEventListener(type, done);
    setTimeout(() => { if (!held && !heard && fileNow()) engine.pause(); }, 50);
  };
  for (const type of types) addEventListener(type, done);
}

m = restore();
nameBooks();
snapshot = derive();
clock();
document.addEventListener('visibilitychange', () => { if (document.hidden) saveNow(); clock(); });
addEventListener('pagehide', () => { engine.stopSample(); follow(); saveNow(); if (heard) engine.pause(); });
addEventListener('pageshow', ({ persisted }) => { if (persisted && heard) engine.pause(); }); // back from the browser's memory: paused, as after a reload
