/**
 * The Settings screen (K/ui/SettingsScreen.kt and the cards it calls): a home page and five pages behind its cards.
 * phone.show('settings', { from, page })   from: where Back leads from the home page, the library unless told · page: one of PAGES
 * settingsPage(phone, page)             the same on a phone that shows Settings already
 * revealSetting(phone, id, { focus })   opens the page of one setting on that phone, brings it into view and marks it for a moment
 * SETTINGS                              everything that can be set here, in the app's order; one source for the phone and the page
 * onSettings(fn) → off                  after any of their values changed, whoever changed it
 *
 * What the player, the queue or the site's preferences already hold is read and written there. Only what nobody else
 * keeps is in the small store below. Notes for others: docs/spec2/api-settings.md.
 */
import {
  announce, balancedColumns, createSlider, engine, icon, langTag, onTap, reducedMotion, registerRehearsable, registerScreen, registerSheet, render,
  setAttr, setDisabled, setText, SKIP_CHOICES, SPEED, speedLabel, speedNumber, TRACK, trackPainter, upper,
} from '../index.js';
import { keyOf } from '../edition.js';
import { APP_LANGUAGES } from '../strings/langs/index.js';
import { prefs } from '../../site/prefs.js';
import { loadSettingsLanguage } from './settings.strings.js';
import { queue } from './whatnext/queue.js';
import './settings.folders.js'; // the screen behind "Folders"

const VERSION = '0.1.0.14';
const GAPS = [0, 1, 2, 3, 5]; // K/playback/ChapterGapPolicy.kt
const ACCENTS = [ // K/ui/SettingsScreen.kt: ACCENTS; their colours by day and by night are in tokens.css
  ['amber', 'settings_accent_amber'], ['arlen', 'settings_accent_default'], ['sage', 'settings_accent_sage'],
  ['plum', 'settings_accent_plum'], ['rose', 'settings_accent_rose'],
];
/** The pages and their titles. */
export const PAGES = {
  home: 'settings_title', listening: 'listen_settings_listening', library: 'listen_settings_library', appearance: 'listen_settings_appearance',
  privacy: 'settings_privacy', help: 'listen_settings_help',
};

/* ---------- the store ---------- */

const KEY = keyOf('arlen-site:settings:v1');
const DEFAULTS = Object.freeze({ scan: true, start: 'book', unwatched: Object.freeze([]) });

function stored() {
  let raw = null;
  try { raw = JSON.parse(localStorage.getItem(KEY)); } catch { /* blocked or damaged: the app's defaults */ }
  const own = { ...DEFAULTS };
  if (!raw || typeof raw !== 'object') return own;
  if (typeof raw.scan === 'boolean') own.scan = raw.scan;
  if (raw.start === 'library') own.start = 'library';
  if (Array.isArray(raw.unwatched)) own.unwatched = raw.unwatched.filter((id) => typeof id === 'string').slice(0, 50);
  return own;
}

let own = stored();
let held = false; // a showcase is running: nothing is written
const listeners = new Set();
function save() {
  if (held) return;
  try { localStorage.setItem(KEY, JSON.stringify(own)); } catch { /* not remembered, still works */ }
}
function keep(patch) { own = { ...own, ...patch }; save(); changed(); }

registerRehearsable({
  name: 'settings',
  snapshot: () => own, // replaced, never changed in place
  restore(copy) { own = copy; changed(); },
  hold() { held = true; },
  release() { held = false; save(); },
});

/** "Include in automatic scanning", one switch for each folder (screen "Folders"). */
export const folderWatch = {
  get: (id) => !own.unwatched.includes(id),
  set: (id, on) => keep({ unwatched: on ? own.unwatched.filter((x) => x !== id) : [...new Set([...own.unwatched, id])] }),
};

/* ---------- everything that can be set ---------- */

const onOff = (t, on) => t(on ? 'setting_on' : 'audio_status_off');

