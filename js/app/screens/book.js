/**
 * The page of one book (BookDetailScreen.kt, BookPresentation.kt; docs/spec2/2-player.md, 1.7): the head, the buttons and three tabs.
 *   phone.show('book', { bookId?, from?, tab? })   without an id the book in the player; tab: 'chapters' | 'bookmarks' | 'about'
 * Also registers the sheet 'new-category'. Notes for others: docs/spec2/api-book.md.
 */
import './book.strings.js';
import { keyOf } from '../edition.js';
import {
  registerScreen, registerSheet, registerRehearsable, engine, icon, onTap, render, setAttr, setDisabled, setText, timeLabel, speedNumber, langTag, paintBackdrop, paintCover,
  announce, heartIcons, markLang, messageLine, tagLabel,
} from '../index.js';
import { ALL, cleanName, libraryFor, library, narratorOf, organizer, ORGANIZER_NAME_MAX } from '../library/store.js';
import { durationLabel, progressBar, radioGroup } from '../library/parts.js';
import { BOOKMARK_NAME_MAX, BOOK_LABEL_MAX } from '../engine.js';
import { mayPlay } from '../play.js';
import { newCategorySheet } from '../sheets/new-category.js';
import { queueFor } from './whatnext/queue.js';

let fieldId = 0;
const MESSAGE_MS = 7000; // the app's own times: a confirmation, and an error
const ERROR_MS = 12000;
const TABS = [['chapters', 'detail_chapters'], ['bookmarks', 'detail_tab_bookmarks'], ['about', 'detail_tab_about']];
const SOURCES = { lv: 'LibriVox', wl: 'Wolne Lektury' };

/* ---------- "Recording type": the listener's own choice for a book, else that of its shelf ---------- */

const KINDS = { books: 'story_book', courses: 'story_course', shows: 'story_show' };
const recordingTypes = (() => {
  const KEY = keyOf('arlen-site:book-kinds:v1');
  const clean = (raw) => Object.fromEntries(Object.entries(raw && typeof raw === 'object' ? raw : {}).filter(([, kind]) => Object.hasOwn(KINDS, kind)));
  let own = {}; // of the common library, saved
  let held = false;
  try { own = clean(JSON.parse(localStorage.getItem(KEY))); } catch { /* nothing stored, or not ours */ }
  let written = own;
  const save = () => { if (held || own === written) return; written = own; try { localStorage.setItem(KEY, JSON.stringify(own)); } catch { /* not remembered, still works */ } };
  const others = new WeakMap(); // a phone with a library of its own keeps them as long as that library lives
  const of = (lib) => (lib === library ? own : others.get(lib) ?? {});
  const listeners = new Set();
  const tell = () => { for (const fn of [...listeners]) fn(); };
  registerRehearsable({
    name: 'book-kinds', snapshot: () => own, restore(old) { if (old !== own) { own = old; tell(); } }, hold() { held = true; }, release() { held = false; save(); },
  });
  return {
    chosen: (lib, id) => of(lib)[id] ?? null,
    choose(lib, id, kind) {
      const { [id]: _, ...rest } = of(lib);
      const next = kind ? { ...rest, [id]: kind } : rest;
      if (lib === library) { own = next; save(); } else others.set(lib, next);
      tell();
    },
    inherited: (lib, book) => lib.shelvesOf(book.id).find((x) => x.on)?.shelf.kind ?? book.kind ?? 'books',
    subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); },
  };
})();

/* ---------- the way back ---------- */

const before = new WeakMap(); // phone → { bookId, from }: the player was opened from this page; when it leads back here, Back still goes to where the book was found
const PASSING = new Set(['cover-edit', 'covers', 'story']); // pages opened from here: never a place to go back to

const ownShelves = (phone, id) => libraryFor(phone).shelvesOf(id).filter((x) => x.on).map((x) => x.shelf);

