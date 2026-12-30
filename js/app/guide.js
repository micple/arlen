/**
 * What the app remembers of its lessons and its first-use tips (OnboardingStore.kt), and the tips themselves
 * (FirstUseGuidance.kt, CoachMarkCard in OnboardingUi.kt). Notes: docs/spec2/api-learn.md.
 *
 * A visitor of the page counts as somebody who has dismissed the tips. "Show first-use tips again" brings them back, and so does
 * guide.finish(), which the welcome calls when it is over. This file is loaded only then: by "Learn the app", by the welcome, or
 * by phone.js when something is stored (`arlen-site:guide:v1`).
 *
 * Where a card stands: PLACES. The screens draw empty elements with data-tip-place for them.
 */
import './screens/guide.strings.js';
import { keyOf } from './edition.js';
import { allPhones, announce, engine, icon, isRehearsing, onTap, registerRehearsable, render, setText } from './index.js';
import { libraryFor } from './library/store.js';
import { styles } from './styles.js';

await styles('guide');

const KEY = keyOf('arlen-site:guide:v1');
const TIPS = ['t1', 't2', 't3', 't4', 't5', 't6', 't7', 't8'];
const LESSONS = Array.from({ length: 9 }, (_, i) => `l${i + 1}`);
const MOST = 2; // different tips in one visit

const texts = (list, known) => (Array.isArray(list) ? [...new Set(list.filter((x) => known.includes(x)))] : null);
/** skipped: the welcome was skipped. tips: the dismissed ones; null = all, until the visitor asks for them. last: the lesson opened last. tour: always 0, nothing is ever left half way now. */
const FRESH = Object.freeze({ tour: 0, skipped: false, tips: null, armed: false, lessons: Object.freeze([]), last: null });
function stored() {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY)) ?? {};
    const lessons = texts(raw.lessons, LESSONS) ?? [];
    return { ...FRESH, skipped: raw.skipped === true, tips: texts(raw.tips, TIPS), armed: raw.armed === true, lessons, last: lessons.includes(raw.last) ? raw.last : null };
  } catch { return { ...FRESH }; }
}

const listeners = new Set();
let s = stored();
let seen = []; // tips shown in this visit
let pace = false; // a speed was set in this visit
let held = false;
const told = new Set(); // read out in this visit, each once
const TELL_AFTER = 1200; // ms: after whatever the press itself had to say
let written = s;
const tell = () => { for (const fn of [...listeners]) fn(s); };
function save() {
  if (held || written === s) return;
  written = s;
  try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* not remembered, still works */ }
}
function set(patch) { s = { ...s, ...patch }; save(); tell(); }
const done = (id) => s.tips === null || s.tips.includes(id);

export const guide = {
  get state() { return s; },
  subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); },
  /** The welcome is over. Whoever has gone through it, or skipped it, is a newcomer: the tips begin. skipped: the player's own tip too. */
  finish(skipped = false) { set({ skipped: Boolean(skipped), tips: s.tips ?? [] }); },
  viewLesson(id) { if (LESSONS.includes(id)) set({ lessons: s.lessons.includes(id) ? s.lessons : [...s.lessons, id], last: id }); },
  completeTip(id) { if (!done(id)) set({ tips: [...s.tips, id] }); },
  resetTips() { told.clear(); seen = []; pace = false; set({ tips: [], armed: false }); },
  // Dead since the welcome is one question: they do nothing.
  saveStep() {}, restart() {}, dismissNudge() {},
};

/** "Run the welcome walk again": the first run's welcome. `step` means nothing any more. */
export function startWalk(phone, step, from) { phone.show('welcome', { from }); }

// Dead since the welcome is one question. Kept so that an import of them does not fail.
export const TOUR_STEPS = 0;
const walks = new WeakMap();
export const walkOf = (phone) => {
  if (!walks.has(phone)) walks.set(phone, { step: 0, name: '', folders: [], shelfId: null, from: null });
  return walks.get(phone);
};

/* ---------- the tips ---------- */