/** page: where it lives. text(t, value, lang): the value in words. */
export const SETTINGS = [
  { id: 'speed', page: 'listening', name: 'settings_default_speed', def: 1, get: () => engine.state.defaultSpeed, set: (v) => engine.setDefaultSpeed(v), text: (t, v, lang = prefs.get().siteLang) => speedLabel(v, langTag(lang)) },
  { id: 'back', page: 'listening', name: 'settings_skip_back', def: 30, get: () => engine.state.skipBack, set: (v) => engine.setSkip('back', v), text: (t, v) => `${v}\u00a0s` },
  { id: 'forward', page: 'listening', name: 'settings_skip_forward', def: 30, get: () => engine.state.skipForward, set: (v) => engine.setSkip('forward', v), text: (t, v) => `${v}\u00a0s` },
  { id: 'seekUndo', page: 'listening', name: 'seek_return_setting', def: false, get: () => engine.state.seekUndo, set: (v) => engine.setSeekUndo(v), text: onOff },
  {
    id: 'gap', page: 'listening', name: 'settings_chapter_gap', def: 0, get: () => engine.state.defaultGap, set: (v) => engine.setDefaultGap(v),
    text: (t, v) => (v ? `${v}\u00a0s` : t('chapter_gap_none')),
  },
  { id: 'rewind', page: 'listening', name: 'sleep_rewind', def: false, get: () => engine.state.rewindAfterBreak, set: (v) => engine.setRewindAfterBreak(v), text: onOff },
  { id: 'next', page: 'listening', name: 'settings_auto_play_next', def: false, get: () => queue.view().auto, set: (v) => queue.setAuto(v), text: onOff },
  {
    id: 'progress', page: 'listening', name: 'waveform_setting_title', def: 'chapter', get: () => engine.state.progressScope, set: (v) => engine.setProgressScope(v),
    text: (t, v) => t(v === 'book' ? 'waveform_scope_book' : 'waveform_scope_chapter'),
  },
  { id: 'scan', page: 'library', name: 'scan_on_open', def: true, get: () => own.scan, set: (scan) => keep({ scan }), text: onOff },
  {
    id: 'start', page: 'library', name: 'startup_screen_title', def: 'book', get: () => own.start, set: (start) => keep({ start }),
    text: (t, v) => t(v === 'library' ? 'tab_library' : 'startup_last_book'),
  },
  {
    id: 'language', page: 'appearance', name: 'settings_language', def: null, get: () => prefs.get().appLang, set: chooseLanguage,
    text: (t, v) => APP_LANGUAGES.find((l) => l.code === v)?.name ?? t('language_system_default'),
  },
  { id: 'theme', page: 'appearance', name: 'settings_theme', def: 'light', get: () => prefs.get().theme, set: (theme) => prefs.set({ theme }), text: (t, v) => t(`settings_theme_${v}`) },
  {
    id: 'accent', page: 'appearance', name: 'settings_accent_color', def: 'arlen', get: () => prefs.get().accent, set: (accent) => prefs.set({ accent }),
    text: (t, v) => t(ACCENTS.find(([id]) => id === v)[1]),
  },
];
const by = Object.fromEntries(SETTINGS.map((s) => [s.id, s]));

let wanted = 0;
/** The words arrive first, then the change: the phone never passes through English. The last choice wins. */
async function chooseLanguage(code) {
  const mine = ++wanted;
  const ready = code === null || await loadSettingsLanguage(code);
  if (mine === wanted && ready) prefs.set({ appLang: code });
}
/** Every setting on the list as a new installation has it. */
export function resetSettings() { for (const s of SETTINGS) if (s.get() !== s.def) s.set(s.def); }
/** A language still on its way must not arrive after a demonstration was put back. */
export function forgetPending() { wanted++; }

let last = '';
const values = () => JSON.stringify([...SETTINGS.map((s) => s.get()), own.unwatched, prefs.resolvedTheme(), prefs.get().siteLang]);
function changed() {
  const now = values();
  if (now === last) return;
  last = now;
  for (const fn of [...listeners]) fn();
}
export function onSettings(fn) { listeners.add(fn); return () => listeners.delete(fn); }
last = values();
engine.subscribe((s, p) => {
  if (s.skipBack !== p.skipBack || s.skipForward !== p.skipForward || s.progressScope !== p.progressScope
    || s.defaultSpeed !== p.defaultSpeed || s.defaultGap !== p.defaultGap || s.seekUndo !== p.seekUndo || s.rewindAfterBreak !== p.rewindAfterBreak) changed();
});
prefs.subscribe(changed);
queue.subscribe(changed);

/* ---------- pieces ---------- */

export const esc = (text) => text.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const media = matchMedia('(prefers-color-scheme: dark)');

