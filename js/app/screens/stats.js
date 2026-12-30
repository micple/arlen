/**
 * The "Stats" tab (K/ui/StatsScreen.kt), the listening record behind it and the dialog that clears it (K/ui/ClearHistoryDialog.kt).
 *
 * The record is an example: the hours it takes to have heard what the demo library says was heard, spread over the
 * last weeks, plus what the visitor really listens to here. Only the visitor's part is stored. Every number on the
 * screen comes from the record through the app's own formulas (K/stats/ListeningStats.kt). Notes: docs/spec2/api-stats.md.
 */
import './stats.strings.js';
import { inEdition, keyOf } from '../edition.js';
import { allPhones, announce, BOOKS, engine, icon, onTap, registerRehearsable, registerScreen, render, setAttr, setDisabled, setText, upper } from '../index.js';
import { hideKeyboard } from '../focus.js';
import { profile } from '../profile.js';
import { isRestoring } from '../rehearsal.js';
import { durationLabel, mountShell, progressBar } from '../library/parts.js';
import { libraryFor } from '../library/store.js';

const KEY = keyOf('arlen-site:listening:v1');
const DAY_MS = 86_400_000;
const STREAK_MINIMUM = 60; // seconds
const BUCKETS = 20; // per 1×

/* ---------- the app's formulas; seconds instead of milliseconds ---------- */

const epochDay = (now = Date.now()) => Math.floor((now - new Date(now).getTimezoneOffset() * 60_000) / DAY_MS);
/** 0 = Monday, in every language, as in the app. */
export const weekdayOf = (day) => (day + 3) % 7;
function startOfMonth(day, monthsBack = 0) {
  const date = new Date(day * DAY_MS);
  return Date.UTC(date.getUTCFullYear(), date.getUTCMonth() - monthsBack, 1) / DAY_MS;
}
const bucketOf = (speed) => Math.floor(speed * BUCKETS + 1e-6);

function totals(entries, key) {
  const sums = new Map();
  for (const entry of entries) sums.set(entry[key], (sums.get(entry[key]) ?? 0) + entry.seconds);
  return sums;
}
/** The speed listened at longest; of two equal ones the slower. */
function favoriteSpeed(entries) {
  const [best] = [...totals(entries, 'bucket')].sort((a, b) => b[1] - a[1] || a[0] - b[0]);
  return best ? best[0] / BUCKETS : null;
}
/** Today without a book does not end a streak until tomorrow. */
function currentStreak(days, today) {
  let day = days.has(today) ? today : today - 1;
  let count = 0;
  while (days.has(day)) { count++; day--; }
  return count;
}
function bestStreak(days) {
  let best = 0;
  let run = 0;
  let last = null;
  for (const day of [...days].sort((a, b) => a - b)) {
    run = day - 1 === last ? run + 1 : 1;
    best = Math.max(best, run);
    last = day;
  }
  return best;
}
/** Two centres among the hours at which listening began, weighted by its length. */
function patterns(hours) {
  const points = [...hours].filter(([, seconds]) => seconds > 0);
  if (!points.length) return [];
  const keys = points.map(([hour]) => hour);
  let centers = points.length === 1 ? keys : [Math.min(...keys), Math.max(...keys)];
  for (let i = 0; i < 8; i++) {
    const sums = centers.map(() => [0, 0]);
    for (const [hour, seconds] of points) {
      const nearest = centers.length > 1 && Math.abs(hour - centers[1]) < Math.abs(hour - centers[0]) ? 1 : 0;
      sums[nearest][0] += hour * seconds;
      sums[nearest][1] += seconds;
    }
    centers = centers.map((center, at) => (sums[at][1] ? sums[at][0] / sums[at][1] : center));
  }
  const name = (hour) => {
    if (hour >= 5.5 && hour <= 10.49) return 'stats_pattern_morning_commute';
    if (hour >= 10.5 && hour <= 14.49) return 'stats_pattern_midday';
    if (hour >= 14.5 && hour <= 19.49) return 'stats_pattern_evening_commute';
    if (hour >= 19.5 && hour <= 23.49) return 'stats_pattern_late_evening';
    return 'stats_pattern_overnight';
  };
  return [...new Set(centers.sort((a, b) => a - b).map(name))];
}