const canShow = (id) => !done(id) && (seen.includes(id) || seen.length < MOST);
const libraryTip = (count) => seen.find((id) => id === 't1' || id === 't7') ?? (count >= 10 && canShow('t7') ? 't7' : 't1');

/**
 * Where a tip's card stands: [the name of the screen's own place, data-tip-place="…", how the card is put there, a fallback].
 * append: into the empty place, which the screen never writes into. after: right after it, and only while it can be seen (a tab may be closed).
 */
const PLACES = {
  t1: ['library', 'append'], t7: ['library', 'append'], t5: ['continue', 'append'], t6: ['shelves', 'append'],
  t2: ['t2', 'after'], t8: ['t8', 'after'],
  t3: ['player', 'append', '.ap-message'], t4: ['player', 'append', '.ap-message'],
};
const drawn = (el) => Boolean(el?.getClientRects().length);
function placeOf(id, root) {
  const [name, how, beside] = PLACES[id];
  const own = root?.querySelector(`[data-tip-place="${name}"]`);
  if (own) return drawn(how === 'append' ? own.parentElement : own) ? { how, at: own } : null;
  const other = beside && root?.querySelector(beside);
  return other ? { how: 'after', at: other } : null;
}

/** What belongs in this phone now: { id, key, args?, label?, act?, place } or null. */
function wanted(phone) {
  if (held || isRehearsing() || phone.scripting || TIPS.every(done)) return null;
  const { screen, sheet, el, t } = phone;
  const view = el.querySelector(`.ap-view[data-screen="${screen}"]`);
  const tip = (id, key, more) => (canShow(id) ? { id, key, ...more } : null);
  const on = (found, root = view) => { const place = found && placeOf(found.id, root); return place ? { ...found, place } : null; };
  if (sheet === 'shelf-switcher') return on(tip('t6', 'tip_shelves'), el.querySelector('.ap-layer[data-layer="shelf-switcher"]'));
  if (sheet) return null;
  if (screen === 'library') {
    const lib = libraryFor(phone);
    const v = lib.view(engine.state);
    // The import's own tip and notices come first; the library draws them.
    if (!v.books.length || lib.state.scan || lib.state.notice || lib.importInfo?.()) return null;
    if (v.resume && s.armed && canShow('t5')) return on(tip('t5', 'learn_l7_line_2', { args: [t('detail_resume')] }));
    const id = libraryTip(v.books.length);
    if (id === 't1' && v.books.every((book) => book.downloaded)) return null; // a first download has its own "Listen"
    return on(tip(id, id === 't7' ? 'tip_search' : 'tip_current_shelf', { label: t('onboarding_secondary_guide'), act: () => phone.navigate('learn', { from: 'library' }) }));
  }
  if (screen === 'player') {
    if (engine.state.message || (view?.querySelector('.ap-safe') ?? view)?.clientHeight < 640) return null; // PlayerLayout.kt: allowTip
    if (s.skipped && engine.state.skipBack === 30 && canShow('t3')) return on(tip('t3', 'tip_skip_back'));
    if (pace) return on(tip('t4', 'tip_default_speed', { label: t('tip_set_default'), act: () => engine.setDefaultSpeed(engine.state.speed) }));
  }
  if (screen === 'book') {
    const book = libraryFor(phone).bookOf(view?.querySelector('[data-book]')?.dataset.book);
    if (!book) return null;
    if (!book.completed) return on(tip('t2', 'tip_organize_book'));
    if (!book.favorite) return on(tip('t8', 'tip_finished_favorite'));
  }
  return null;
}

function card(phone, tip) {
  const el = document.createElement('div');
  el.dataset.tip = tip.id;
  el.className = tip.label ? 'gu-tip' : 'gu-tip is-plain';
  const { t } = phone;
  const ui = render(el, `<div class="gu-tip-text">${icon('rhythm', 17)}<p data-ref="text"></p></div>
<div class="gu-tip-acts"><button type="button" class="ap-btn ap-text-btn" data-act="tip-dismiss" data-ref="off">${t(tip.label ? 'folder_permission_not_now' : 'action_ok')}</button>${tip.label ? '<button type="button" class="ap-btn ap-text-btn is-accent" data-act="tip-action" data-ref="go"></button>' : ''}</div>`);
  setText(ui.text, t(tip.key, ...(tip.args ?? [])));
  onTap(ui.off, () => guide.completeTip(tip.id));
  if (ui.go) {
    setText(ui.go, tip.label);
    onTap(ui.go, () => { tip.act(); guide.completeTip(tip.id); });
  }
  return el;
}