/** One tab stop; arrow keys move and choose, as radio buttons do everywhere. */
function radioGroup(box, id) {
  const all = [...box.querySelectorAll('[role="radio"]')];
  const pick = (el) => by[id].set(el.dataset.value);
  for (const el of all) onTap(el, () => pick(el));
  box.addEventListener('keydown', (event) => {
    const i = all.indexOf(event.target);
    if (i < 0 || event.altKey || event.ctrlKey || event.metaKey) return;
    const next = { ArrowDown: all[(i + 1) % all.length], ArrowRight: all[(i + 1) % all.length], ArrowUp: all.at(i - 1), ArrowLeft: all.at(i - 1) }[event.key];
    if (!next) return;
    event.preventDefault();
    next.focus({ preventScroll: true });
    pick(next);
  });
  return () => {
    const now = String(by[id].get());
    for (const el of all) {
      const on = el.dataset.value === now;
      setAttr(el, 'aria-checked', String(on));
      el.tabIndex = on ? 0 : -1;
    }
  };
}

/* The hooks of the catalogue and of the badges (docs/spec2/CONTRACT.md, section 3), asked for when Settings first opens. A row stands without them too. */
const hooks = { catalog: null, story: null };
let asked = null;
function loadHooks() {
  asked ??= Promise.all([
    import('../catalog/hooks.js').then((x) => { hooks.catalog = x; }, () => {}),
    import('../story/hooks.js').then((x) => { hooks.story = x; }, () => {}),
  ]);
  return asked;
}

const live = new WeakMap(); // phone → { go(page), reveal(id, options) } of the Settings screen on it
const MARK_MS = 2200;
const SAVED_MS = 300; // the speed's line changes when the slider has come to rest