/** The latest one reached stands first (K/data/LibraryDaos.kt:893). */
const MILESTONES = [
  ['marathon', 'stats_milestone_marathon_title', 'stats_milestone_marathon_detail', (s) => s.longestDay >= 5 * 3600],
  ['month-streak', 'stats_milestone_month_title', 'stats_milestone_month_detail', (s) => s.best >= 30],
  ['ten-books', 'stats_milestone_ten_books_title', 'stats_milestone_ten_books_detail', (s) => s.finished >= 10],
  ['week-streak', 'stats_milestone_week_title', 'stats_milestone_week_detail', (s) => s.best >= 7],
  ['first-book', 'stats_milestone_first_book_title', 'stats_milestone_first_book_detail', (s) => s.finished >= 1],
  ['first-hour', 'stats_milestone_first_hour_title', 'stats_milestone_first_hour_detail', (s) => s.total >= 3600],
];

/** entries: { day, hour, bucket, seconds }. The example has one year only, also in January: see "first recorded year". */
function calculate(entries, today, finished) {
  const byDay = totals(entries, 'day');
  const byHour = totals(entries, 'hour');
  const monday = today - weekdayOf(today);
  const week = Array.from({ length: 7 }, (_, i) => byDay.get(monday + i) ?? 0);
  const qualifying = new Set([...byDay].filter(([, seconds]) => seconds >= STREAK_MINIMUM).map(([day]) => day));
  const month = startOfMonth(today);
  const before = startOfMonth(today, 1);
  const total = entries.reduce((sum, entry) => sum + entry.seconds, 0);
  const stats = {
    today: weekdayOf(today), week, weekTotal: week.reduce((a, b) => a + b, 0),
    counted: week.map((seconds) => seconds >= STREAK_MINIMUM), streak: currentStreak(qualifying, today), best: bestStreak(qualifying),
    total, year: total, finished, goal: profile.state.goal, days: byDay.size, longestDay: Math.max(0, ...byDay.values()),
    speed: favoriteSpeed(entries.filter(({ day }) => day >= month && day <= today)),
    speedBefore: favoriteSpeed(entries.filter(({ day }) => day >= before && day < month)),
    hours: Array.from({ length: 24 }, (_, hour) => byHour.get(hour) ?? 0),
    patterns: patterns(byHour),
  };
  stats.milestones = MILESTONES.filter(([, , , reached]) => reached(stats)).map(([id]) => id);
  return Object.freeze(stats);
}

/* ---------- the example ---------- */

const WEEK = [42, 58, 35, 66, 51, 84, 73]; // minutes, Monday first
const TODAY = 23 * 60 + 48;
/** The Polish books that were heard are longer. Their owner has as many days with a book, and from the week before last back more time on each of them. */
const LONGER = inEdition({ en: 1, pl: 1.7 });
const RUNS = [5, 6, 4, 5, 3, 6, 4]; // days in a row, each run followed by a day without a book. Never seven: that one is for the demonstration
/** How long the demo library took to hear: every book up to where a first visitor finds it, at its own speed. */
const HEARD = BOOKS.reduce((sum, { start }) => sum + (start ? start.position / start.speed : 0), 0);

function session(day, seconds, today) {
  const weekend = weekdayOf(day) > 4;
  const morning = Math.floor((seconds * (weekend ? 0.3 : 0.42)) / 60) * 60;
  // Until last month at normal speed, as the finished books say; since then a little faster.
  const bucket = bucketOf(day >= startOfMonth(today) ? 1.25 : 1);
  return [
    { day, hour: weekend ? 9 : 7 + (day % 2), bucket, seconds: morning },
    { day, hour: 21 + (day % 3 ? 0 : 1), bucket, seconds: seconds - morning },
  ];
}
/** Goes back from `last` until `left` seconds are spent. `run`: which of RUNS ends on that day. */
function history(last, left, today, run = 0) {
  const entries = [];
  let day = last;
  for (let i = run; left > 0; i++) {
    for (let n = RUNS[i % RUNS.length]; n > 0 && left > 0; n--, day--) {
      const seconds = Math.min(left, day === today ? TODAY : (WEEK[weekdayOf(day)] + ((day * 5) % 4) * 3) * 60 * (today - day > 7 ? LONGER : 1));
      entries.push(...session(day, seconds, today));
      left -= seconds;
    }
    day--;
  }
  return entries;
}

/* ---------- the record ---------- */

let own = []; // what was listened to on this site: the part that is stored
/** Once the visitor has cleared the history: { forgotten }, the books finished before that. They stay finished, but their dates are gone, so they do not count. */
let cleared = null;
let example = { today: null, entries: [] };
let staged = null; // the demonstration's week: { today, entries, running, counting, past }. Never stored
let held = false;
let written = '';
let stats = null;
let shownSecond = -1;
let finishedSeen = -1;
const apart = new Map(); // a phone's own library (chapter 2) → what was listened to in it. Not stored, like that library
const apartStats = new Map();
const apartForgotten = new Map(); // the same library → what `forgotten` is for the visitor's
const subscribers = new Set();