const attached = new WeakMap(); // phone → draw()
/** Shows this phone's tips from now on. phone.js calls it for every phone made while something is stored. */
export function attach(phone) {
  if (attached.has(phone)) return;
  let shown = null; // { el, id, lang, at }
  let queued = false;
  let imported = false; // the import's own tip stands in the library: it is the first of all tips
  const drop = () => {
    if (!shown) return;
    const { el } = shown;
    shown = null;
    if (el.contains(document.activeElement)) { // the control beside it, not the page's top
      const near = el.nextElementSibling?.querySelector('button') ?? el.previousElementSibling?.querySelector('button');
      near?.focus({ preventScroll: true });
    }
    el.remove();
    watcher.disconnect();
  };
  // A card below the fold has not used up one of the two tips of this visit.
  const watcher = new IntersectionObserver((entries) => {
    if (shown && entries.at(-1).isIntersecting && !seen.includes(shown.id)) seen = [...seen, shown.id];
  });
  /** The import tip takes the place of t1, and closing it uses t1 up. */
  function followImport() {
    if (s.tips === null || isRehearsing() || phone.screen !== 'library') return;
    const now = Boolean(libraryFor(phone).importInfo?.()?.tip);
    if (now && !seen.includes('t1')) seen = [...seen, 't1'];
    const over = imported && !now;
    imported = now;
    if (over) guide.completeTip('t1');
  }
  function draw() {
    queued = false;
    followImport();
    const tip = wanted(phone);
    if (!tip) { drop(); return; }
    const { how, at } = tip.place;
    if (shown?.id === tip.id && shown.lang === phone.lang && shown.at === at && shown.el.isConnected) return;
    drop();
    shown = { el: card(phone, tip), id: tip.id, lang: phone.lang, at };
    at[how](shown.el);
    watcher.observe(shown.el);
    const { el, id } = shown;
    if (!told.has(id)) setTimeout(() => { // only on the phone the visitor is in; the focus stays where it is
      if (shown?.el !== el || told.has(id) || !phone.el.contains(document.activeElement)) return;
      told.add(id);
      announce({ text: el.querySelector('p').textContent, lang: phone.el.lang });
    }, TELL_AFTER);
  }
  const later = () => { if (!queued) { queued = true; queueMicrotask(draw); } };
  attached.set(phone, later);
  let last = phone.screen;
  phone.on('screen', ({ name }) => {
    if (!isRehearsing()) {
      if (name === 'search') guide.completeTip('t7');
      const { position, duration } = engine.state;
      if (last === 'player' && name !== 'player' && !s.armed && !done('t5') && position > 0 && position < duration) set({ armed: true });
    }
    last = name;
    later();
  });
  phone.on('sheet', ({ name, open }) => { if (open && name === 'shelf-switcher' && !isRehearsing()) guide.completeTip('t1'); later(); });
  phone.el.addEventListener('click', (event) => {
    if (event.isTrusted && event.target.closest('[data-act="skip-back"], [data-act="skip-forward"]')) guide.completeTip('t3');
  });
  // The rest of a screen is drawn again by the engine, the library or a change of language: look again after it.
  new MutationObserver(later).observe(phone.el, { childList: true, subtree: true });
  later();
}
const again = () => { for (const phone of allPhones()) { attach(phone); attached.get(phone)(); } };

engine.on('speed', () => { if (!isRehearsing() && !pace) { pace = true; again(); } });
guide.subscribe(again);
registerRehearsable({
  name: 'guide',
  snapshot: () => ({ s, seen, pace }), // none of them is changed in place
  restore(copy) { ({ s, seen, pace } = copy); tell(); },
  hold() { save(); held = true; again(); },
  release() { held = false; save(); setTimeout(again); },
});
again();
