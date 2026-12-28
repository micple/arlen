/** Pieces shared by the library, the empty library, search and the shelf switcher. */
import { engine, icon, markLang, onTap, paintCover, render, setAttr, setText } from '../index.js';
import { mayPlay, refusalOn, togglePlay, watchRemovals } from '../play.js';
import { HOOKS } from '../registry-names.js';
import { libraryFor, narratorOf, organizer, shelfName } from './store.js';
import { prefs } from '../../site/prefs.js';

watchRemovals((phone) => {
  const lib = libraryFor(phone);
  return lib.state.leaving ? lib.goesWith(lib.state.leaving.name) : null;
});

const HOLD_MS = 500; // Android's long press

/** "7 h 12 min", as the app writes a book's length. */
export function durationLabel(t, seconds) {
  const minutes = Math.floor(seconds / 60);
  if (minutes < 1) return t('format_duration_seconds', Math.floor(seconds));
  return minutes >= 60 ? t('format_duration_hours_minutes', Math.floor(minutes / 60), minutes % 60) : t('format_duration_minutes', minutes);
}

export const authorOf = (t, book) => book.author || t('unknown_author');

/** A slot with the book's cover standing whole in it (paintCover). Its size comes from the styles; `size` and `ratio` of the old covers are not used any more. */
export function cover(book) {
  const el = document.createElement('span');
  el.className = 'lib-cover';
  el.setAttribute('aria-hidden', 'true');
  paintCover(el, book);
  return el;
}

/** How much of a book was heard: one round bar on a quiet rail. Returns { el, set(fraction) }. `is-thick`: 4 px instead of 3. */
export function progressBar(className = '') {
  const el = document.createElement('span');
  el.className = `ap-progress lib-progress ${className}`;
  el.setAttribute('aria-hidden', 'true');
  el.innerHTML = '<i></i>';
  let shown = -1;
  return {
    el,
    set(fraction) {
      const p = Math.round(Math.min(1, Math.max(0, fraction)) * 500) / 500; // below that nothing visible changes
      if (p === shown) return;
      shown = p;
      el.style.setProperty('--p', String(p));
      setAttr(el, 'data-full', p >= 1);
    },
  };
}

export const bookProgress = (book) => (book.completed ? 1 : book.progress);

/** Tap opens, a long press shows the whole title and author (the sheet 'book-preview'). */
export function bookPress(el, phone, open, bookId) {
  let timer = 0;
  let start = null;
  let held = false;
  const stop = () => { clearTimeout(timer); timer = 0; };
  el.addEventListener('pointerdown', (event) => {
    held = false;
    if (event.button > 0 || !event.isTrusted) return;
    start = [event.clientX, event.clientY];
    stop();
    timer = setTimeout(() => { held = true; phone.openSheet('book-preview', { bookId }); }, HOLD_MS);
  });
  el.addEventListener('pointermove', (event) => {
    if (timer && Math.hypot(event.clientX - start[0], event.clientY - start[1]) > 8) stop();
  });
  for (const type of ['pointerup', 'pointercancel', 'pointerleave']) el.addEventListener(type, stop);
  // The finger that held the book lifts over the preview's scrim: without this its click would close the preview at once.
  el.addEventListener('touchend', (event) => { if (held && event.cancelable) event.preventDefault(); });
  el.addEventListener('keydown', (event) => { // the keyboard's long press
    if (event.key !== 'ContextMenu' && !(event.shiftKey && event.key === 'F10')) return;
    event.preventDefault();
    phone.openSheet('book-preview', { bookId });
  });
  el.addEventListener('contextmenu', (event) => { if (event.pointerType === 'touch') event.preventDefault(); });
  onTap(el, () => { if (held) { held = false; return; } open(); });
}

/** A line of a card or a row. `book`: the text is the book's own, in the book's language. */
export function line(className, text, book) {
  const el = document.createElement('span');
  el.className = className;
  el.textContent = text;
  if (book) markLang(el, book);
  return el;
}
/** "Read by …" under the author, or null: nobody is named, or only the author (NarratorLine). */
export function readerLine(t, book, className) {
  const reader = narratorOf(book);
  if (!reader || (!book.downloaded && reader.toLowerCase() === String(book.author ?? '').toLowerCase())) return null;
  return line(`lib-reader ap-clamp-2 ${className}`, t('book_read_by', reader));
}