try {
  let raw = JSON.parse(localStorage.getItem(KEY));
  if (raw?.cleared === true) {
    cleared = { forgotten: Array.isArray(raw.forgotten) ? raw.forgotten.filter((id) => typeof id === 'string').slice(0, 500) : [] };
    raw = raw.own;
  }
  if (Array.isArray(raw)) {
    // A day that has been, an hour of it, a speed the app has, and no more seconds than a day holds.
    const good = ([on, hour, bucket, seconds]) => on > 20000 && on <= epochDay() + 1 && hour >= 0 && hour < 24 && bucket >= bucketOf(0.5) && bucket <= bucketOf(3) && seconds > 0 && seconds <= 86400;
    own = raw.slice(-200).filter((row) => Array.isArray(row) && row.length === 4 && row.slice(0, 3).every(Number.isInteger) && Number.isFinite(row[3]) && good(row))
      .map(([day, hour, bucket, seconds]) => ({ day, hour, bucket, seconds }));
  }
} catch { /* nothing stored, or no storage */ }
const stored = () => {
  const rows = own.map(({ day, hour, bucket, seconds }) => [day, hour, bucket, Math.round(seconds * 10) / 10]);
  return JSON.stringify(cleared ? { cleared: true, forgotten: cleared.forgotten, own: rows } : rows);
};
written = stored();

function save() {
  const now = stored();
  if (held || now === written) return;
  written = now;
  try { localStorage.setItem(KEY, now); } catch { /* full or blocked: counted for this visit only */ }
}

const ownSeconds = () => (staged ? staged.running.seconds : own.reduce((sum, entry) => sum + entry.seconds, 0));
const finishedBooks = () => engine.state.books.filter((book) => book.completed && !cleared?.forgotten.includes(book.id)).length;
/** A forgotten book that is begun again counts when it ends again. One that is not in the player just now is kept in mind. */
const stillFinished = (ids) => (ids.length ? ids.filter((id) => engine.book(id)?.completed !== false) : ids);
function publish() {
  const today = epochDay();
  if (example.today !== today) example = { today, entries: history(today, HEARD, today) };
  finishedSeen = finishedBooks();
  const { today: day, entries } = staged ?? { today, entries: [...(cleared ? [] : example.entries), ...own] };
  stats = calculate(entries, day, finishedSeen);
  apartStats.clear();
  shownSecond = Math.floor(ownSeconds());
  for (const fn of [...subscribers]) fn(stats);
}

/** A library with nothing heard in it yet has books of its own: what the visitor hears elsewhere is unknown there. */
function entriesOf(lib) {
  if (!apart.has(lib)) {
    apart.set(lib, []);
    lib.subscribe(({ heard }) => {
      if (!heard?.length) { apart.get(lib).length = 0; apartForgotten.delete(lib); } // it began again
      apartStats.delete(lib);
      for (const fn of [...subscribers]) fn(stats);
    });
  }
  return apart.get(lib);
}
function add(entries, entry) {
  const old = entries.find((x) => x.day === entry.day && x.hour === entry.hour && x.bucket === entry.bucket);
  if (old) old.seconds += entry.seconds; else entries.push(entry);
}

let last = performance.now();
let hour = new Date().getHours(); // when this sitting began: the app counts by the hour of the start
let day = epochDay();
let unsaved = 0;
/** The app counts time while sound is playing, whatever the speed: the clock's time, not the book's. */
engine.subscribe((state, prev) => {
  const now = performance.now();
  const passed = Math.min(1, (now - last) / 1000) * prev.timeScale; // the engine's own clock never makes longer steps
  last = now;
  if (isRestoring()) return;
  const today = epochDay();
  if ((state.playing && !prev.playing) || today !== day) { hour = new Date().getHours(); day = today; }
  if (prev.playing && prev.sound !== 'loading' && passed > 0 && staged) staged.running.seconds += staged.counting ? passed : 0;
  else if (prev.playing && prev.sound !== 'loading' && passed > 0) {
    const entry = { day, hour, bucket: bucketOf(prev.speed), seconds: passed };
    add(own, entry);
    for (const lib of new Set(allPhones().map((phone) => libraryFor(phone)))) {
      if (lib.state.heard?.includes(prev.bookId)) add(entriesOf(lib), { ...entry });
    }
    unsaved += passed;
    if (unsaved > 5 || !state.playing) { unsaved = 0; save(); }
  }
  if (cleared?.forgotten.length) cleared = { forgotten: stillFinished(cleared.forgotten) };
  for (const [lib, ids] of apartForgotten) if (ids.length) apartForgotten.set(lib, stillFinished(ids));
  // Once a second is all that a display with seconds needs.
  if (Math.floor(ownSeconds()) !== shownSecond || finishedBooks() !== finishedSeen || today !== example.today) publish();
});
document.addEventListener('visibilitychange', () => { last = performance.now(); if (document.hidden) save(); });
addEventListener('pagehide', save);

