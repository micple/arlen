/**
 * The library (docs/spec2/1-library.md 1.7 and 1.8; what a script can press: docs/spec2/api-library.md).
 * phone.show('library')                               the shared library: one chosen shelf for every phone
 * phone.show('library', { shelfId, bookIds, layout }) a library of this phone's own
 * phone.show('library', { booksFirst: true })         from then on this phone opens with books in sight, see store.js
 * phone.show('library', { library })                  a store from js/app/library/store.js
 */
import '../library/strings.js';
import { keyOf } from '../edition.js';
import { announce, engine, hasScreen, heartIcons, icon, markLang, messageLine, onTap, paintBackdrop, registerScreen, render, setAttr, setText, tagLabel, timeLabel, upper } from '../index.js';
import { authorOf, bookPress, bookProgress, bookRow, cover, durationLabel, follow, isPlayingHere, line, mountShell, pillMarkup, playBook, progressBar, radioGroup, readerLine, replaceMoved, wirePill } from '../library/parts.js';
import { openSavedMenu, summaryOf } from '../library/filters.js';
import { ALL, DOWNLOADS, isBooksFirst, libraryFor, organizer, RECENT, shelfName, showBooksFirst } from '../library/store.js';

const PULL = 80;
const SLOP = 8; // the finger's drift Android ignores before it calls a movement a scroll
const STACKED = 30; // a title longer than this takes the whole width of the Continue card

/** The catalogue's part (contract, section 3), or null when it is not there. */
let catalogue = null;
const loadCatalogue = () => (catalogue ??= import('../catalog/hooks.js').catch(() => null));
/** It loads only when there can be something to show: the catalogue was opened on this page, or an earlier visit left something. The first page asks for nothing of it. */
function catalogueUsed(lib) {
  if (hasScreen('catalog') || lib.downloaded.length) return true;
  try { return localStorage.getItem(keyOf('arlen-site:catalog:v1')) !== null; } catch { return false; }
}

const circle = (act, glyph, label, { ref = '', title = false, edge = false, size = 20 } = {}) => `<button type="button" class="ap-btn ap-circle${edge ? '' : ' ap-plain'}" data-act="${act}"${ref && ` data-ref="${ref}"`} aria-label="${label}"${title ? ` title="${label}"` : ''}>${icon(glyph, size)}</button>`;