/** Is this book heard on this phone now? A phone with a library of its own knows only what was started there. */
export const isPlayingHere = (phone, id, s = engine.state) => s.playing && s.bookId === id && libraryFor(phone).view(s).mini;
/** The play button of a book in a list or on the Continue card: plays or pauses without opening anything. False when the app refuses. */
export function playBook(phone, id) {
  const lib = libraryFor(phone);
  if (engine.state.bookId === id) { if (!togglePlay(phone)) return false; } else {
    if (!mayPlay(phone, id)) return false;
    engine.selectBook(id, { play: true });
  }
  lib.played(id);
  return true;
}

/**
 * A book in a list, with its own play button (BookListRow). open(): the row was pressed; play(): the button, playBook() unless given.
 * tag: the beginning of the data-act names, 'book' → 'book', 'book-play'. Returns { el, update(book, playing) }.
 */
export function bookRow(phone, book, { open, play = () => playBook(phone, book.id), tag = 'book' }) {
  const { t } = phone;
  const el = document.createElement('div');
  el.className = 'lib-item';
  el.dataset.book = book.id;
  const ui = render(el, `<button type="button" class="lib-item-open" data-act="${tag}" data-ref="open"><span class="lib-item-text" data-ref="text"></span></button>
<button type="button" class="ap-btn ap-circle ap-plain is-soft lib-item-play" data-act="${tag}-play" data-ref="play">${icon('play', 19)}${icon('pause', 19)}</button>`);
  ui.open.dataset.book = book.id;
  ui.open.prepend(cover(book));
  const detail = line('', '');
  const about = line('lib-item-about', '');
  if (book.author) about.append(line('ap-clamp-2', book.author, book), line('', '\u00a0·\u00a0'));
  about.append(detail);
  const reader = readerLine(t, book, '');
  const bar = progressBar();
  ui.text.append(line('lib-item-title', book.title, book), about, ...(reader ? [reader] : []), bar.el);
  bookPress(ui.open, phone, open, book.id);
  onTap(ui.play, play);
  return {
    el,
    update(now, playing) {
      setText(detail, now.completed ? t('book_status_finished') : now.position > 0 ? `${now.percent}%` : durationLabel(t, now.duration));
      bar.el.hidden = !(now.position > 0 || now.completed);
      bar.set(bookProgress(now));
      setAttr(ui.play, 'data-playing', playing);
      setAttr(ui.play, 'aria-label', [t(playing ? 'action_pause' : now.position > 0 && !now.completed ? 'detail_resume' : 'action_play'), now.title, reader?.textContent].filter(Boolean).join(' · '));
      setAttr(ui.play, 'aria-disabled', !playing && libraryFor(phone).isLeaving(now.id) ? 'true' : null);
    },
  };
}

/** The way to every shelf (ShelfPill): "Shelves" with an arrow, then the open shelf and its number of books. `lib-pill is-prominent`: the library's own look. */
export const pillMarkup = `<button type="button" class="ap-btn lib-pill" data-act="shelf"><span class="lib-pill-word"><span></span>${icon('down', 15)}</span> <span class="lib-pill-name"><span></span><span></span></span></button>`;

/** Opens the shelf switcher, after `first()`. Returns mark(shelf, count): without a count, all of its books. */
export function wirePill(el, phone, first) {
  const [word, box] = el.children;
  const [name, number] = box.children;
  onTap(el, () => { first?.(); phone.openSheet('shelf-switcher'); });
  setAttr(el, 'aria-haspopup', 'dialog');
  setText(word.firstElementChild, phone.t('shelves_title'));
  return (shelf, count = shelf.bookIds.length) => {
    const text = shelfName(phone, shelf);
    const [before, after] = phone.t('ux_home_view_count', '\u0000', count).split('\u0000');
    setText(name, before + text);
    setText(number, after);
    setAttr(name, 'lang', shelf.nameKey ? null : prefs.get().siteLang); // the owner's own words
    // The app says "Choose shelf" for the press; the visible words come first so that speech input finds them.
    setAttr(el, 'aria-label', `${word.textContent} ${name.textContent}${number.textContent}, ${phone.t('shelves_choose')}`);
  };
}

/**
 * One of several, as Compose's selectableGroup says it: a radio group with one tab stop, and arrow
 * keys that choose. Returns mark(button) for the chosen one.
 */