const copyOf = (entries) => entries.map((entry) => ({ ...entry }));
registerRehearsable({
  name: 'listening',
  snapshot: () => ({ own: copyOf(own), cleared, apart: [...apart].map(([lib, entries]) => [lib, copyOf(entries)]), forgotten: [...apartForgotten] }),
  restore(copy) {
    own = copyOf(copy.own);
    cleared = copy.cleared; // replaced, never changed in place
    apartForgotten.clear();
    for (const [lib, ids] of copy.forgotten) apartForgotten.set(lib, ids);
    for (const [lib, entries] of apart) entries.splice(0, Infinity, ...copyOf(copy.apart.find(([x]) => x === lib)?.[1] ?? []));
    staged = null;
    publish();
  },
  hold() { save(); held = true; },
  release() { held = false; save(); },
});

export const listening = {
  /** The numbers now: week[7] in seconds, weekTotal, today (0 = Monday), streak, best, year, finished, … */
  get stats() { return stats; },
  /** What the Stats tab of that phone shows: the numbers above, or those of the phone's own library. `total` 0: no listening yet. */
  statsFor(phone) {
    const lib = libraryFor(phone);
    const { heard } = lib.state;
    if (!heard) return stats;
    if (!apartStats.has(lib)) apartStats.set(lib, calculate(entriesOf(lib), epochDay(), engine.state.books.filter((book) => book.completed && heard.includes(book.id) && !apartForgotten.get(lib)?.includes(book.id)).length));
    return apartStats.get(lib);
  },
  subscribe(fn) { subscribers.add(fn); return () => subscribers.delete(fn); },
  /** Was the history cleared for the library of that phone? The prepared listener's past is then gone too. */
  isCleared: (phone) => (libraryFor(phone).state.heard ? apartForgotten.has(libraryFor(phone)) : Boolean(cleared)),
  /**
   * Forgets everything that was heard in the library of that phone: times, days, streaks, and when books were finished.
   * Books keep their place and stay finished; "Recently listened" in the library is empty. Asks nothing: the question is openClearHistory(). A rehearsal puts it back.
   */
  clear(phone) {
    const lib = libraryFor(phone);
    const { heard } = lib.state;
    const finished = engine.state.books.filter((book) => book.completed && (!heard || heard.includes(book.id))).map((book) => book.id);
    if (heard) {
      entriesOf(lib).length = 0;
      apartForgotten.set(lib, finished);
    } else {
      own = [];
      staged = null;
      cleared = { forgotten: finished };
      save();
    }
    lib.forgetPlayed();
    publish();
  },
  /**
   * For the demonstration: a week of its own, `today` days into it (0 = Monday), with the given seconds in its days.
   * With `counting`, playing time goes on adding to its last day. It covers the record and is never stored. null uncovers the record.
   */
  stage(week, today = 0, { counting = false } = {}) {
    if (!week && !staged) return;
    if (!week) staged = null;
    else {
      const now = epochDay();
      const monday = now - weekdayOf(now);
      const on = monday + today;
      const past = staged?.past ?? history(monday - 2, HEARD - 6 * 3600, monday, 1); // Sunday had no book: the streak begins on Monday
      const running = { day: on, hour: 21, bucket: bucketOf(1.25), seconds: 0 };
      staged = { past, today: on, counting, running, entries: [...past, ...week.flatMap((seconds, i) => (seconds > 0 ? session(monday + i, seconds, on) : [])), running] };
    }
    publish();
  },
};
publish();
profile.subscribe(publish); // the yearly goal

/* ---------- words ---------- */

/** StatsScreen.kt durationWords: "5 hours, 15 minutes". t: phone.t, or the page's own. */
export function durationWords(t, seconds) {
  if (seconds < 60) return compact(t, seconds);
  const minutes = Math.floor(seconds / 60);
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (h && m) return t('stats_duration_hours_minutes', t('stats_hours', h), t('stats_minutes', m));
  return h ? t('stats_hours', h) : t('stats_minutes', m);
}
const compact = (t, seconds) => (seconds > 0 && seconds < 1 ? `<${t('format_duration_seconds', 1)}` : durationLabel(t, seconds));

/* ---------- what the badges task draws here ---------- */

let story = null; // js/app/story/hooks.js, once it is there. Not awaited at the top: it reads this module
const storyLoads = import('../story/hooks.js').then((module) => { story = module; }, () => {});