/** t is escaped here, once for all: the texts are the app's own, but some hold a quotation mark. */
function markup(page, phone) {
  const { lang } = phone;
  const t = (key, ...args) => esc(phone.t(key, ...args));
  const card = (id, title, body, extra = '') => `<div class="se-card ${extra}"${id ? ` data-setting="${id}" role="group" aria-labelledby="@${id}"` : ''}>${title}${body}</div>`;
  const heading = (id, key) => `<p class="ap-t-title-medium"${id ? ` id="@${id}"` : ''}>${t(key)}</p>`;
  const caps = (id, key) => `<p class="se-caps"${id ? ` id="@${id}"` : ''}><span aria-hidden="true">${esc(upper(lang, phone.t(key)))}</span><span class="se-spoken">${t(key)}</span></p>`;
  // The switch speaks the setting's name, not only the sentence beside it.
  const toggle = (id, key, name = null) => `<button type="button" class="ap-switch-row is-simple${name ? ' se-explained' : ''}" role="switch" data-act="set-${id.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)}" data-switch="${id}"${name ? ` aria-label="${t(name)}. ${t(key)}"` : ''}><span>${t(key)}</span><i class="ap-switch"></i></button>`;
  const radios = (id, items) => `<div role="radiogroup" aria-labelledby="@${id}" data-radios="${id}">${items.map(([value, key]) => `<button type="button" class="se-radio" role="radio" data-act="${id}-${value}" data-value="${value}"><i></i><span>${t(key)}</span></button>`).join('')}</div>`;
  const choices = (id, items) => `<div class="se-choices" data-choices="${id}">${items.map(([value, label]) => `<button type="button" class="ap-btn se-choice" data-act="${id}-${value}" data-value="${value}">${esc(label)}</button>`).join('')}</div>`;
  const link = (act, glyph, title, detail, ref = '') => `<button type="button" class="se-link" data-act="${act}"><span class="se-glyph" aria-hidden="true">${glyph}</span><span class="se-link-text"><b>${t(title)}</b><span${ref ? ` data-ref="${ref}"` : ''}>${detail ? t(detail) : ''}</span></span>${icon('chevron-right', 15)}</button>`;
  const tile = (value) => `<button type="button" class="se-theme" role="radio" data-act="theme-${value}" data-value="${value}" data-theme="${value === 'dark' ? 'dark' : 'light'}"><span class="se-theme-top" aria-hidden="true"><i class="se-swatch"></i><span class="se-lines"><i></i><i></i></span><i class="se-dot">${icon('check', 13)}</i></span><span class="se-theme-name ap-serif">${t(`settings_theme_${value}`)}</span></button>`;
  const seconds = (list) => list.map((n) => [n, `${n} s`]);
  const documents = `<div class="se-documents">${['terms', 'licenses'].map((id) => `<button type="button" class="ap-btn ap-text-btn" data-act="about-${id}" data-document="${id}">${t(`settings_${id}`)}</button>`).join('')}</div>`;
  const words = (...keys) => keys.map((key) => `<p>${t(key)}</p>`).join('');

  const pages = {
    home: () => link('settings-listening', icon('headphones', 20), PAGES.listening, '', 'listening')
      + link('settings-library', icon('folder', 20), PAGES.library, '', 'library')
      + link('settings-appearance', icon('settings', 20), PAGES.appearance, '', 'appearance')
      + link('settings-badges', icon('bookmark', 20), 'listen_settings_badges', '', 'badges')
      + link('settings-privacy', icon('lock', 20), PAGES.privacy, 'history_privacy_detail')
      + link('settings-help', icon('learn', 20), PAGES.help, '', 'help'),

    listening: () => card('speed', caps('speed', 'settings_default_speed'), `<p class="se-detail">${t('settings_default_speed_detail')}</p><p class="se-value" data-ref="speedNow"></p>
<div class="se-speed"><button type="button" class="ap-btn ap-circle" data-act="default-speed-down" data-ref="slower" aria-label="${t('root_decrease_speed')}">${icon('minus', 20)}</button><div class="ap-m3" data-act="default-speed-slider" data-ref="slider" aria-label="${t('settings_default_speed')}">${TRACK}</div><button type="button" class="ap-btn ap-circle" data-act="default-speed-up" data-ref="faster" aria-label="${t('root_increase_speed')}">${icon('plus', 20)}</button></div>
<p class="se-detail">${t('root_speed_range')}</p>${choices('speed', SPEED.presets.map((x) => [x, speedLabel(x, langTag(lang))]))}`)
      + card('back', caps('back', 'settings_skip_back'), `<p class="se-muted" data-ref="backNow"></p>${choices('back', seconds(SKIP_CHOICES))}`)
      + card('forward', caps('forward', 'settings_skip_forward'), `<p class="se-muted" data-ref="forwardNow"></p>${choices('forward', seconds(SKIP_CHOICES))}`)
      + card('seekUndo', caps('seekUndo', 'seek_return_setting'), toggle('seekUndo', 'seek_return_detail', 'seek_return_setting'))
      + card('gap', caps('gap', 'settings_chapter_gap'), `<p class="se-muted">${t('settings_chapter_gap_detail')}</p>${choices('gap', GAPS.map((n) => [n, n ? `${n} s` : phone.t('chapter_gap_none')]))}`)
      + card('rewind', caps('rewind', 'sleep_rewind'), toggle('rewind', 'sleep_rewind_info', 'sleep_rewind'))
      + card('next', caps('next', 'settings_auto_play_next'), toggle('next', 'settings_auto_play_next_detail', 'settings_auto_play_next'))
      + card('progress', heading('progress', 'waveform_setting_title'), `<p class="se-small">${t('waveform_setting_hint')}</p>${radios('progress', [['chapter', 'waveform_scope_chapter'], ['book', 'waveform_scope_book']])}`, 'is-plain'),

    library: () => link('settings-downloads', icon('download', 20), 'catalog_settings', '', 'downloads')
      + link('open-sources', icon('folder', 20), 'settings_folders', 'settings_folders_compact_detail')
      + link('open-shelves', icon('books', 20), 'settings_shelves', 'settings_shelves_compact_detail')
      + card('scan', heading('scan', 'scan_settings'), `${toggle('scan', 'scan_on_open')}<p class="se-small">${t('scan_auto_detail')}</p>`, 'is-plain')
      + card('start', heading('start', 'startup_screen_title'), `<p class="se-small">${t('startup_screen_hint')}</p>${radios('start', [['book', 'startup_last_book'], ['library', 'tab_library']])}`, 'is-plain'),

    appearance: () => `<div data-setting="language">${link('open-language-picker', 'A·文', 'settings_language', '', 'languageNow')}</div>
<div class="se-looks"><p class="se-caps ap-mono">${esc(upper(lang, phone.t('settings_visuals')))}</p>
<div data-setting="theme"><p class="se-sub" id="@theme">${t('settings_theme')}</p>
<div class="se-themes" role="radiogroup" aria-labelledby="@theme" data-radios="theme">${['dark', 'light', 'system'].map(tile).join('')}</div>
<p class="se-shade ap-mono" data-ref="shade" hidden>${t('settings_theme_system_action')}</p></div>
<div data-setting="accent"><p class="se-sub se-pair"><span id="@accent">${t('settings_accent_color')}</span><span class="se-accent-name" data-ref="accentName" aria-hidden="true"></span></p>
<div class="se-accents" role="radiogroup" aria-labelledby="@accent" data-radios="accent">${ACCENTS.map(([value, key]) => `<button type="button" class="ap-btn se-accent" role="radio" data-act="accent-${value}" data-value="${value}" data-accent="${value}" aria-label="${t(key)}"><i>${icon('check', 17)}</i></button>`).join('')}</div></div>
<div class="se-preview"><i class="se-preview-play" aria-hidden="true">${icon('play', 16)}</i><div><p class="ap-serif">${t('settings_visuals_preview')}</p><p>${t('settings_visuals_preview_detail')}</p></div><span class="se-bars" aria-hidden="true">${[8, 14, 20, 12, 16, 10, 18, 8].map((h) => `<i style="height:${h}px"></i>`).join('')}</span></div>
</div>`,

    privacy: () => card('', caps('', 'listen_privacy_device'), words('history_privacy_device', 'history_privacy_titles'), 'is-words')
      + card('', caps('', 'listen_privacy_network'), words('listen_privacy_local', 'history_privacy_update', 'history_privacy_online', 'catalog_sample_note'), 'is-words')
      + `<button type="button" class="ap-btn ap-outlined se-clear" data-act="clear-history">${t('history_clear')}</button>${documents}`,

    help: () => link('open-learn-app', '?', 'learn_app_title', 'learn_settings_detail')
      + card('', caps('', 'settings_about'), `<p class="se-version">Arlen ${VERSION}</p><p class="se-muted">${t('settings_about_detail')}</p>${documents}<p class="se-made">${t('settings_made_by')}</p>`),
  };
  return `<div class="se-scroll" data-scroll data-ref="scroll" data-page="${page}">
<div class="se-head"><button type="button" class="ap-btn ap-circle ap-plain" data-act="close-settings" data-ref="close" aria-label="${t('account_back')}">${icon('back', 20)}</button><p class="ap-t-headline-medium">${t(PAGES[page])}</p></div>
${pages[page]()}
</div>`;
}