const action = (act, ref, glyph, size, text) => `<button type="button" class="ap-btn ap-text-btn ap-with-icon" data-act="${act}" data-ref="${ref}">${glyph ? icon(glyph, size) : ''}${text}</button>`;
const markup = (t) => `
<div class="ap-bd" data-scroll data-ref="page">
  <div class="ap-bd-bar">
    <button type="button" class="ap-btn ap-circle ap-plain" data-act="back" data-ref="back">${icon('back', 20)}</button>
    <div class="ap-bd-medal"><div data-ref="medal"></div></div>
    <button type="button" class="ap-btn ap-circle ap-plain" data-act="shelves" data-ref="shelves" aria-label="${t('catalog_shelves')}">${icon('books', 20)}</button>
    <button type="button" class="ap-btn ap-circle ap-plain ap-heart" data-act="favorite" data-ref="heart" aria-label="${t('detail_favorite')}">${heartIcons(20)}</button>
    <button type="button" class="ap-btn ap-circle ap-plain" data-act="share" data-ref="share" aria-label="${t('stats_share')}">${icon('share', 20)}</button>
  </div>
  <div class="ap-bd-hero" data-ref="hero">
    <button type="button" class="ap-bd-open" data-act="open-about" data-ref="open" aria-label="${t('detail_tab_about')}"></button>
    <div class="ap-bd-jacket"><div class="ap-bd-art" data-ref="cover" aria-hidden="true"></div>
      <button type="button" class="ap-btn ap-bd-pencil" data-act="edit-cover" data-ref="pencil" aria-label="${t('cover_edit')}"><i>${icon('edit', 16)}</i></button></div>
    <div class="ap-bd-words">
      <p class="ap-bd-title ap-serif" data-ref="title"></p>
      <p class="ap-bd-author" data-ref="author"></p>
      <p class="ap-bd-reader" data-ref="reader"></p>
      <p class="ap-bd-facts"><span data-ref="length"></span><span data-ref="count" role="img">${icon('list', 15)}<b></b></span></p>
      <button type="button" class="ap-btn ap-text-btn ap-bd-player" data-act="open-player" data-ref="player" hidden>${t('learn_l5_action')}${icon('chevron-right', 16)}</button>
    </div>
  </div>
  <div class="ap-bd-heard"><p><span data-ref="status"></span><span data-ref="left"></span></p><div data-ref="bar"></div></div>
  <div class="ap-bd-buttons">
    <button type="button" class="ap-btn ap-filled ap-bd-play" data-act="play" data-ref="play">${icon('play', 18)}${icon('pause', 18)}<span data-ref="playLabel"></span></button>
    <p class="ap-bd-place" tabindex="-1" data-ref="place" hidden></p>
    <button type="button" class="ap-btn ap-outlined ap-bd-queue" data-act="add-queue" data-ref="queue">${t('ux_player_queue_add')}</button>
    <div class="ap-bd-repair" data-ref="repair" hidden><p>${t('message_undo_source_before_playback')}</p><button type="button" class="ap-btn ap-text-btn" data-act="queue-undo-source" data-ref="undo">${t('action_undo')}</button></div>
    <i data-tip-place="t8"></i>
  </div>
  <i class="ap-bd-top" data-ref="top"></i>
  <div class="ap-bd-tabs" role="tablist" data-ref="tabs">${TABS.map(([id, key]) => `<button type="button" role="tab" data-act="tab-${id}" data-tab="${id}">${t(key)}</button>`).join('')}</div>
  <div class="ap-bd-panel" role="tabpanel" data-ref="chapters">
    <p class="ap-bd-made" data-ref="made"></p>
    <button type="button" class="ap-btn ap-text-btn ap-with-icon ap-bd-earlier" data-act="earlier" data-ref="earlier">${icon('down', 16)}<span></span></button>
    <div role="list" data-ref="list"></div>
  </div>
  <div class="ap-bd-panel" role="tabpanel" data-ref="bookmarks">
    <p class="ap-bd-none" data-ref="noMarks">${t('detail_bookmarks_empty')}</p>
    <div role="list" data-ref="marks"></div>
  </div>
  <div class="ap-bd-panel ap-bd-about" role="tabpanel" data-ref="about">
    <p class="ap-t-title-large">${t('preview_description')}</p>
    <p class="ap-bd-full ap-serif" data-ref="fullTitle"></p>
    <p class="ap-bd-full-author" data-ref="fullAuthor"></p>
    <p class="ap-bd-fact" data-ref="genre"></p>
    <button type="button" class="ap-btn ap-text-btn" data-act="open-recording" data-ref="recording" hidden></button>
    <p class="ap-bd-fact" data-ref="narrator"></p>
    <div class="ap-bd-stack">${action('edit', 'edit', '', 0, t('action_edit'))}${action('edit-cover', 'editCover', 'edit', 17, t('cover_edit'))}</div>
    <hr><p class="ap-t-title-large">${t('preview_organize')}</p>
    <button type="button" class="ap-bd-link" data-act="recording-type" data-ref="type"><span><b class="ap-t-title-large">${t('story_kind')}</b><span data-ref="typeName"></span></span>${icon('chevron-right', 22)}</button>
    ${action('restart', 'restart', '', 0, t('story_restart'))}
    <i data-tip-place="t2"></i>
    <p class="ap-bd-eyebrow">${t('detail_organization')}</p>
    <p class="ap-bd-hint">${t('detail_tap_to_toggle')}</p>
    <div class="ap-bd-stack">${action('assign-shelves', 'assign', 'books', 18, t('catalog_shelves'))}${action('new-category', 'category', 'plus', 16, t('collections_new'))}</div>
    <p class="ap-bd-hint" data-ref="shelfHint">${t('catalog_shelf_hint')}</p>
    <div class="ap-bd-categories" data-ref="categories"></div>
    <div class="ap-bd-tags" data-ref="tags"></div>
    <div class="ap-bd-add">
      <div class="ap-field"><input type="text" maxlength="${ORGANIZER_NAME_MAX}" placeholder=" " autocomplete="off" enterkeyhint="done" data-act="tag-name" data-ref="input"><label data-ref="inputLabel">${t('detail_add_tag')}</label></div>
      <button type="button" class="ap-btn ap-outlined" data-act="add-tag" data-ref="add">${t('detail_add')}</button>
    </div>
    <div data-ref="files"><hr><p class="ap-t-title-large">${t('preview_files')}</p><p class="ap-bd-fact" data-ref="folder"></p></div>
  </div>
</div>`;