/**
 * Draws one of the badge hooks ('statsCards', 'profileRank', 'profileCard') into `host`; without the module, or when it
 * draws nothing, the host stays empty and takes no room. Returns { update(), destroy() }, at once.
 */
export function storyPart(name, host, phone) {
  let part = null;
  let gone = false;
  const attempt = (run) => { try { return run(); } catch (error) { console.error(`[stats] ${name} failed`, error); return null; } };
  const begin = () => { if (!gone) part = attempt(() => story?.[name]?.(host, phone)) ?? null; };
  if (story) begin(); else storyLoads.then(begin);
  return {
    update() { if (part?.update) attempt(() => part.update()); },
    destroy() { gone = true; if (part?.destroy) attempt(() => part.destroy()); part = null; },
  };
}
/** "Show badges in the app" is on: the streak of the week card and the sentence about it are shown. */
const showsStreak = (phone) => { try { return story?.storyState?.(phone)?.shown !== false; } catch { return true; } };

/* ---------- the screen ---------- */

/** A number and, unseen in the same box, the longest one it can become (`fit` finds it): the box keeps its height while the number runs. */
const steady = (ref, className = '') => `<p class="st-steady ${className}"><span data-ref="${ref}"></span><span aria-hidden="true" data-ref="${ref}Room"></span></p>`;
const upTo = (n, from = 0) => Array.from({ length: n - from }, (_, i) => from + i);
const two = (n) => String(n).padStart(2, '0');
const pen = document.createElement('canvas').getContext('2d');
/** The widest of `texts` in the font of `el`. */
function widest(el, texts) {
  pen.font = getComputedStyle(el).font;
  return texts.map((text) => [text, pen.measureText(text).width]).reduce((a, b) => (b[1] > a[1] ? b : a))[0];
}
/** The days of the week, Monday first, as Android writes them: short ones without the full stop. */
function weekdays(lang, weekday) {
  const name = new Intl.DateTimeFormat(lang, { weekday, timeZone: 'UTC' });
  return upTo(7).map((i) => name.format(Date.UTC(2024, 0, 1 + i)).replace(/\.$/, ''));
}

const markup = (t, up, days) => {
  const card = (label, ref, className = '') => `<div class="st-card st-tile ${className}"><p class="ap-eyebrow">${up(t(label))}</p>${steady(ref, 'st-value ap-t-headline-small')}<p class="st-sub" data-ref="${ref}Sub"></p><div class="st-goal" data-ref="${ref}Goal" hidden></div></div>`;
  return `
<div class="lib">
  <div class="lib-window">
    <div class="st-scroll" data-scroll data-ref="scroll" tabindex="0" role="group" aria-label="${t('tab_stats')}">
      <p class="ap-eyebrow">${t('award_week_time')}</p>
      ${steady('total', 'st-total ap-t-headline-large')}
      <div class="st-story" data-ref="story"></div>
      <div data-ref="none">
        ${card('story_book_goal', 'first', 'st-first')}
        <div class="st-empty">${icon('stats', 42)}<p class="ap-t-headline-medium">${t('stats_empty_title')}</p><p>${t('stats_empty_detail')}</p></div>
      </div>
      <div class="st-record" data-ref="record">
        <div class="st-card st-early" data-ref="early"><p>${t('stats_early_title')}</p><p data-ref="earlyDetail"></p></div>
        <div class="st-week">
          <div data-ref="streakPart">
            <div class="st-streak">
              <span class="st-flame" aria-hidden="true">${icon('streak', 25)}</span>
              <div class="st-now"><p>${t('stats_current_streak')}</p>${steady('streak', 'ap-t-headline-medium')}</div>
              <div class="st-best"><p>${t('stats_best')}</p><p class="ap-t-headline-medium" data-ref="best"></p></div>
            </div>
            <p class="st-hint">${t('award_graph_streak')}</p>
          </div>
          <div class="st-days" role="group" aria-label="${t('award_week_time')}" data-ref="days">${days.map((name, i) => `<button type="button" class="ap-t-label-large" data-act="week-day" data-day="${i + 1}"><span>${name}</span> <i><b></b></i> <span></span></button>`).join('')}</div>
          ${steady('day', 'st-day ap-t-title-medium')}
          <p class="st-hint st-scale">${t('award_graph_scale')}</p>
        </div>
        <div class="st-pair">${card('stats_this_year', 'year')}${card('stats_books_finished', 'books')}</div>
        ${card('stats_favorite_speed', 'speed')}
        <div data-ref="summaryPart">${steady('summary', 'st-summary')}</div>
        <div class="st-card st-pattern">
          <p class="ap-t-title-medium">${t('award_hours')}</p>
          <div class="st-windows ap-t-body-medium"><p data-ref="window0"></p><p data-ref="window1"></p></div>
          <div class="st-hours" aria-hidden="true" data-ref="hours">${'<i></i>'.repeat(24)}</div>
          <div class="st-axis" aria-hidden="true">${['00', '06', '12', '18', '23'].map((h) => `<span>${h}</span>`).join('')}</div>
        </div>
      </div>
    </div>
  </div>
  <div data-ref="shell"></div>
</div>`;
};