const markup = (t, upper) => `
<div class="lib">
  <div class="lib-window">
    <div class="lib-scroll" data-scroll data-ref="scroll">
      <div class="lib-head">
        <div class="lib-row" data-ref="top"><div class="ap-brand"><p class="ap-t-headline-medium">Arlen</p></div>${circle('search', 'search', t('library_find'))}${circle('refresh', 'refresh', t('scan_now'), { title: true })}</div>
        <div class="lib-shelf-row1" data-ref="row">${pillMarkup}
          <button type="button" class="ap-btn ap-text-btn ap-with-icon" data-act="downloads" data-ref="toDownloads" hidden>${icon('download', 18)}${t('catalog_downloaded')}</button>
          <button type="button" class="ap-btn ap-outlined ap-with-icon lib-add" data-act="add-books" data-ref="add">${icon('plus', 18)}${t('start_add')}</button>
        </div>
        <p class="lib-note" data-ref="count" hidden></p>
        <div class="lib-tip" data-ref="tip" hidden><div class="lib-tip-box"><div><p data-ref="tipCount"></p><p data-ref="tipText"></p><button type="button" class="ap-btn ap-text-btn" data-act="import-show-shelves">${t('preview_show_shelves')}${icon('chevron-right', 16)}</button></div>
          ${circle('import-close', 'close', t('action_close'), { size: 18 })}</div></div>
        <div class="lib-scan" data-ref="scan" hidden></div>
        <div class="lib-notice" data-ref="notice" hidden><div><p data-ref="noticeText"></p><button type="button" class="ap-btn ap-text-btn" data-act="import-show-shelves">${t('preview_show_shelves')}</button></div>
          ${circle('import-close', 'close', t('action_close'), { size: 18 })}</div>
        <div class="lib-tip-place" data-tip-place="library" data-ref="tipPlace"></div>
        <p class="lib-note is-ink" data-ref="checked" hidden></p>
        <div class="lib-leaving" data-ref="leaving" hidden><p><b data-ref="leavingText"></b><span>${t('source_undo_detail')}</span></p><button type="button" class="ap-btn ap-outlined" data-act="undo-remove-folder">${t('action_undo')}</button></div>
        ${[['undo', 'undo-shelf'], ['undoFolder', 'undo-detach'], ['undoCategory', 'undo-category']].map(([ref, press]) => `<div class="lib-undo" data-ref="${ref}" hidden><span data-ref="${ref}Text"></span><button type="button" class="ap-btn ap-text-btn" data-act="${press}">${upper(t('action_undo'))}</button></div>`).join('')}
        <div class="lib-downloads" data-ref="downloads"></div>
        <div data-ref="continue" hidden></div>
        <div class="lib-tip-place" data-tip-place="continue"></div>
        <button type="button" class="ap-btn ap-text-btn ap-with-icon lib-started" data-act="all-started" data-ref="started" aria-haspopup="dialog" hidden>${icon('list', 18)}<span data-ref="startedText"></span></button>
        <div class="lib-quick" data-ref="quick"><div class="lib-chips">
          <button type="button" class="ap-btn ap-filter" data-act="all" data-ref="all"><span>${t('filter_all')}</span></button>
          <button type="button" class="ap-btn ap-filter" data-act="recent" data-ref="recent"><span>${t('shelf_recent_name')}</span></button>
          <button type="button" class="ap-btn ap-filter" data-act="favorites" data-ref="favorites"><span><i class="lib-heart">${heartIcons(15)}</i>${t('learn_recipe_favorites_name')}</span></button>
        </div>${circle('filters', 'filter', t('library_filters'), { ref: 'filters', edge: true })}</div>
        <p class="lib-note" data-ref="order" hidden>${t('recent_listening_order')}</p>
        <div class="lib-summary" data-ref="summary" hidden>
          <button type="button" data-act="edit-filters"><span class="ap-clamp-2 lib-summary-view" data-ref="summaryView"></span> <span class="ap-clamp-2" data-ref="summaryText"></span></button>
          ${circle('clear-filters', 'close', t('action_clear_filters'))}
        </div>
        <div class="lib-tools" data-ref="tools">
          <p class="ap-serif lib-on-shelf" data-ref="heading"></p>
          <button type="button" class="ap-btn ap-text-btn lib-saved" data-act="saved-filters" data-ref="views" aria-haspopup="menu" hidden></button>
          <button type="button" class="ap-btn ap-text-btn lib-saved" data-act="saved-view-save" data-ref="saveView" hidden>${t('saved_view_save')}</button>
          <div class="ap-layout" data-ref="layout">
            <button type="button" data-act="layout-grid" data-ref="grid" aria-label="${t('library_layout_grid')}" title="${t('library_layout_grid')}"><span>${icon('grid', 20)}</span></button>
            <button type="button" data-act="layout-list" data-ref="list" aria-label="${t('library_layout_list')}" title="${t('library_layout_list')}"><span>${icon('list', 20)}</span></button>
          </div>
        </div>
        <div data-ref="fresh" hidden></div>
      </div>
      <div class="lib-books" data-ref="books"></div>
      <div class="lib-empty" data-ref="empty" hidden></div>
      <div class="lib-outside" data-ref="outside" hidden><p data-ref="outsideText"></p><button type="button" class="ap-btn ap-text-btn" data-act="show-everywhere">${t('facets_show_all')}</button></div>
    </div>
    <i class="lib-pull" data-ref="pull" aria-hidden="true"><i></i></i>
    <div class="lib-bar" data-ref="bar" hidden><div class="lib-row">${pillMarkup}${circle('search', 'search', t('library_find'))}${circle('filters', 'filter', t('library_filters'), { ref: 'barFilters', edge: true })}</div></div>
  </div>
  <div data-ref="message"></div>
  <div data-ref="shell"></div>
</div>`;