/* Where Back leads, and the open page with its place. Folders, lessons, badges and downloads opened from here come back without
   knowing them, so they are remembered until another screen is shown (AppRoot.kt: libraryStateHolder). */
const visits = new WeakMap(); // phone → { from, page, tops: { page: scroll position } }
const WITHIN = ['settings', 'learn', 'sources', 'picker', 'folder-demo', 'story', 'catalog'];
function visitOf(phone) {
  if (!visits.has(phone)) {
    const visit = { from: null, page: 'home', tops: {} };
    visits.set(phone, visit);
    phone.on('screen', ({ name }) => { if (!WITHIN.includes(name)) Object.assign(visit, { from: null, page: 'home', tops: {} }); });
  }
  return visits.get(phone);
}

let count = 0; // for ids: many phones, one page

registerScreen('settings', {
  mount(el, phone, opts = {}) {
    const { t, lang } = phone;
    const tag = langTag(lang);
    const visit = visitOf(phone);
    if (opts.from) visit.from = opts.from;
    if (opts.page in PAGES) { if (opts.page !== visit.page) visit.tops[opts.page] = 0; visit.page = opts.page; }
    delete opts.page; // used up: drawn again in another language, the screen stays on the page it has

    let ui = {};
    let paint = () => {}; // brings the page on screen up to date
    let saved = null; // the speed that was set here and has come to rest
    let resting = 0;
    let timer = 0;
    let marked = null;
    const $ = (selector) => el.querySelector(selector);
    // Rows of choices split evenly when a language needs wider ones (PlaybackChoiceRows).
    let rows = [];
    const observer = new ResizeObserver(() => {
      for (const { box, labels } of rows) if (box.clientWidth) box.style.setProperty('--cols', balancedColumns(labels, box.clientWidth, 5, 7.6));
    });

    function unmark() { clearTimeout(timer); marked?.removeAttribute('data-marked'); marked = null; }
    const leavePage = () => { visit.tops[visit.page] = ui.scroll.scrollTop; };
    const leave = () => { phone.show(visit.from ?? 'library'); return true; }; // AppViewModel.closeSettings()
    /** Another page of this screen. The keyboard goes on from the way back, or, at home, from the card of the page it leaves. */
    function go(page, top = 0) {
      const had = el.contains(document.activeElement);
      const from = visit.page;
      leavePage();
      unmark();
      Object.assign(visit, { page });
      visit.tops[page] = top ?? visit.tops[page] ?? 0;
      build();
      if (had) ((page === 'home' && $(`[data-act="settings-${from}"]`)) || ui.close).focus({ preventScroll: true });
    }
    const back = () => { if (visit.page === 'home') return leave(); go('home', null); return true; };

    function sayWhenResting(value) {
      saved = null;
      clearTimeout(resting);
      resting = setTimeout(() => {
        saved = value;
        paint();
        announce({ text: t('listen_speed_saved', speedNumber(value, tag)), lang: phone.el.lang });
      }, SAVED_MS);
    }
    function chooseSpeed(value) { by.speed.set(value); sayWhenResting(by.speed.get()); paint(); }

    const wire = {
      home() {
        for (const page of ['listening', 'library', 'appearance', 'privacy', 'help']) onTap($(`[data-act="settings-${page}"]`), () => go(page));
        onTap($('[data-act="settings-badges"]'), () => {
          if (hooks.story) hooks.story.openStory(phone, 'settings', { back: { from: visit.from ?? 'library' } }); else phone.navigate('story', { page: 'settings', from: 'settings' });
        });
        return () => {
          setText(ui.listening, `${by.speed.text(t, by.speed.get(), lang)} · ${t('settings_skip_back')} ${by.back.get()} s`);
          setText(ui.library, `${t('settings_folders')} · ${downloadRule() ?? t('settings_shelves')}`);
          setText(ui.appearance, `${by.theme.text(t, by.theme.get())} · ${by.language.text(t, by.language.get())}`);
          setText(ui.badges, hooks.story?.settingsDetail(phone) ?? t('story_display_badges'));
          setText(ui.help, `${t('learn_app_title')} · ${VERSION}`);
        };
      },
      listening() {
        const step = (n) => chooseSpeed(by.speed.get() + n * SPEED.step);
        onTap(ui.slower, () => step(-1));
        onTap(ui.faster, () => step(1));
        const slider = createSlider(ui.slider, {
          min: SPEED.min, max: SPEED.max, step: SPEED.step, page: 0.25,
          value: () => by.speed.get(), set: chooseSpeed, text: (v) => speedLabel(v, tag), paint: trackPainter(ui.slider),
        });
        return () => {
          const speed = by.speed.get();
          const kept = saved !== null && Math.abs(saved - speed) < 0.001;
          setText(ui.speedNow, t(kept ? 'listen_speed_saved' : 'settings_current_speed', speedNumber(speed, tag)));
          setAttr(ui.speedNow, 'data-saved', kept);
          slider.update();
          setDisabled(ui.slower, speed <= SPEED.min + 0.001);
          setDisabled(ui.faster, speed >= SPEED.max - 0.001);
          setText(ui.backNow, t('settings_current_seconds', by.back.get()));
          setText(ui.forwardNow, t('settings_current_seconds', by.forward.get()));
        };
      },
      library() {
        onTap($('[data-act="settings-downloads"]'), () => { if (hooks.catalog) hooks.catalog.openDownloadSettings(phone); else phone.navigate('catalog', { from: 'settings' }); });
        onTap($('[data-act="open-sources"]'), () => phone.navigate('sources', { from: 'settings' }));
        onTap($('[data-act="open-shelves"]'), () => phone.openSheet('shelf-switcher'));
        return () => setText(ui.downloads, downloadRule() ?? t('ux_player_downloads_detail'));
      },
      appearance() {
        onTap($('[data-act="open-language-picker"]'), () => phone.openSheet('settings-language'));
        return () => {
          setAttr($('[data-act="theme-system"]'), 'data-theme', media.matches ? 'dark' : 'light');
          ui.shade.hidden = by.theme.get() !== 'system';
          setText(ui.accentName, upper(lang, by.accent.text(t, by.accent.get())));
          setText(ui.languageNow, t('settings_language_selected', by.language.text(t, by.language.get())));
        };
      },
      privacy() {
        onTap($('[data-act="clear-history"]'), async () => { const { openClearHistory } = await import('./stats.js'); openClearHistory(phone); });
        return () => {};
      },
      help() {
        onTap($('[data-act="open-learn-app"]'), () => phone.navigate('learn', { from: 'settings' }));
        return () => {};
      },
    };
    const downloadRule = () => { const rule = hooks.catalog?.networkRule(phone); return rule ? t(`ux_net_rule_${rule}`) : null; };

    function build() {
      ui = render(el, markup(visit.page, phone).replaceAll('="@', `="se${++count}-`));
      onTap(ui.close, back);
      for (const b of el.querySelectorAll('[data-document]')) onTap(b, () => phone.openSheet('settings-document', { id: b.dataset.document }));
      const switches = [...el.querySelectorAll('[data-switch]')];
      for (const b of switches) onTap(b, () => by[b.dataset.switch].set(!by[b.dataset.switch].get()));
      const groups = [...el.querySelectorAll('[data-radios]')].map((box) => radioGroup(box, box.dataset.radios));
      rows = [...el.querySelectorAll('[data-choices]')].map((box) => {
        const buttons = [...box.children];
        const { choices: id } = box.dataset;
        for (const b of buttons) onTap(b, () => (id === 'speed' ? chooseSpeed : by[id].set)(Number(b.dataset.value)));
        return { box, buttons, id, labels: buttons.map((b) => b.textContent) };
      });
      observer.disconnect();
      observer.observe(ui.scroll);
      const own = wire[visit.page]();
      paint = () => {
        for (const update of groups) update();
        for (const b of switches) setAttr(b, 'aria-checked', String(by[b.dataset.switch].get()));
        for (const { buttons, id } of rows) for (const b of buttons) setAttr(b, 'aria-pressed', String(Math.abs(Number(b.dataset.value) - by[id].get()) < 0.001));
        own();
      };
      paint();
      ui.scroll.scrollTop = visit.tops[visit.page] ?? 0;
    }
    build();
    const off = onSettings(() => paint());
    let gone = false;
    loadHooks().then(() => { if (!gone) paint(); });

    live.set(phone, {
      go,
      reveal(id, { focus = false, instant = false, mark = true } = {}) {
        if (visit.page !== by[id].page) go(by[id].page);
        const box = $(`[data-setting="${id}"]`);
        unmark();
        if (mark) {
          marked = box;
          void box.offsetWidth; // the same setting twice: the mark begins again
          box.setAttribute('data-marked', '');
          timer = setTimeout(unmark, MARK_MS);
        }
        const k = phone.scale;
        const a = box.getBoundingClientRect();
        const b = ui.scroll.getBoundingClientRect();
        const top = ui.scroll.scrollTop + (a.top - b.top - Math.max(12 * k, (b.height - a.height) / 2)) / k;
        ui.scroll.scrollTo({ top, behavior: instant || focus || reducedMotion() ? 'instant' : 'smooth' });
        if (focus) ['[role="radio"][tabindex="0"]', '[role="slider"]', '[aria-pressed="true"]', 'button'].reduce((found, s) => found ?? box.querySelector(s), null)?.focus({ preventScroll: true });
      },
    });
    return {
      unmount() {
        gone = true;
        off();
        unmark();
        clearTimeout(resting);
        observer.disconnect();
        leavePage();
      },
      back,
    };
  },
});