registerScreen('stats', {
  /** opts.stats: numbers of your own instead of the record's, for comparing with the app's reference images. */
  mount(el, phone, opts) {
    const { t } = phone;
    let gone = false;
    const names = weekdays(phone.el.lang, 'long');
    const ui = render(el, markup(t, (text) => upper(phone.lang, text), weekdays(phone.el.lang, 'short')));
    const shell = mountShell(ui.shell, phone, { active: 'stats' });
    const cards = storyPart('statsCards', ui.story, phone);
    const days = [...ui.days.children].map((button) => {
      const [, track, time] = button.children;
      return { button, bar: track.firstElementChild, time };
    });
    const hours = [...ui.hours.children];
    const goals = [ui.firstGoal, ui.booksGoal].map((box) => {
      const line = progressBar();
      line.el.classList.remove('lib-progress'); // the library's own rules for it
      box.append(line.el);
      return (share) => { box.hidden = share === 0; line.set(share); };
    });
    const number = new Intl.NumberFormat(phone.el.lang, { maximumFractionDigits: 2, useGrouping: false });
    const times = (speed) => `${number.format(speed)}×`;

    function trend(now, before) {
      if (now === null) return t('stats_no_sessions_month');
      if (before === null) return t('stats_first_month');
      if (Math.abs(now - before) < 0.01) return t('stats_same_last_month');
      return t(now > before ? 'stats_speed_up' : 'stats_speed_down', number.format(before));
    }

    /** One line for `ref`, where that takes no more than a tenth off its size; otherwise its box has room for two. */
    function reserve(ref, text) {
      const room = ui[`${ref}Room`];
      const box = room.parentElement;
      box.style.fontSize = '';
      setText(room, text);
      room.style.cssText = 'justify-self: start; white-space: nowrap'; // the canvas knows no optical size: the width itself is read here
      const share = (box.clientWidth - 3) / room.offsetWidth;
      room.style.cssText = '';
      if (share < 1 && share >= 0.9) box.style.fontSize = `${(parseFloat(getComputedStyle(box).fontSize) * share).toFixed(2)}px`;
    }
    /** Room for the longest week and day (under ten hours), year (under a hundred; in the first hour, under one) and streak in this language. */
    function fit() {
      const s = opts.stats ?? listening.statsFor(phone);
      if (s.total === 0) return; // nothing is counted yet: these boxes are not shown
      const long = (el) => t('stats_duration_hours_minutes', widest(el, upTo(10, 1).map((n) => t('stats_hours', n))), widest(el, upTo(60, 1).map((n) => t('stats_minutes', n))));
      const streak = (el) => widest(el, upTo(10).map((n) => `${n} ${t('stats_days', n)}`));
      reserve('total', long(ui.total));
      reserve('day', `${widest(ui.day, names)} · ${long(ui.day)}`);
      const inHours = s.year < 3600 ? 0 : 88;
      reserve('year', widest(ui.year, upTo(60).map((m) => durationLabel(t, inHours * 3600 + m * 60))));
      setText(ui.streakRoom, streak(ui.streak));
      const [, n, word] = /^(\d+) (.*)$/s.exec(streak(ui.summary));
      setText(ui.summaryRoom, t('stats_week_summary', long(ui.summary), n, word));
    }
    let width = 0;
    const box = new ResizeObserver(() => { if (ui.total.parentElement.clientWidth !== width) { width = ui.total.parentElement.clientWidth; fit(); } });
    box.observe(ui.total.parentElement);
    document.fonts.addEventListener('loadingdone', fit);

    let chosen = null; // a day the visitor pressed; until then the longest one
    let drawn = null;
    function drawWeek(s) {
      const longest = Math.max(1, ...s.week);
      const active = chosen ?? s.week.indexOf(Math.max(...s.week));
      days.forEach(({ button, bar, time }, i) => {
        const seconds = s.week[i];
        const share = seconds > 0 ? Math.max(0.025, seconds / longest).toFixed(4) : '0';
        if (bar.style.getPropertyValue('--p') !== share) bar.style.setProperty('--p', share);
        bar.hidden = seconds <= 0;
        setText(time, compact(t, seconds));
        setAttr(button, 'aria-pressed', String(i === active));
        // The visible words as they stand, so that speech input finds them, then the whole name of the day.
        setAttr(button, 'aria-label', `${button.firstElementChild.textContent} ${time.textContent}, ${names[i]}`);
      });
      setText(ui.day, `${names[active]} · ${durationWords(t, s.week[active])}`);
    }
    days.forEach(({ button }, i) => onTap(button, () => { chosen = i; drawWeek(drawn); }));

    function draw() {
      const s = opts.stats ?? listening.statsFor(phone);
      if (s === drawn) return;
      const begins = Boolean(drawn) && drawn.total <= 0 && s.total > 0;
      drawn = s;
      cards.update();
      const words = durationWords(t, s.weekTotal);
      setText(ui.total, words);
      const none = s.total <= 0;
      ui.none.hidden = !none;
      ui.record.hidden = none;
      const share = Math.min(1, s.finished / s.goal);
      if (none) {
        setText(ui.first, `${s.finished} / ${s.goal}`);
        setText(ui.firstSub, t('story_goal_note'));
        goals[0](share);
        return;
      }
      if (begins) fit();
      const streak = showsStreak(phone);
      ui.streakPart.hidden = !streak;
      ui.summaryPart.hidden = !streak;
      ui.early.hidden = !(s.days < 7);
      setText(ui.earlyDetail, t('stats_early_detail', s.days));
      const word = t('stats_days', s.streak);
      setText(ui.streak, `${s.streak} ${word}`);
      setText(ui.best, String(s.best));
      drawWeek(s);
      setText(ui.year, compact(t, s.year));
      setText(ui.yearSub, t('stats_first_year'));
      setText(ui.books, String(s.finished));
      setText(ui.booksSub, t('stats_goal', s.goal, Math.round(share * 100)));
      goals[1](share);
      setText(ui.speed, s.speed === null ? '-' : times(s.speed));
      setText(ui.speedSub, trend(s.speed, s.speedBefore));
      setText(ui.summary, t('stats_week_summary', words, s.streak, word));
      const busiest = s.hours.map((seconds, hour) => [hour, seconds]).filter(([, seconds]) => seconds > 0).sort((a, b) => b[1] - a[1]);
      [ui.window0, ui.window1].forEach((line, i) => {
        const [hour, seconds] = busiest[i] ?? [];
        setText(line, seconds ? `${t('award_hour_window', `${two(hour)}:00`, `${two((hour + 1) % 24)}:00`)} · ${compact(t, seconds)}` : '');
      });
      const peak = Math.max(1, ...s.hours);
      hours.forEach((bar, i) => {
        const height = `${(Math.min(1, Math.max(0.06, s.hours[i] / peak)) * 100).toFixed(1)}%`;
        if (bar.style.height !== height) bar.style.height = height;
        setAttr(bar, 'data-on', s.hours[i] > 0);
      });
    }
    draw();
    fit();
    if (!story) storyLoads.then(() => { if (!gone && story) { drawn = null; draw(); } }); // whether badges are shown is known now
    const off = listening.subscribe(() => { if (phone.visible) draw(); });
    return {
      update(state) { draw(); shell(state, true); },
      back() { phone.show('library'); return true; }, // as in the app: Back from a tab goes to the library
      unmount() { gone = true; off(); cards.destroy(); box.disconnect(); document.fonts.removeEventListener('loadingdone', fit); },
    };
  },
});