registerScreen('library', {
  mount(el, phone, opts) {
    const { t } = phone;
    const lib = libraryFor(phone, opts);
    if (opts.booksFirst) showBooksFirst(phone);
    const ui = render(el, markup(t, (text) => upper(phone.lang, text)));
    const closeInfo = () => { if (lib.importInfo(engine.state)) lib.closeImportInfo(); };
    const [bigPill, barPill] = el.querySelectorAll('.lib-pill');
    bigPill.classList.add('is-prominent');
    const pills = [wirePill(bigPill, phone, () => { if (lib.importInfo(engine.state)?.tip) closeInfo(); }), wirePill(barPill, phone)];
    const act = (name, fn) => { for (const node of el.querySelectorAll(`[data-act="${name}"]`)) onTap(node, fn); };
    const toTop = () => ui.scroll.scrollTo({ top: 0, behavior: 'instant' });
    const calm = isBooksFirst(phone);
    let rested = 0;
    /** Where a shelf starts: at the top, or on a phone that shows books first, as far down as the first row of covers needs. */
    function rest() {
      const [first, ...more] = ui.books.children;
      let top = 0;
      if (calm && first && !ui.books.hidden) {
        const need = first.offsetTop + (first.querySelector('.lib-cover')?.offsetHeight ?? 0) - ui.scroll.clientHeight;
        // It stops above a whole row of the header, never in the middle of one.
        const stops = [ui.top, ui.row, ui.quick, ui.tools, first].map((el) => el.offsetTop - 8);
        const all = more.at(-1) ?? first;
        const most = ui.scroll.scrollHeight - ui.scroll.clientHeight; // a short shelf does not reach every stop
        if (all.offsetTop + all.offsetHeight > ui.scroll.clientHeight) top = stops.find((y) => y >= need && y <= most) ?? stops.findLast((y) => y <= most) ?? 0;
      }
      ui.scroll.scrollTo({ top, behavior: 'instant' });
      rested = ui.scroll.scrollTop;
    }
    const markLayout = radioGroup(ui.layout, `${t('library_layout_grid')} / ${t('library_layout_list')}`);
    const message = messageLine(phone);
    message.el.removeAttribute('role'); // store.js reads its messages out itself
    ui.message.replaceWith(message.el);
    const shell = mountShell(ui.shell, phone, { onLibraryTab: toTop });
    const open = (id) => phone.navigate('book', { bookId: id, from: 'library' });

    act('search', () => { lib.set({ everywhere: false }); phone.show('search', { from: 'library' }); });
    const again = () => { asked = true; lib.check(); };
    act('refresh', again);
    act('add-books', () => { const shelf = lib.activeShelf(engine.state); phone.openSheet('add-books', { shelfId: shelf.system ? null : shelf.id }); });
    act('downloads', async () => (await loadCatalogue())?.openDownloads(phone));
    act('import-show-shelves', () => { closeInfo(); phone.openSheet('shelf-switcher'); });
    act('import-close', closeInfo);
    act('all-started', () => phone.openSheet('all-started', {}));
    const filters = () => phone.openSheet('filters', { applied: () => rest() });
    act('filters', filters);
    act('edit-filters', filters);
    act('saved-filters', () => openSavedMenu(phone, lib, ui.views));
    act('saved-view-save', () => phone.openSheet('saved-view', {}));
    act('show-everywhere', () => { lib.filters.showInAllBooks(); announce({ text: ui.count.textContent, lang: phone.el.lang }); });
    act('all', () => { if (ui.all.getAttribute('aria-pressed') !== 'true') lib.filters.clear(); });
    act('recent', () => lib.filters.toggle('listened'));
    act('favorites', () => lib.filters.toggle('favorites'));
    act('undo-shelf', () => lib.undoDelete());
    act('undo-detach', () => lib.undoDetach());
    act('undo-remove-folder', () => lib.undoRemoveFolder());
    act('undo-category', () => {
      const { name } = organizer.removing ?? {};
      organizer.undoRemoveCategory();
      if (name) lib.tell('message_kept_named', name);
    });
    act('clear-filters', () => lib.filters.clear());
    act('layout-grid', () => lib.set({ layout: 'grid' }));
    act('layout-list', () => lib.set({ layout: 'list' }));

    /* ---- downloads: the catalogue draws them, the library gives the place ---- */
    let hooks = null;
    let loads = null;
    let gone = false;
    const drawDownloads = () => { ui.toDownloads.hidden = !hooks || !(hooks.downloadsState?.(phone)?.any || lib.downloaded.length); };
    let wanted = false;
    function wantDownloads() {
      if (wanted || !catalogueUsed(lib)) return;
      wanted = true;
      loadCatalogue().then((found) => {
        if (gone || !found) return;
        hooks = found;
        loads = hooks.libraryDownloads?.(ui.downloads, phone) ?? null;
        drawDownloads();
      });
    }
    ui.downloads.addEventListener('catalog:downloads', drawDownloads);

    /* Pulling the list down with a finger does what the round arrow does (Material's PullToRefreshBox: half the finger's way,
       80 dp to let go at). A finger that is scrolling the page past this phone goes on scrolling it: the pull waits until the
       phone itself has been used, and forgets that when the page moves. */
    let asked = false; // the check was asked for on this screen
    let used = false;
    let pull = null; // { x, y, by }
    const pullTo = (y) => { ui.pull.style.transform = `translateY(${y}px)`; ui.pull.style.setProperty('--turn', `${Math.round(y * 3)}deg`); };
    const settlePull = () => { ui.pull.toggleAttribute('data-on', Boolean(asked && lib.state.scan)); pullTo(asked && lib.state.scan ? PULL : 0); };
    ui.scroll.addEventListener('touchstart', ({ touches: [a, b] }) => { pull = used && !b && ui.scroll.scrollTop <= 0 && !lib.state.scan ? { x: a.clientX, y: a.clientY, by: 0 } : null; }, { passive: true });
    ui.scroll.addEventListener('touchmove', (event) => {
      if (!pull) return;
      const [a] = event.touches;
      const down = (a.clientY - pull.y) / phone.scale;
      if (!pull.by && (down <= 0 || Math.abs(a.clientX - pull.x) > Math.abs(a.clientY - pull.y))) { pull = null; return; }
      if (event.cancelable) event.preventDefault();
      pull.by = Math.max(0.1, down * 0.5);
      ui.pull.setAttribute('data-held', '');
      pullTo(Math.min(pull.by, PULL + (pull.by - PULL) * 0.25));
    }, { passive: false });
    const letGo = (event) => {
      used = true;
      if (!pull) return;
      const far = event.type === 'touchend' && pull.by >= PULL;
      pull = null;
      ui.pull.removeAttribute('data-held');
      if (far) again(); else settlePull();
    };
    ui.scroll.addEventListener('touchend', letGo);
    ui.scroll.addEventListener('touchcancel', letGo);
    const pageMoved = (event) => { if (event.target === document) used = false; };
    addEventListener('scroll', pageMoved, { passive: true });

    /* The short bar appears when you scroll back up and the quick filters are above the window, as in the app. */
    let y = 0;
    let turned = 0;
    let returning = false;
    ui.scroll.addEventListener('scroll', () => {
      const now = Math.max(0, ui.scroll.scrollTop);
      const up = now < y;
      turned = up === returning ? 0 : turned + Math.abs(now - y);
      if (turned >= SLOP) { returning = up; turned = 0; }
      y = now;
      const show = returning && now > ui.quick.offsetTop;
      if (ui.bar.hidden === show) {
        if (!show && ui.bar.contains(document.activeElement)) ui.top.querySelector('button').focus({ preventScroll: true });
        ui.bar.hidden = !show;
      }
      drawShell();
    }, { passive: true });

    /* ---- pieces that are drawn again only when their content changes ---- */

    const drawn = {};
    const named = (book) => JSON.stringify([book.id, book.title, book.author]); // a renamed book is drawn again
    const changed = (part, key) => (drawn[part] === key ? false : ((drawn[part] = key), true));

    /* The Continue card (ContinueListeningCard). Pressing it opens the book's page; its button plays here. */
    let card = null;
    function drawContinue(v, s) {
      const book = v.resume;
      ui.continue.hidden = !book;
      if (!book) { if (changed('continue', null)) { ui.continue.textContent = ''; card = null; } return; }
      const loaded = v.mini && s.bookId === book.id;
      const playing = loaded && s.playing;
      const wide = ui.scroll.clientWidth - 40;
      const stacked = book.title.length > STACKED || (wide > 0 && wide < 300);
      if (changed('continue', `${named(book)}|${stacked}`)) {
        const hadFocus = ui.continue.contains(document.activeElement) && document.activeElement.dataset.act;
        ui.continue.textContent = '';
        card = render(ui.continue, `<div class="lib-continue" data-ref="card"><button type="button" class="ap-btn lib-continue-open" data-act="continue" data-ref="open"></button>
<div class="lib-continue-text" data-ref="text"><p class="lib-continue-label" data-ref="label">${icon('rhythm', 17)}<span data-ref="state"></span></p><p class="ap-serif lib-continue-title" data-ref="title"></p></div></div>`);
        card.card.toggleAttribute('data-stacked', stacked);
        paintBackdrop(card.card, book, { place: 'card', stacked });
        setText(card.title, book.title);
        markLang(card.title, book);
        if (book.author) card.text.append(line('ap-ellipsis lib-continue-author', book.author, book));
        const reader = readerLine(t, book, 'lib-continue-reader');
        if (reader) card.text.append(reader);
        if (stacked) { card.label.prepend(cover(book)); card.left = line('lib-continue-left', ''); card.text.append(card.left); } else card.open.after(cover(book));
        setAttr(card.open, 'aria-label', [book.title, book.author, reader?.textContent].filter(Boolean).join(' · '));
        const buttons = document.createElement('div');
        buttons.className = 'lib-continue-buttons';
        buttons.innerHTML = `<button type="button" class="ap-btn ap-filled" data-act="continue-play">${icon('play', 17)}${icon('pause', 17)}<span></span></button><button type="button" class="ap-btn ap-circle is-surface" data-act="continue-player" aria-label="${t('learn_l5_action')}">${icon('rhythm', 20)}</button>`;
        [card.play, card.player] = buttons.children;
        card.text.append(buttons);
        bookPress(card.open, phone, () => open(book.id), book.id);
        onTap(card.play, () => playBook(phone, book.id));
        onTap(card.player, () => phone.show('player'));
        if (hadFocus && !phone.scripting) (card.card.querySelector(`[data-act="${hadFocus}"]:not([hidden])`) ?? card.play).focus({ preventScroll: true });
      }
      setText(card.state, t(v.mini && !loaded && !v.loadedHere ? 'queue_shelf_now' : { courses: 'library_continue_course', shows: 'library_continue_show' }[v.shelf.kind] ?? (playing ? 'player_playing' : 'library_continue_listening')));
      if (card.left) setText(card.left, t('library_time_left', timeLabel(book.duration - book.position)));
      setText(card.play.lastElementChild, playing ? t('action_pause') : `${t('detail_resume')} · ${book.percent}%`);
      setAttr(card.play, 'data-playing', playing);
      card.player.hidden = !loaded;
    }

    /* While the button of the loaded book is wholly in sight, the mini-player would only repeat it. */
    let last = null; // what the shell was given
    function buttonSeen(v, s) {
      if (!card || v.resume?.id !== s.bookId || ui.continue.hidden) return false;
      let top = 0;
      for (let at = card.play; at && at !== ui.scroll; at = at.offsetParent) top += at.offsetTop;
      const { scrollTop, clientHeight } = ui.scroll;
      return top >= scrollTop - 1 && top + card.play.offsetHeight <= scrollTop + clientHeight + 1;
    }
    let lastView = null;
    function drawShell(force = false) {
      if (!lastView) return;
      const s = engine.state;
      const show = lastView.mini && !buttonSeen(lastView, s);
      if (force || show !== last) { last = show; shell(s, show); }
    }

    function drawFresh(books, canUndo, headOnly) {
      const ids = books.map((b) => b.id);
      ui.fresh.hidden = !ids.length && !canUndo;
      if (!changed('fresh', `${books.map(named)}|${canUndo}|${headOnly}`)) return;
      const hadFocus = ui.fresh.contains(document.activeElement);
      ui.fresh.textContent = '';
      if (ids.length) {
        const strip = render(ui.fresh, `<div class="lib-fresh-head"><p class="ap-eyebrow">${t('library_just_added', ids.length)}</p><button type="button" class="ap-btn ap-text-btn" data-act="hide-new" data-ref="hide">${t('library_hide_new')}</button></div>${headOnly ? '' : '<div class="lib-fresh" data-strip data-ref="row"></div>'}`);
        onTap(strip.hide, () => lib.hideJustAdded(ids));
        for (const book of headOnly ? [] : books) {
          const item = document.createElement('button');
          item.type = 'button';
          item.className = 'lib-fresh-book';
          item.dataset.act = 'new-book';
          item.dataset.book = book.id;
          const reader = readerLine(t, book, 'lib-fresh-reader');
          item.append(cover(book), line('ap-serif ap-clamp-2 lib-fresh-title', book.title, book), line('ap-ellipsis lib-fresh-author', authorOf(t, book), book.author && book), ...(reader ? [reader] : []));
          bookPress(item, phone, () => open(book.id), book.id);
          strip.row.append(item);
        }
      } else if (canUndo) {
        const undo = render(ui.fresh, `<button type="button" class="ap-btn ap-text-btn lib-started" data-act="undo-hide" data-ref="undo">${t('action_undo')}</button>`);
        onTap(undo.undo, () => lib.undoHide());
      }
      if (hadFocus && !phone.scripting) ui.fresh.querySelector('button')?.focus({ preventScroll: true });
    }

    const tiles = new Map(); // `${layout}:${named(book)}`; layout: 'grid' | 'list' | 'shows' → { el, update }
    function makeTile(book, layout) {
      if (layout === 'list') return bookRow(phone, book, { open: () => open(book.id) });
      const button = document.createElement('button');
      button.type = 'button';
      button.dataset.act = 'book';
      button.dataset.book = book.id;
      const bar = progressBar();
      const reader = readerLine(t, book, '');
      if (layout === 'shows') { // ShowBookRow.kt
        button.className = 'lib-show';
        const text = document.createElement('span');
        text.className = 'lib-show-text';
        const about = line('lib-show-about', '');
        if (book.author) about.append(line('ap-ellipsis', book.author, book), line('', '\u00a0· '));
        about.append(line('', durationLabel(t, book.duration)));
        text.append(line('ap-serif ap-clamp-2', book.title, book), about, bar.el);
        button.append(cover(book), text);
      } else {
        button.className = 'lib-tile';
        button.append(cover(book), bar.el, line('ap-clamp-2 lib-tile-title', book.title, book), line('ap-ellipsis lib-tile-author', book.author || durationLabel(t, book.duration), book.author && book), ...(reader ? [reader] : []));
      }
      bookPress(button, phone, () => open(book.id), book.id);
      return { el: button, update(now) { bar.el.toggleAttribute('data-none', !(now.position > 0 || now.completed)); bar.set(bookProgress(now)); } };
    }
    /** `fresh`: in the list, the one new book that stands first says so itself. */
    function drawBooks(books, layout, s, fresh) {
      setAttr(ui.books, 'data-layout', layout);
      ui.books.hidden = !books.length;
      const keep = new Set(books.map((b) => `${layout}:${named(b)}`));
      for (const [key, tile] of tiles) if (!keep.has(key)) { tile.el.remove(); tiles.delete(key); }
      books.forEach((book, i) => {
        const key = `${layout}:${named(book)}`;
        let tile = tiles.get(key);
        if (!tile) { tile = makeTile(book, layout); tiles.set(key, tile); }
        tile.update(book, layout === 'list' && isPlayingHere(phone, book.id, s));
        if (ui.books.children[i] !== tile.el) ui.books.insertBefore(tile.el, ui.books.children[i] ?? null);
      });
      const first = ui.books.firstElementChild;
      const old = ui.books.querySelector('.lib-new');
      if (old && (!fresh || old.parentNode !== first)) old.remove();
      if (fresh && first && !first.querySelector('.lib-new')) {
        const mark = document.createElement('div');
        mark.className = 'lib-new';
        mark.innerHTML = `<span>${t('sort_newest')}</span>${circle('hide-new', 'close', `${t('action_dismiss')} · ${t('sort_newest')}`, { size: 16 })}`;
        onTap(mark.lastElementChild, () => lib.hideJustAdded());
        first.prepend(mark);
      }
    }

    const newFolder = async () => {
      const back = () => phone.show('library');
      const picker = await import('./picker.js').catch(() => null);
      if (picker?.addOwnBooks) picker.addOwnBooks(phone, { onBack: back }); else phone.openSheet('add-books', { shelfId: null });
    };
    function drawEmpty(v) {
      const own = !v.shelf.system;
      const byHand = own && !v.total && Object.keys(v.shelf.picks ?? {}).length > 0;
      const kind = v.books.length ? '' : v.broken ? 'broken' : lib.state.scan ? '' : v.filters ? 'filtered' : v.shelf.id === RECENT ? 'recent' : own && (v.shelf.folders === 0 || byHand) ? 'folderless' : 'none';
      ui.empty.hidden = !kind;
      const name = shelfName(phone, v.shelf);
      if (!changed('empty', `${kind}|${name}|${byHand}|${kind === 'broken' && v.saved.id + v.saved.collectionName + JSON.stringify(v.missing)}`)) return kind;
      const button = (name_, look, key, glyph) => `<button type="button" class="ap-btn ${look}" data-act="${name_}">${glyph ? icon(glyph, 18) : ''}${t(key)}</button>`;
      ui.empty.dataset.kind = kind;
      ui.empty.innerHTML = {
        '': '',
        filtered: `<p class="ap-t-title-large">${t('filtered_empty_title')}</p><p>${t('filtered_empty_detail')}</p>${button('clear-empty', 'ap-outlined', 'action_clear_filters')}`,
        broken: `<p class="ap-t-title-medium">${t('saved_view_broken_title')}</p><p data-ref="gone"></p><p>${t('saved_view_broken_next')}</p><div>${button('saved-view-broken-drop', 'ap-text-btn', 'saved_view_broken_drop')}${button('saved-view-broken-delete', 'ap-text-btn', 'saved_view_delete')}</div><p class="ap-t-body-small">${t('saved_view_delete_detail')}</p>`,
        recent: `<p>${t('recent_listening_empty')}</p>${button('choose-shelf', 'ap-outlined', 'shelves_choose')}`,
        folderless: `${icon('books', 36)}<p class="ap-serif">${t('shelves_empty')}</p><p data-ref="into"></p>${button('find-free', 'ap-wide is-primary', 'catalog_find')}${button('add-folder', 'ap-wide', 'shelves_add_folder_action', 'folder')}${byHand ? `<p>${t('filtered_empty_detail')}</p>${button('show-all-books', 'ap-text-btn', 'shelf_main_name')}` : ''}`,
        none: `<p class="ap-t-title-large">${t('ux_scanui_none')}</p><p>${t('ux_scanui_none_hint')}</p>${button('try-folder', 'ap-wide is-primary is-tall', 'root_try_another_folder')}${button('watch-guide', 'ap-text-btn', 'ux_scanui_replay')}`,
      }[kind];
      const ref = (name_) => ui.empty.querySelector(`[data-ref="${name_}"]`);
      if (kind === 'broken') {
        const { id, collectionName } = v.saved;
        const { tags, collection } = v.missing;
        setText(ref('gone'), [tags.length && t('saved_view_broken_tags', tags.map((tag) => `#${tagLabel(tag)}`).join(', ')), collection && t('saved_view_broken_category', collectionName ?? '')].filter(Boolean).join(' '));
        ref('gone').hidden = !ref('gone').textContent;
        const [drop, remove] = ui.empty.querySelectorAll('button');
        onTap(drop, () => lib.filters.dropMissing(id));
        onTap(remove, () => lib.filters.remove(id));
        return kind;
      }
      if (ref('into')) setText(ref('into'), `${t('catalog_to_shelf')} · ${name}`);
      const presses = {
        'clear-empty': () => lib.filters.clear(), 'choose-shelf': () => phone.openSheet('shelf-switcher'), 'show-all-books': () => lib.selectShelf(ALL),
        'find-free': async () => { const found = await loadCatalogue(); if (found) found.openCatalog(phone, { shelfId: lib.activeShelf(engine.state).id }); else phone.note(); },
        'add-folder': () => phone.navigate('sources', { from: 'library' }), 'try-folder': newFolder, 'watch-guide': () => phone.navigate('folder-demo', { onBack: () => phone.show('library') }),
      };
      for (const press of ui.empty.querySelectorAll('button')) onTap(press, presses[press.dataset.act]);
      return kind;
    }

    function drawScan(f) {
      ui.scan.hidden = !f.scan;
      if (!changed('scan', f.scan ? `${f.scanStep}|${f.filesChecked}` : null)) return;
      if (!f.scan) { ui.scan.textContent = ''; return; }
      if (!ui.scan.firstChild) ui.scan.innerHTML = `<i class="ap-spinner" aria-hidden="true"></i><span><b></b><span class="lib-scan-files"></span><span>${t('root_scan_background')}</span></span>`;
      const [title, files] = ui.scan.lastElementChild.children;
      setText(title, t(f.scanStep === 'grouping' ? 'ux_scanui_grouping' : 'ux_scanui_searching'));
      setText(files, `${t('ux_scanui_checked')} · ${f.filesChecked ?? 0}`);
    }

    /* What the last import brought: the dark box that points at the pill, once, and after that a notice (1.8). */
    function drawInfo(info) {
      const tip = Boolean(info?.tip);
      ui.tip.hidden = !tip;
      ui.notice.hidden = !info || tip;
      bigPill.classList.toggle('is-lit', tip);
      if (tip === (ui.add.parentNode === ui.row)) { // the tip points at the pill, so nothing may stand between them
        const had = document.activeElement === ui.add;
        if (tip) ui.tip.append(ui.add); else ui.row.append(ui.add);
        if (had) ui.add.focus({ preventScroll: true });
      }
      if (!info) return;
      const count = [t('book_count', info.books), info.shelves && t('start_count', info.shelves)].filter(Boolean).join(' · ');
      setText(tip ? ui.tipCount : ui.noticeText, info.added ? t('preview_added', count) : count);
      if (tip) setText(ui.tipText, info.example ? t('start_tip_example', t('shelves_title'), shelfName(phone, info.example)) : t('start_tip'));
    }

    /* Everything under the shelf's name. The name, the mini-player and the tabs never move. */
    const blocks = [...ui.quick.children, ...ui.tools.children, ...[...ui.top.parentElement.children].filter((node) => ![ui.top, ui.row, ui.quick, ui.tools].includes(node)), ui.books, ui.empty, ui.outside];
    function refresh() {
      const s = engine.state;
      const f = lib.state;
      const v = lib.view(s);
      const info = lib.importInfo(s);
      const view = [v.shelf.id, f.layout, f.scan, f.checked, f.notice, JSON.stringify(info), f.removing?.id, f.leaving?.name, f.detached?.name, organizer.removing?.id, JSON.stringify(v.rules), v.saved && v.saved.id + v.saved.name, v.modified, v.broken, v.views.length, v.outside, v.resume?.id, v.started.length > 1, v.justAdded.map((b) => b.id), v.canUndo, v.books.map((b) => b.id)].join('|');
      if (changed('view', view) && prevShelf !== undefined) replaceMoved(ui.scroll, blocks, () => draw(s, f, v, info));
      else draw(s, f, v, info);
    }
    function draw(s, f, v, info) {
      if (!f.folders && v.shelf.id !== RECENT) { queueMicrotask(() => { if (phone.screen === 'library') phone.show('empty'); }); return; }
      if (changed('shelf', v.shelf.id) && prevShelf !== undefined) turned = 0, moved = true;
      prevShelf = v.shelf.id;
      for (const pill of pills) pill(v.shelf, v.total);
      ui.count.hidden = !v.filters;
      setText(ui.count, t('search_result_count', v.books.length));
      // Another choice of filters: how many books it leaves. Where the app has a message of its own, that one is enough.
      const result = f.notice?.[0] === 'scan_changes';
      const news = changed('notice', JSON.stringify(f.notice)) && f.notice;
      if (news && !result) message.show({ text: t(...f.notice.map((x) => (x?.key ? t(x.key) : x))) }); else if (!f.notice || result) message.clear();
      if (changed('rules', JSON.stringify([v.shelf.id, { ...v.rules, sort: null }])) && prevRules === v.shelf.id && !news && !phone.scripting && phone.el.contains(document.activeElement)) announce({ text: ui.count.textContent, lang: phone.el.lang });
      prevRules = v.shelf.id;
      drawInfo(info);
      drawScan(f);
      if (!f.scan && !pull) asked = false;
      if (!pull) settlePull();
      ui.checked.hidden = !(f.checked || (result && !info));
      setText(ui.checked, f.checked ? t('scan_no_changes') : result ? t(...f.notice) : '');
      setAttr(ui.all, 'aria-pressed', String(!v.filters && !v.saved));
      ui.recent.hidden = v.shelf.id === RECENT;
      setAttr(ui.recent, 'aria-pressed', String(v.rules.listened));
      setAttr(ui.favorites, 'aria-pressed', String(v.rules.favorites));
      const filters = v.filters ? t('library_filters_count', v.filters) : t('library_filters');
      for (const button of [ui.filters, ui.barFilters]) { setAttr(button, 'aria-label', filters); button.classList.toggle('is-accent', v.filters > 0); }
      ui.order.hidden = v.shelf.id !== RECENT;
      // The heading makes room while the Continue card shows a book of this shelf and the player holds another's.
      ui.heading.hidden = Boolean(v.mini && v.resume && v.resume.id !== s.bookId && !v.loadedHere);
      setText(ui.heading, t(v.shelf.id === DOWNLOADS ? 'shelves_kind_books' : 'library_on_shelf'));
      ui.views.hidden = !v.views.length && !v.saved;
      setText(ui.views, t('library_views_count', v.views.length));
      ui.saveView.hidden = !v.filters || Boolean(v.saved);
      ui.layout.hidden = !v.layouts;
      markLayout(f.layout === 'list' ? ui.list : ui.grid);
      ui.summary.hidden = !v.filters && !v.saved;
      setText(ui.summaryView, v.saved ? v.saved.name + (v.modified ? ` · ${t('saved_view_modified')}` : '') : '');
      ui.summaryView.hidden = !v.saved;
      ui.outside.hidden = !v.outside;
      setText(ui.outsideText, t('facets_outside_hint', v.outside));
      setText(ui.summaryText, summaryOf(t, lib, v));
      setAttr(ui.summary.firstElementChild, 'aria-label', ui.summary.hidden ? null : `${[ui.summaryView, ui.summaryText].map((el) => el.textContent).filter(Boolean).join(' ')}, ${t('library_filter_edit_summary')}`); // first exactly what is seen, for speech input
      // Everything that can still be taken back, one card each, in the app's order (PendingRemovalCard, ShelfUndoCard).
      const undoing = ui.scroll.contains(document.activeElement) && document.activeElement.closest('.lib-undo, .lib-leaving');
      for (const [ref, waits, key] of [['leaving', f.leaving, 'history_disconnecting'], ['undo', f.removing, 'shelves_removing_name'], ['undoFolder', f.detached, 'shelves_detached_name'], ['undoCategory', organizer.removing, 'shelves_removing_category']]) {
        ui[ref].hidden = !waits;
        if (waits) setText(ui[`${ref}Text`], t(key, waits.name));
      }
      if (undoing?.hidden && !phone.scripting) ui.top.querySelector('button').focus({ preventScroll: true });
      wantDownloads();
      drawDownloads();
      loads?.update?.();
      drawContinue(v, s);
      ui.started.hidden = v.started.length < 2 || v.filters > 0;
      setText(ui.startedText, t('ux_home_all_started', v.started.length));
      const layout = v.layouts ? f.layout : 'shows';
      // One new book that stands first in the list anyway is not shown twice.
      const single = !calm && v.layouts && v.justAdded.length === 1 && v.justAdded[0].id === v.books[0]?.id;
      drawFresh(calm || (single && layout === 'list') ? [] : v.justAdded, !calm && v.canUndo && !v.justAdded.length, single);
      drawBooks(v.books, layout, s, single && layout === 'list');
      const nothing = drawEmpty(v);
      ui.add.hidden = nothing === 'folderless'; // both ways to add books stand below
      if (moved) { moved = false; rest(); }
      lastView = v;
      drawShell(true);
    }
    let prevShelf;
    let prevRules; // the shelf whose filters were drawn last
    let moved = false;
    const off = follow(lib, refresh);
    // The phone has another height now: it rests again where it rested, unless the visitor has scrolled.
    const resized = new ResizeObserver(() => {
      if (calm && Math.abs(ui.scroll.scrollTop - rested) < 2) rest();
      if (lastView) { drawContinue(lib.view(engine.state), engine.state); drawShell(); }
    });
    resized.observe(ui.scroll);

    return {
      update: refresh,
      unmount() { gone = true; off(); loads?.destroy?.(); resized.disconnect(); removeEventListener('scroll', pageMoved); },
    };
  },
});