registerScreen('book', {
  mount(el, phone, opts) {
    const { t, lang } = phone;
    const id = (opts.bookId ??= engine.state.bookId);
    // Back returns to whichever screen opened this one; that one is still in place while we mount.
    opts.from ??= el.closest('.ap-stage')?.querySelector('.ap-view:not([data-screen="book"])')?.dataset.screen ?? 'library';
    if (PASSING.has(opts.from)) opts.from = 'library';
    if (opts.from === 'player' && before.get(phone)?.bookId === id) opts.from = before.get(phone).from;
    before.delete(phone);
    const lib = libraryFor(phone); // chapter 2's phone has its own
    const leave = () => (opts.from === 'player' ? phone.show('player') : phone.navigate(opts.from));
    const backLabel = t(opts.from === 'library' ? 'detail_back_library' : 'account_back');
    const here = () => (lib.has(id) ? lib.bookOf(id) : null);

    /** The book has gone with its folder, or its download was deleted elsewhere. */
    function missing() {
      const ui = render(el, `<div class="ap-bd-missing" data-scroll><p class="ap-t-headline-medium">${t('detail_missing_title')}</p><p>${t('detail_missing_detail')}</p>
<button type="button" class="ap-btn ap-filled" data-act="back" data-ref="back"></button></div>`);
      setText(ui.back, backLabel);
      onTap(ui.back, leave);
    }
    const book = here();
    if (!book) { missing(); return { back() { leave(); return true; } }; }

    const ui = render(el, markup(t));
    ui.page.dataset.book = id; // which book is drawn, for the tips and for the badges' way back
    const queue = queueFor(lib);
    const line = messageLine(phone);
    line.el.removeAttribute('role'); // every message is said by whoever posts it
    el.append(line.el);
    let gone = false;
    const sheet = (name, more) => phone.openSheet(name, { bookId: id, ...more });

    /* ---- messages: this page's own, the engine's and the queue's; the latest wins ---- */
    let timer = 0;
    let shown = null; // 'page' | 'engine' | 'queue'
    let fromEngine = null;
    let fromQueue = null;
    const quiet = (who) => { if (shown === who) { shown = null; line.clear(); } };
    function put(who, message) { clearTimeout(timer); shown = who; line.show(message); }
    function say(key, name, error = false) {
      const text = t(key, name);
      put('page', { text, error });
      announce({ text, lang });
      timer = setTimeout(() => quiet('page'), error ? ERROR_MS : MESSAGE_MS);
    }
    function hearEngine({ message }) {
      if (message === fromEngine) return;
      fromEngine = message;
      if (!message || (message.owner && message.owner !== phone)) { quiet('engine'); return; }
      const text = t(message.key, ...message.args.map((a) => (a?.time === undefined ? a : timeLabel(a.time))));
      put('engine', { text, error: message.error, onUndo: message.undo ? () => engine.undo(message.id) : null });
    }
    function hearQueue(message) {
      if (message === fromQueue) return;
      fromQueue = message;
      if (message) put('queue', { text: t(...message.text), error: message.error, onUndo: message.undo ? () => queue.undoRemove() : null }); else quiet('queue');
    }

    /* ---- playing from here opens the player, as in the app ---- */
    const showPlayer = () => { before.set(phone, { bookId: id, from: opts.from }); phone.show('player'); };
    function start(go) {
      if (!mayPlay(phone, id)) return; // its folder is on its way out: the engine says it, and hearEngine() draws it
      go();
      lib.played(id);
      showPlayer();
    }

    /* ---- the head ---- */
    let story = null; // js/app/story/hooks.js, when it is there
    let pill = null;
    import('../story/hooks.js').catch(() => null).then((hooks) => {
      if (!hooks || gone) return;
      story = hooks;
      pill = hooks.medalPill?.(ui.medal, phone, { bookId: id, from: opts.from });
    });
    setAttr(ui.back, 'aria-label', backLabel);
    onTap(ui.back, leave);
    onTap(ui.shelves, () => sheet('book-shelves'));
    onTap(ui.assign, () => sheet('book-shelves'));
    onTap(ui.share, () => phone.handOver('share'));
    onTap(ui.heart, () => {
      lib.toggleFavorite(id);
      say(here()?.favorite ? 'message_added_favorites' : 'message_removed_favorites');
    });
    const editCover = () => import('../covers/hooks.js').then((covers) => covers.openCoverEditor(phone, id, { from: opts.from, tab: opts.tab }), () => phone.note());
    onTap(ui.pencil, editCover);
    onTap(ui.editCover, editCover);
    onTap(ui.player, showPlayer);
    setText(ui.length, t('detail_chapter_length', durationLabel(t, book.duration)));
    setText(ui.count.lastElementChild, String(book.chapters.length));
    setAttr(ui.count, 'aria-label', t('player_chapters_count', book.chapters.length));
    ui.count.hidden = !book.chapters.length;
    const bar = progressBar();
    ui.bar.append(bar.el);

    let named = null;
    function drawNames(b) {
      if (b.title === named?.title && b.author === named.author) return;
      named = b;
      for (const node of [ui.title, ui.fullTitle]) { setText(node, b.title); markLang(node, b); }
      for (const node of [ui.author, ui.fullAuthor]) { setText(node, b.author || t('unknown_author')); markLang(node, b.author ? b : null); }
      paintCover(ui.cover, b);
      paintBackdrop(ui.hero, b, { place: 'page' });
    }

    /* ---- Play, and the queue ---- */
    onTap(ui.play, () => {
      if (engine.state.playing && loaded(engine.state)) engine.pause();
      else start(() => engine.selectBook(id, { play: true }));
    });
    onTap(ui.queue, () => {
      if (!queue.view().entries.length) { queue.add(id); return; }
      phone.openMenu(ui.queue, [
        { act: 'queue-play-next', label: t('ux_player_play_next'), onSelect: () => queue.playNext(id) },
        { act: 'queue-add-last', label: t('ux_player_queue_last'), onSelect: () => queue.add(id) },
      ]);
    });
    onTap(ui.undo, () => lib.undoRemoveFolder());
    function drawQueue() {
      const { books, message } = queue.view();
      const at = queue.placeOf(id);
      const going = lib.isLeaving(id);
      const focused = [ui.queue, ui.undo].includes(document.activeElement);
      ui.repair.hidden = !going;
      ui.place.hidden = !at;
      ui.queue.hidden = going || at > 0 || !books.some((b) => b.id === id);
      if (at) setText(ui.place, t('queue_position', at));
      if (focused && !phone.scripting) [ui.undo, ui.place, ui.queue].find((x) => x.getClientRects().length)?.focus({ preventScroll: true });
      hearQueue(message);
      for (const button of rows) setDisabled(button, going);
    }

    /* ---- tabs ---- */
    const tabs = [...ui.tabs.children];
    const place = `ap-bd-${fieldId++}`;
    for (const tab of tabs) {
      const panel = ui[tab.dataset.tab];
      panel.id = `${place}-${tab.dataset.tab}`;
      tab.id = `${panel.id}-tab`;
      setAttr(tab, 'aria-controls', panel.id);
      setAttr(panel, 'aria-labelledby', tab.id);
      onTap(tab, () => select(tab.dataset.tab));
    }
    ui.tabs.addEventListener('keydown', (event) => {
      const i = tabs.indexOf(event.target);
      const to = { ArrowRight: tabs[(i + 1) % tabs.length], ArrowLeft: tabs.at(i - 1), Home: tabs[0], End: tabs.at(-1) }[event.key];
      if (i < 0 || !to) return;
      event.preventDefault();
      to.focus({ preventScroll: true });
      to.click();
    });
    function markTabs() {
      for (const tab of tabs) {
        const on = tab.dataset.tab === opts.tab;
        setAttr(tab, 'aria-selected', String(on));
        tab.tabIndex = on ? 0 : -1;
        ui[tab.dataset.tab].hidden = !on;
      }
      ui.top.replaceChildren(document.createComment(opts.tab)); // a change of the tree: guide.js looks again whether its tip has a place
    }
    const isUp = () => ui.page.scrollTop >= ui.top.offsetTop - 1;
    const toTabs = () => { ui.page.scrollTop = ui.top.offsetTop; };
    /** The bar goes to the top when the page was scrolled past it, or when it stands in the lowest quarter. */
    function select(tab) {
      const rise = isUp() || ui.tabs.offsetTop + ui.tabs.offsetHeight - ui.page.scrollTop > ui.page.clientHeight * 0.75;
      if (tab === 'chapters') { firstChapter = Math.max(0, current); drawList(); }
      opts.tab = tab;
      markTabs();
      if (rise) toTabs();
    }
    onTap(ui.open, () => select('about'));

    /* ---- chapters ---- */
    ui.made.hidden = book.chapters.length > 0 && book.format === 'm4b';
    setText(ui.made, t(book.chapters.length ? 'detail_generated_chapters' : 'player_no_chapters'));
    let current = -1;
    let firstChapter = -1; // not decided yet
    const rows = book.chapters.map((chapter, i) => {
      const item = document.createElement('div');
      item.setAttribute('role', 'listitem');
      item.innerHTML = `<button type="button" class="ap-bd-row" data-act="chapter" data-chapter="${i + 1}"><span class="ap-bd-disc"><b>${i + 1}</b>${icon('rhythm', 17)}</span><span class="ap-bd-row-text"><span></span><span></span></span><span class="ap-bd-len">${timeLabel(chapter.end - chapter.start)}</span><span class="ap-bd-go">${icon('play', 16)}</span></button>`;
      const button = item.firstElementChild;
      const [title, starts] = button.children[1].children;
      title.textContent = chapter.title;
      markLang(title, book);
      starts.textContent = t('detail_chapter_starts_at', timeLabel(chapter.start));
      onTap(button, () => start(() => engine.playFrom(id, { chapter: i })));
      ui.list.append(item);
      return button;
    });
    const secondLine = (i) => rows[i].children[1].lastElementChild;
    /** The list begins at the current chapter; the ones before it wait behind "Earlier chapters". */
    function drawList() {
      const first = Math.max(0, Math.min(firstChapter, current));
      rows.forEach((button, i) => { button.parentElement.hidden = i < first; });
      ui.earlier.hidden = first === 0;
      setText(ui.earlier.lastElementChild, `${t('detail_earlier')} · ${first}`);
    }
    onTap(ui.earlier, () => {
      const up = isUp();
      const focused = ui.earlier.contains(document.activeElement);
      firstChapter = 0;
      drawList();
      if (up) toTabs();
      if (focused && !phone.scripting) rows[0].focus({ preventScroll: true });
    });
    function drawCurrent(b, active) {
      const next = b.position > 0 || active ? Math.max(0, book.chapters.findLastIndex((c) => c.start <= b.position + 1e-6)) : -1;
      if (next !== current || firstChapter < 0) {
        if (rows[current]) { setAttr(rows[current], 'aria-current', null); setText(secondLine(current), t('detail_chapter_starts_at', timeLabel(book.chapters[current].start))); }
        current = next;
        if (rows[current]) setAttr(rows[current], 'aria-current', 'true');
        if (firstChapter < 0) firstChapter = Math.max(0, current);
        drawList();
      }
      if (!rows[current]) return;
      const c = book.chapters[current];
      setText(secondLine(current), `${t('detail_current')} · ${current + 1} · ${timeLabel(Math.max(0, b.position - c.start))} / ${timeLabel(c.end - c.start)}`);
    }

    /* ---- bookmarks ---- */
    const markRows = new Map(); // id → { el, mark, editing }
    let marks = null;
    let marksFrom = null;
    const nameOf = (mark) => mark.label ?? t('bookmark_default_label', timeLabel(mark.position));
    function readRow(it) {
      it.editing = false;
      it.el.onkeydown = null;
      const name = nameOf(it.mark);
      const r = render(it.el, `
<button type="button" class="ap-bd-mark" data-act="bookmark-open" data-ref="open"><b data-ref="name"></b><span>${timeLabel(it.mark.position)}</span></button>
<div class="ap-bd-pair"><button type="button" class="ap-btn ap-text-btn" data-act="bookmark-rename" data-ref="rename">${t('collections_rename')}</button><button type="button" class="ap-btn ap-text-btn is-danger" data-act="bookmark-delete" data-ref="remove">${t('profile_delete')}</button></div>`);
      setText(r.name, name);
      setAttr(r.rename, 'aria-label', `${t('collections_rename')}: ${name}`);
      setAttr(r.remove, 'aria-label', `${t('profile_delete')}: ${name}`);
      onTap(r.open, () => start(() => engine.playFrom(id, { position: it.mark.position })));
      onTap(r.rename, () => editRow(it));
      onTap(r.remove, async () => {
        const yes = await phone.confirm({ title: t('confirm_delete_bookmark_title'), detail: t('confirm_delete_bookmark_detail'), confirmLabel: t('action_delete') });
        if (!yes || gone) return;
        const near = it.el.nextElementSibling ?? it.el.previousElementSibling;
        engine.removeBookmark(it.mark.id);
        if (!phone.scripting) (near?.querySelector('[data-act="bookmark-delete"]') ?? tabs[1]).focus({ preventScroll: true });
      });
    }
    function editRow(it) {
      for (const other of markRows.values()) if (other.editing) readRow(other);
      it.editing = true;
      const field = `ap-bd-${fieldId++}`;
      const r = render(it.el, `
<div class="ap-field"><input id="${field}" type="text" maxlength="${BOOKMARK_NAME_MAX}" autocomplete="off" enterkeyhint="done" data-act="bookmark-name" data-ref="input"><label for="${field}">${t('detail_bookmark_name')}</label></div>
<div class="ap-bd-pair"><button type="button" class="ap-btn ap-text-btn" data-act="bookmark-save" data-ref="save">${t('profile_save')}</button><button type="button" class="ap-btn ap-text-btn" data-act="bookmark-cancel" data-ref="cancel">${t('action_cancel')}</button></div>`);
      r.input.value = nameOf(it.mark);
      const done = () => { readRow(it); if (!phone.scripting) it.el.querySelector('[data-act="bookmark-rename"]').focus({ preventScroll: true }); };
      const save = () => {
        const name = r.input.value.trim();
        if (!name) return;
        if (name !== nameOf(it.mark)) engine.renameBookmark(it.mark.id, name);
        done();
      };
      r.input.addEventListener('input', () => setDisabled(r.save, !r.input.value.trim()));
      r.input.addEventListener('keydown', (event) => {
        if (event.key === 'Enter' && !event.isComposing) { event.preventDefault(); save(); }
      });
      it.el.onkeydown = (event) => { if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); done(); } };
      onTap(r.save, save);
      onTap(r.cancel, done);
      if (!phone.scripting) { r.input.focus({ preventScroll: true }); r.input.select(); }
    }
    function drawMarks(s) {
      const all = lib.marksOf(s.allBookmarks);
      if (all === marksFrom) return;
      marksFrom = all;
      const next = all.filter((m) => m.bookId === id).sort((a, b) => a.position - b.position);
      if (marks && next.length === marks.length && next.every((m, i) => m === marks[i])) return;
      marks = next;
      setText(tabs[1], t('detail_tab_bookmarks') + (marks.length ? ` ${marks.length}` : ''));
      ui.noMarks.hidden = marks.length > 0;
      for (const [key, it] of markRows) if (!marks.some((m) => m.id === key)) { it.el.remove(); markRows.delete(key); }
      marks.forEach((mark, i) => {
        let it = markRows.get(mark.id);
        if (!it) {
          it = { el: document.createElement('div'), mark };
          it.el.className = 'ap-bd-mark-row';
          it.el.dataset.bookmark = mark.id;
          it.el.setAttribute('role', 'listitem');
          markRows.set(mark.id, it);
          readRow(it);
        } else if (it.mark !== mark) { it.mark = mark; if (!it.editing) readRow(it); }
        if (ui.marks.children[i] !== it.el) ui.marks.insertBefore(it.el, ui.marks.children[i] ?? null);
      });
    }

    /* ---- about ---- */
    const narrator = narratorOf(book);
    const { folder, genre } = lib.detailsOf(book);
    setText(ui.reader, narrator ? t('book_read_by', narrator) : '');
    setText(ui.narrator, narrator ? t('narrated_by', narrator) : '');
    setText(ui.genre, genre ? `${t('ux_genre')} · ${genre}` : '');
    setText(ui.folder, folder ? `${t('ux_folder')} · ${folder}` : '');
    ui.files.hidden = !folder;
    if (book.downloaded) {
      import('../catalog/hooks.js').catch(() => null).then((catalog) => {
        if (gone || !catalog?.openRecording) return;
        const source = SOURCES[book.catalogId.split(':')[0]];
        setText(ui.recording, t('catalog_about') + (source ? ` · ${source}` : ''));
        ui.recording.hidden = false;
        onTap(ui.recording, () => catalog.openRecording(phone, book.catalogId, { bookId: id, from: opts.from, tab: 'about' }));
      });
    }
    /** BookDetailsEditor: two fields, and Save waits for a title. */
    onTap(ui.edit, async () => {
      const { title, author } = here();
      const field = (name, value) => ({ name, label: t(`sort_${name}`), value, max: BOOK_LABEL_MAX });
      const own = await phone.form({ title: t('action_edit'), confirmLabel: t('profile_save'), fields: [{ ...field('title', title), required: true }, field('author', author ?? '')] });
      if (!own || gone) return;
      const clean = (text) => text.trim().replace(/\s+/g, ' '); // cleanDisplayLabel
      engine.setBookDetails(id, { title: clean(own.title), author: clean(own.author) });
      const now = here();
      announce({ text: now.title, lang: now.lang }, ', ', { text: now.author || t('unknown_author'), lang: now.author ? now.lang : lang });
    });

    const inherited = () => `${t('story_inherit')} · ${t(KINDS[recordingTypes.inherited(lib, book)])}`;
    const drawType = () => { const own = recordingTypes.chosen(lib, id); setText(ui.typeName, own ? t(KINDS[own]) : inherited()); };
    onTap(ui.type, () => phone.dialog({
      label: t('story_kind'),
      build(box, close) {
        const kinds = [null, ...Object.keys(KINDS)];
        const r = render(box, `<p class="ap-t-headline-small">${t('story_kind')}</p><p class="ap-bd-note">${t('story_kind_note')}</p>
<div data-ref="all">${kinds.map((kind) => `<button type="button" class="ap-pick" data-act="type-${kind ?? 'auto'}"><i class="ap-ring"></i><span>${kind ? t(KINDS[kind]) : inherited()}</span></button>`).join('')}</div>
<div class="ap-dialog-actions"><button type="button" class="ap-btn ap-text-btn" data-act="dialog-cancel" data-ref="no">${t('action_cancel')}</button></div>`);
        const buttons = [...r.all.children];
        radioGroup(r.all, t('story_kind'))(buttons[kinds.indexOf(recordingTypes.chosen(lib, id))]);
        buttons.forEach((button, i) => onTap(button, () => { recordingTypes.choose(lib, id, kinds[i]); close(); }));
        onTap(r.no, () => close());
      },
    }));
    onTap(ui.restart, async () => {
      const isBook = (recordingTypes.chosen(lib, id) ?? recordingTypes.inherited(lib, book)) === 'books';
      const yes = await phone.dialog({
        label: t('story_restart'),
        build(box, close) {
          const r = render(box, `<p class="ap-t-headline-small">${t('story_restart')}</p><p class="ap-bd-ask" data-ref="ask"></p>${isBook ? `<p class="ap-bd-note">${t('story_reread_detail')}</p>` : ''}
<div class="ap-dialog-actions"><button type="button" class="ap-btn ap-text-btn" data-act="dialog-cancel" data-ref="no">${t('action_cancel')}</button><button type="button" class="ap-btn ap-text-btn" data-act="dialog-confirm" data-ref="yes">${t('story_start')}</button></div>`);
          const badges = isBook && story?.storyState?.(phone)?.shown;
          setText(r.ask, badges ? t('story_restart_note') : here().title);
          if (!badges) markLang(r.ask, book);
          onTap(r.no, () => close());
          onTap(r.yes, () => close(true));
        },
      });
      if (yes && !gone) start(() => engine.replay(id));
    });

    onTap(ui.category, () => sheet('new-category', { done: (name) => { if (!gone) say('message_category_created', name); } }));
    onTap(ui.add, () => {
      const name = cleanName(ui.input.value);
      const result = lib.addTag(id, name);
      ui.input.value = '';
      say({ added: 'message_tag_added', exists: 'message_tag_already_assigned', empty: 'message_tag_empty' }[result], name, result !== 'added');
    });
    ui.input.addEventListener('keydown', (event) => { if (event.key === 'Enter' && !event.isComposing) ui.add.click(); });
    ui.input.id = `ap-bd-${fieldId++}`;
    ui.inputLabel.htmlFor = ui.input.id;

    function tagChip(tag) {
      const chip = document.createElement('div');
      chip.className = 'ap-bd-tag';
      const r = render(chip, `<button type="button" class="ap-bd-tag-name" data-act="tag" data-ref="name"><span class="ap-clamp-2"></span></button><button type="button" class="ap-btn ap-bd-tag-x" data-act="tag-remove" data-ref="remove">${icon('close', 18)}</button>`);
      const label = tagLabel(tag); // the demo's tags follow the site's language
      setText(r.name.firstElementChild, `#${label}`);
      setAttr(r.remove, 'aria-label', t('detail_remove_tag', label));
      onTap(r.name, () => { // every book with this tag
        lib.selectShelf(ALL);
        lib.set({ tag });
        phone.show('library');
      });
      onTap(r.remove, async () => {
        const yes = await phone.confirm({ title: t('confirm_remove_tag_title', label), detail: t('confirm_remove_tag_detail'), confirmLabel: t('action_remove') });
        if (!yes || gone) return;
        const at = [...ui.tags.children].indexOf(chip);
        lib.removeTag(id, tag);
        say('message_tag_removed');
        if (!phone.scripting) (ui.tags.querySelectorAll('[data-act="tag-remove"]')[Math.max(0, at - 1)] ?? ui.add).focus({ preventScroll: true });
      });
      return chip;
    }
    function categoryChip(category) {
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.className = 'ap-btn ap-bd-category';
      chip.dataset.act = 'category';
      chip.dataset.id = category.id;
      chip.setAttribute('role', 'checkbox');
      const on = category.bookIds.includes(id);
      setAttr(chip, 'aria-checked', String(on));
      chip.innerHTML = '<i class="ap-box"></i><span></span>';
      chip.lastElementChild.textContent = category.name;
      onTap(chip, () => {
        organizer.toggleCategory(category.id, id);
        say(on ? 'message_removed_collection' : 'message_added_collection');
        if (!phone.scripting) ui.categories.querySelector(`[data-id="${category.id}"]`)?.focus({ preventScroll: true });
      });
      return chip;
    }
    let organized = '';
    function drawOrganizer() {
      const shelves = ownShelves(phone, id).map((shelf) => shelf.id);
      const categories = organizer.categories.filter((c) => shelves.includes(c.shelfId) && c.id !== organizer.removing?.id);
      const tags = lib.tagsOf(book);
      const now = JSON.stringify([shelves.length > 0, categories.map((c) => [c.id, c.name, c.bookIds.includes(id)]), tags.map(tagLabel)]);
      if (now === organized) return; // the library tells of every change, also of those that are not about this
      organized = now;
      ui.category.hidden = !shelves.length;
      ui.shelfHint.hidden = shelves.length > 0;
      ui.categories.replaceChildren(...categories.map(categoryChip));
      if (tags.length) ui.tags.replaceChildren(...tags.map(tagChip)); else ui.tags.textContent = t('detail_no_tags');
    }

    /* ---- everything that follows the clock ---- */
    /** On a phone with a library of its own a book nobody has played there is not "the one in the player". */
    const loaded = (s) => s.bookId === id && (!lib.state.heard || lib.state.heard.includes(id));
    function draw(s) {
      const b = here();
      if (!b) { stop(); missing(); return; }
      drawNames(b);
      const active = loaded(s);
      const playing = active && s.playing;
      const started = b.position > 0 && !b.completed;
      setText(ui.status, t(b.completed ? 'book_status_finished' : started ? 'detail_percent_complete' : 'book_status_not_started', b.percent));
      const left = Math.max(0, b.duration - b.position);
      setText(ui.left, !started ? '' : b.speed === 1 ? t('waveform_left_in_book', timeLabel(left)) : t('player_remaining_at_speed', timeLabel(left / b.speed), speedNumber(b.speed, langTag(lang))));
      bar.set(b.completed ? 1 : b.progress);
      setAttr(ui.play, 'data-playing', playing);
      ui.play.hidden = !playing && lib.isLeaving(id);
      setText(ui.playLabel, playing ? t('action_pause') : started ? `${t('detail_resume')} · ${timeLabel(b.position)}` : t('action_play'));
      setAttr(ui.heart, 'aria-pressed', String(Boolean(b.favorite)));
      ui.player.hidden = !active;
      ui.restart.hidden = !(b.position > 0 || b.completed) || lib.isLeaving(id);
      drawCurrent(b, active);
      drawMarks(s);
      hearEngine(s);
    }

    opts.tab = TABS.some(([x]) => x === opts.tab) ? opts.tab : 'chapters';
    markTabs();
    drawType();
    drawOrganizer();
    drawQueue();
    const offs = [
      organizer.subscribe(drawOrganizer), queue.subscribe(drawQueue), recordingTypes.subscribe(drawType),
      lib.subscribe(() => { if (!gone) draw(engine.state); if (!gone) { drawQueue(); drawOrganizer(); drawType(); } }),
    ];
    function stop() {
      if (gone) return;
      gone = true;
      for (const off of offs) off();
      clearTimeout(timer);
      pill?.destroy?.();
    }
    return {
      update(s) { if (!gone) draw(s); },
      back() { leave(); return true; },
      unmount: stop,
    };
  },
});

/** "New category" for one book: the shelves task's sheet. opts: { bookId, done(name) }. */
registerSheet('new-category', newCategorySheet);