/* ---------- clearing the history ---------- */

const BUSY_MS = 500; // the app shows its spinner while the database works; here nothing takes time
const TOAST_MS = 2000; // Toast.LENGTH_SHORT

/** TypedConfirmation: one new character at a time, or something taken away. Pasting and filling in are not typing. */
function typedEdit(old, next) {
  if (next.length > 64) return false;
  let from = 0;
  while (from < old.length && from < next.length && old[from] === next[from]) from++;
  let tail = 0;
  while (tail < old.length - from && tail < next.length - from && old.at(-1 - tail) === next.at(-1 - tail)) tail++;
  return [...next.slice(from, next.length - tail)].length <= 1;
}

/** Android's own short message over the app. */
function toast(phone, text) {
  const box = document.createElement('p');
  box.className = 'st-toast';
  box.textContent = text;
  phone.el.querySelector('.ap-screen').append(box);
  announce({ text, lang: phone.el.lang });
  setTimeout(() => box.remove(), TOAST_MS);
}

/** The two-step dialog "Clear listening history", over whatever the phone shows. Resolves true when the history was cleared. */
export async function openClearHistory(phone) {
  const { t } = phone;
  const word = t('history_word');
  const same = (text) => upper(phone.lang, text) === upper(phone.lang, word);
  await storyLoads;
  const done = await phone.dialog({
    label: t('history_clear'), className: 'st-clear',
    build(el, close) {
      let badges = true;
      const journal = story?.journal?.(phone) ?? null;
      const effect = () => t(badges ? 'history_remove_badges' : 'history_keep_badges');
      const about = `<p>${t('history_always')}</p>${journal ? `<p class="st-journal">${t('history_story', journal.entries, journal.titles)}</p>` : ''}`;
      const step = (n, title) => `<p class="ap-t-label-large st-step">${n} / 2</p><p class="ap-t-headline-small">${t(title)}</p>`;
      let confirming = false;

      function first() {
        confirming = false;
        const ui = render(el, `${step(1, 'history_clear')}${about}
<button type="button" class="ap-pick" role="checkbox" data-act="history-badges" data-ref="badges"><i class="ap-box"></i>${t('history_badges')}</button>
<p>${t('history_stays')}</p><p data-ref="effect" aria-live="polite"></p>
<button type="button" class="ap-btn ap-filled" data-act="history-next" data-ref="next">${t('start_next')}</button>
<button type="button" class="ap-btn ap-text-btn" data-act="history-cancel" data-ref="cancel">${t('action_cancel')}</button>`);
        const draw = () => { setAttr(ui.badges, 'aria-checked', String(badges)); setText(ui.effect, effect()); };
        draw();
        onTap(ui.badges, () => { badges = !badges; draw(); });
        onTap(ui.next, second);
        onTap(ui.cancel, () => close(false));
        el.scrollTop = 0;
      }

      function second() {
        confirming = true;
        const ui = render(el, `${step(2, 'history_confirm')}${about}<p>${t('history_stays')}</p><p>${effect()}</p><p>${t('history_type', word)}</p>
<div class="st-type"><div class="ap-field"><input id="st-history-word" type="text" autocomplete="off" autocapitalize="characters" autocorrect="off" spellcheck="false" enterkeyhint="done" data-act="history-word" data-ref="field"><label for="st-history-word">${t('history_label', word)}</label></div>
<p class="st-refused" id="st-history-refused" role="status" data-ref="refused"></p>
<button type="button" class="ap-btn ap-filled is-danger" data-act="history-submit" data-ref="submit">${t('history_submit')}</button></div>
<button type="button" class="ap-btn ap-text-btn" data-act="history-back" data-ref="back">${t('onboarding_back')}</button>
<button type="button" class="ap-btn ap-text-btn" data-act="history-cancel" data-ref="cancel">${t('action_cancel')}</button>`);
        const { field } = ui;
        let typed = '';
        const refuse = (on) => {
          setText(ui.refused, on ? t('history_type_each') : '');
          setAttr(field, 'aria-invalid', on ? 'true' : null);
          setAttr(field, 'aria-describedby', on ? ui.refused.id : null);
        };
        setDisabled(ui.submit, true);
        field.addEventListener('beforeinput', (event) => {
          if (!['insertFromPaste', 'insertFromDrop', 'insertReplacementText'].includes(event.inputType)) return;
          event.preventDefault();
          refuse(!same(typed));
        });
        field.addEventListener('input', () => {
          if (typedEdit(typed, field.value)) {
            if (typed !== field.value) refuse(false);
            typed = field.value;
          } else {
            field.value = typed;
            refuse(!same(typed));
          }
          setDisabled(ui.submit, !same(typed));
        });
        field.addEventListener('keydown', (event) => { if (event.key === 'Enter' && !event.isComposing) { event.preventDefault(); hideKeyboard(field); } });
        onTap(ui.submit, () => {
          if (!same(typed)) return;
          // Done at once, the spinner after it: a demonstration that ends meanwhile puts everything back.
          listening.clear(phone);
          try { story?.clearHistory?.(phone, { badges }); } catch (error) { console.error('[stats] clearHistory failed', error); }
          publish(); // the badges on the screen behind may have changed with it
          render(el, `<p role="status">${t('history_busy')}</p><span class="ap-spinner" style="--size:40px"></span>`);
          setTimeout(() => close(true), BUSY_MS);
        });
        onTap(ui.back, first);
        onTap(ui.cancel, () => close(false));
        el.scrollTop = 0;
      }

      // As in the app, going back from the second step (Escape, a press beside the dialog) leads to the first.
      el.addEventListener('keydown', (event) => {
        if (event.key !== 'Escape' || !confirming) return;
        event.preventDefault();
        event.stopPropagation();
        first();
      });
      el.closest('.ap-layer').addEventListener('click', (event) => {
        if (!confirming || !event.target.matches('.ap-scrim')) return;
        event.stopPropagation();
        first();
      }, true);
      first();
    },
  });
  if (done !== true) return false;
  toast(phone, t('history_done'));
  return true;
}