/** Settings on this phone, on that page, at its top. */
export function settingsPage(phone, page = 'home') {
  if (phone.screen === 'settings') live.get(phone)?.go(page); else phone.show('settings', { page });
}
export function revealSetting(phone, id, options) {
  phone.closeSheet();
  phone.show('settings');
  live.get(phone)?.reveal(id, options);
}

/* ---------- the two dialogs ---------- */

const plain = (text) => text.toLowerCase().normalize('NFD').replace(/\p{Mn}+/gu, '').replaceAll('ł', 'l');
const tagOf = (code) => APP_LANGUAGES.find((l) => l.code === code)?.tag ?? 'en';

registerSheet('settings-language', { // K/ui/LanguagePickerDialog.kt
  className: 'se-dialog se-languages',
  label: (phone) => phone.t('language_picker_title'),
  mount(el, phone) {
    const { t, lang } = phone;
    let names = null;
    try { names = new Intl.DisplayNames([tagOf(lang)], { type: 'language' }); } catch { /* the codes stand in */ }
    const local = (tag) => {
      const name = names?.of(tag) ?? tag;
      return name.charAt(0).toLocaleUpperCase(tagOf(lang)) + name.slice(1);
    };
    const { siteLang } = prefs.get(); // this page stands in for the phone's own language
    const options = [
      { code: null, title: t('language_system_default'), detail: t('language_system_current', APP_LANGUAGES.find((l) => l.code === siteLang).name) },
      ...APP_LANGUAGES.map(({ code, tag, name }) => {
        const other = local(tag);
        return { code, tag, title: name, detail: other.toLowerCase() === name.toLowerCase() ? tag : other, keys: [name, other, tag].map(plain) };
      }),
    ];
    const ui = render(el, `<p class="ap-t-title-large">${esc(t('language_picker_title'))}</p><p class="se-small">${esc(t('language_picker_detail'))}</p>
<label class="se-field"><input type="text" maxlength="40" autocomplete="off" autocapitalize="off" spellcheck="false" data-act="language-search" data-ref="search" placeholder=" "><span>${esc(t('language_picker_search'))}</span></label>
<p class="se-none" role="status" data-ref="none"></p>
<div class="se-languages-list" data-scroll data-ref="list" role="radiogroup" aria-label="${esc(t('language_picker_title'))}"></div>
<button type="button" class="ap-btn ap-text-btn se-dialog-end" data-act="language-cancel" data-ref="cancel">${esc(t('action_cancel'))}</button>`);
    const now = by.language.get();
    const rows = options.map((option) => {
      const row = document.createElement('button');
      row.type = 'button';
      row.className = 'se-radio';
      row.dataset.act = `language-${option.code ?? 'system'}`;
      row.setAttribute('role', 'radio');
      row.setAttribute('aria-checked', String(option.code === now));
      row.innerHTML = '<i></i><span><span></span><span></span></span>';
      const [title, detail] = row.lastElementChild.children;
      title.textContent = option.title;
      if (option.tag) title.lang = option.tag;
      detail.textContent = option.detail;
      onTap(row, async () => { await by.language.set(option.code); phone.closeSheet('settings-language'); });
      return { ...option, row };
    });
    function filter() {
      const query = plain(ui.search.value.trim());
      const [system, ...rest] = rows;
      const found = rest.filter(({ keys }) => keys.some((key) => key.includes(query)));
      setText(ui.none, found.length ? '' : t('search_result_count', 0));
      const shown = (query ? [...found, system] : [system, ...found]).map((x) => x.row);
      ui.list.replaceChildren(...shown);
      ui.list.scrollTop = 0;
      const first = shown.find((row) => row.getAttribute('aria-checked') === 'true') ?? shown[0];
      for (const row of shown) row.tabIndex = row === first ? 0 : -1;
    }
    filter();
    ui.search.addEventListener('input', filter);
    // Arrows only move here and Enter chooses: choosing closes the dialog and draws the app again.
    ui.list.addEventListener('keydown', (event) => {
      const shown = [...ui.list.children];
      const i = shown.indexOf(event.target);
      const next = { ArrowDown: shown[(i + 1) % shown.length], ArrowUp: shown.at(i - 1), Home: shown[0], End: shown.at(-1) }[event.key];
      if (i < 0 || !next) return;
      event.preventDefault();
      for (const row of shown) row.tabIndex = row === next ? 0 : -1;
      next.focus({ preventScroll: true });
    });
    onTap(ui.cancel, () => phone.closeSheet('settings-language'));
    return {};
  },
});

registerSheet('settings-document', { // the two words under "Privacy" and "About": K/ui/FormDialog.kt
  className: 'se-dialog se-document',
  label: (phone) => phone.t('settings_about'),
  mount(el, phone, { id = 'terms' }) {
    const [title, ...text] = phone.t(`settings_${id}_document`).split('\n');
    const ui = render(el, `<p class="ap-t-title-large" data-ref="title"></p><p class="se-document-text" data-ref="text"></p><button type="button" class="ap-btn ap-text-btn" data-act="document-close" data-ref="close">${esc(phone.t('action_close'))}</button>`);
    ui.title.textContent = title;
    ui.text.textContent = text.join('\n') + (id === 'terms' ? `\n\n${phone.t('catalog_terms')}` : '');
    onTap(ui.close, () => phone.closeSheet('settings-document'));
    return {};
  },
});