export function radioGroup(box, label) {
  const all = [...box.children];
  box.setAttribute('role', 'radiogroup');
  if (label) box.setAttribute('aria-label', label);
  for (const button of all) button.setAttribute('role', 'radio');
  box.addEventListener('keydown', (event) => {
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[event.key];
    const i = all.indexOf(event.target);
    if (!step || i < 0) return;
    event.preventDefault();
    const next = all.at((i + step) % all.length);
    next.focus({ preventScroll: true });
    next.click();
  });
  return (chosen) => {
    for (const button of all) {
      setAttr(button, 'aria-checked', String(button === chosen));
      setAttr(button, 'tabindex', button === chosen ? '0' : '-1');
    }
  };
}

const TABS = [
  ['library', 'books', 'tab_library', 'library'],
  ['discover', 'compass', 'tab_discover', 'whatnext'],
  ['stats', 'stats', 'tab_stats', 'stats'],
  ['profile', 'profile', 'tab_profile', 'profile'],
];

/**
 * The mini-player and the four tabs (AppShell.kt), under every screen that has them. `active`: 'library' | 'discover' | 'stats' | 'profile'.
 * onLibraryTab: what the Library tab does when it is already the current one.
 * Returns (state, showMiniPlayer) => void, to be called from the screen's update().
 */
export function mountShell(el, phone, { active = 'library', onLibraryTab } = {}) {
  const { t } = phone;
  const ui = render(el, `
<p class="ap-refusal" data-ref="refusal"></p>
<div class="ap-mini" data-ref="mini" hidden>
  <button type="button" class="ap-mini-open" data-act="mini" data-ref="open"><span class="ap-mini-cover" data-ref="cover" aria-hidden="true"></span><span class="ap-mini-text"><span class="ap-ellipsis" data-ref="title"></span><span class="ap-ellipsis" data-ref="status"></span></span></button>
  <button type="button" class="ap-btn ap-play ap-play-48 ap-mini-play" data-act="mini-play" data-ref="play">${icon('play', 20)}${icon('pause', 20)}</button>
  <span class="ap-mini-line" aria-hidden="true"><i data-ref="line"></i></span>
</div>
<div class="ap-tabs" data-ref="tabs">${TABS.map(([id, glyph, key]) => `<button type="button" class="ap-tab" data-act="tab-${id}"${id === active ? ' aria-current="page"' : ''}>${icon(glyph, 24)}<span class="ap-ellipsis">${t(key)}</span></button>`).join('')}</div>`);
  onTap(ui.open, () => phone.show('player'));
  onTap(ui.play, () => togglePlay(phone));
  for (const [id, , , screen] of TABS) {
    onTap(el.querySelector(`[data-act="tab-${id}"]`), () => {
      if (id === active) { if (id === 'library') onLibraryTab?.(); return; }
      phone.navigate(screen);
    });
  }
  if (HOOKS.includes('story')) import('../story/hooks.js').then((story) => countBadges(el, phone, story), () => {});
  /* As in the app, one size for all four labels, decided by the longest. */
  const { tabs } = ui;
  const labels = [...tabs.querySelectorAll('.ap-ellipsis')];
  new ResizeObserver(() => {
    tabs.style.fontSize = '';
    const need = Math.max(...labels.map((label) => label.scrollWidth / (label.clientWidth || 1)));
    if (need > 1) tabs.style.fontSize = `${Math.max(9, Math.floor((parseFloat(getComputedStyle(tabs).fontSize) / need) * 4) / 4 - 0.25)}px`;
  }).observe(tabs);
  let book = null;
  let line = '';
  return (s, wanted) => {
    const refusal = refusalOn(phone, s);
    setText(ui.refusal, refusal ? t(refusal.key) : '');
    const shown = wanted && libraryFor(phone).view(s).mini; // a phone on which no book was opened yet has nothing in its player
    if (ui.mini.hidden === shown) {
      ui.mini.hidden = !shown;
      el.style.display = 'none'; // a new box, see replaceMoved: the tabs stay where they are
      void el.offsetHeight;
      el.style.display = '';
    }
    if (!shown) return;
    if (book !== s.book) {
      book = s.book;
      setText(ui.title, s.title);
      markLang(ui.title, s.book);
      paintCover(ui.cover, s.book);
    }
    setText(ui.status, s.completed ? t('book_status_finished') : authorOf(t, s));
    markLang(ui.status, s.completed || !s.author ? null : s.book);
    setAttr(ui.play, 'data-playing', s.playing);
    setAttr(ui.play, 'aria-label', t(s.playing ? 'action_pause' : 'action_play'));
    const next = `scaleX(${s.progress.toFixed(3)})`;
    if (next !== line) { line = next; ui.line.style.transform = next; }
  };
}

/** New badges are counted on the Stats tab. */
function countBadges(el, phone, story) {
  const count = story.storyState?.(phone)?.newCount ?? 0;
  const tab = el.querySelector('[data-act="tab-stats"]');
  if (!count || !tab) return;
  const mark = document.createElement('span');
  mark.className = 'ap-tab-count';
  mark.setAttribute('aria-hidden', 'true');
  mark.textContent = String(count);
  tab.prepend(mark);
  tab.setAttribute('aria-description', phone.t('story_new_badge_count', String(count)));
}

/**
 * Runs change(); whatever block then stands elsewhere, or has another size, gets a new box instead of
 * moving its old one, so a changed view replaces the previous one and is not a layout shift.
 * The nodes stay, and with them focus and listeners. `scroll` is the list they are in.
 */
export function replaceMoved(scroll, blocks, change) {
  const place = (el) => `${el.offsetLeft},${el.offsetTop},${el.offsetWidth},${el.offsetHeight}`;
  const before = blocks.map(place);
  change();
  const moved = blocks.filter((el, i) => !el.hidden && place(el) !== before[i]);
  if (!moved.length) return;
  const { scrollTop } = scroll;
  for (const el of moved) el.style.display = 'none';
  void scroll.offsetHeight; // the old boxes go
  for (const el of moved) el.style.display = '';
  scroll.scrollTop = scrollTop;
}

/** What the app says before Android's chooser opens (FolderPermissionPrimer): why, and in small print which files. Resolves to true for "Continue". */
export function explainFolder(phone) {
  const { t } = phone;
  const answer = phone.confirm({
    title: t('folder_permission_title'), detail: t('folder_permission_detail'),
    confirmLabel: t('action_continue'), cancelLabel: t('folder_permission_not_now'), danger: false,
  });
  const text = phone.el.querySelector('.ap-layer-dialog[data-state="open"] .ap-dialog-text');
  if (text) text.append(' ', Object.assign(document.createElement('span'), { className: 'lib-formats', textContent: t('folder_permission_formats') }));
  return answer;
}

/**
 * Android's folder chooser, after the app has explained what is about to be asked. `chosen(folder)` runs only when one
 * was allowed; `after()` once the library is back, whatever the visitor did.
 */
export async function askForFolder(phone, { chosen, after = () => {} }) {
  if (!await explainFolder(phone)) return;
  const back = () => { phone.show('library'); after(); };
  phone.closeSheet();
  const lib = libraryFor(phone);
  phone.show('picker', { onChoose(folder) { if (lib.overlaps(folder)) lib.tell('import_overlap'); else chosen(folder); back(); }, onBack: back });
}

/** Calls fn when the library, the visitor's tags or the site's language change. Returns a function that stops it. */
export function follow(lib, fn) {
  const offs = [lib.subscribe(fn), prefs.subscribe(fn), organizer.subscribe(() => fn())];
  return () => { for (const off of offs) off(); };
}

/** Columns of the book grid for a list this wide between its margins (GridCells.Adaptive(94.dp), gap 14). */
const GAP = 14;
const columnsIn = (width) => Math.max(1, Math.floor((width + GAP) / (94 + GAP)));
/**
 * Where the cover of book number `index` stands (or will stand) in a phone's book grid, in window
 * pixels, and where the list is cut off below it. Chapter 2 lands its flying covers there.
 * Assumes one line of title, author and reader above it, unless those rows are drawn already.
 */
export function coverPlace(phone, index) {
  const scroll = phone.el.querySelector('.lib-scroll');
  if (!scroll) return null;
  const k = phone.scale;
  const box = scroll.getBoundingClientRect();
  const width = scroll.clientWidth - 40;
  const columns = columnsIn(width);
  const w = (width - GAP * (columns - 1)) / columns;
  const h = w / 0.71;
  const row = Math.floor(index / columns);
  const drawn = scroll.querySelectorAll('.lib-tile')[row * columns];
  let top;
  if (drawn) top = drawn.getBoundingClientRect().top;
  else {
    const scan = scroll.querySelector('.lib-scan'); // gone by the time a book arrives
    const above = scroll.querySelector('.lib-head').getBoundingClientRect().bottom - (scan.hidden ? 0 : scan.offsetHeight + 3) * k;
    top = above + (16 + row * (h + 15 + 17 + 16 + 16 + 16)) * k;
  }
  return { left: box.left + (20 + (index % columns) * (w + GAP)) * k, top, w, h, k, floor: box.bottom };
}
