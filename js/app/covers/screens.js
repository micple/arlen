/**
 * Preview 14: the cover gallery (CoverGallery.kt) and "Change cover" (CoverEditor.kt).
 *   phone.show('covers', { from })                       from: where Back leads, You unless told
 *   phone.show('cover-edit', { bookId, from, back, design?, gallery? })
 * Other screens open them through hooks.js. API: docs/spec2/api-covers.md
 */
import './covers.strings.js';
import { covers, design, DESIGNS, engine, FEATURED, icon, markLang, onTap, paintCover, registerScreen, registerSheet, render, setAttr, setDisabled, setText } from '../index.js';
import { styles } from '../styles.js';
import { prefs } from '../../site/prefs.js';
import { libraryFor, shelfName } from '../library/store.js';
import { openCrop } from './crop.js';
import { shelf as kept } from './gallery.store.js';
import { cutPicture, InvalidPicture, loadPicture, readPicture } from './photo.js';
import { createGrid, designOption, filterBar, HEAD, lookOf, matching, nameOf, NO_FILTER, openViewer, paintOption } from './pieces.js';

await styles('covers');

const message = (text, error = false) => `<p class="cov-message${error ? ' is-error' : ''}" role="status">${text}</p>`;
/** coverLabel(): small letters without marks, words with single spaces. */
const plain = (text) => (text.toLowerCase().normalize('NFD').replace(/\p{M}+/gu, '').replaceAll('ł', 'l').match(/[\p{L}\p{N}]+/gu) ?? []).join(' ');

/* ---------- the gallery ---------- */

registerScreen('covers', {
  mount(el, phone, opts) {
    // What the visitor did here outlives a change of language, and the way to the editor and back.
    const own = opts.session ??= { page: 'gallery', custom: false, title: '', author: '', scroll: 0, design: null, query: '', shelfId: null, listScroll: 0 };
    const leave = () => phone.show(opts.from ?? 'profile');
    let page = null;
    const open = (name) => {
      page?.destroy();
      own.page = name;
      el.textContent = '';
      const box = document.createElement('div');
      box.className = 'cov-screen';
      el.append(box);
      page = (name === 'pick' ? pickPage : galleryPage)(box);
      if (el.closest('.ap-view')?.contains(document.activeElement) === false && phone.el.contains(document.activeElement)) el.closest('.ap-view').focus({ preventScroll: true });
    };

    function galleryPage(box) {
      const { t } = phone;
      const ui = render(box, `${HEAD(t, { title: t('cover_gallery') })}
<div class="cov-strip" data-strip><button type="button" class="ap-btn ap-chip" data-act="cover-captions" data-ref="titles">Aa · ${t('cover_titles')}</button><button type="button" class="ap-btn ap-chip" data-act="cover-custom" data-ref="custom">${icon('edit', 16)}${t('cover_custom')}</button></div>
<div class="cov-fields" data-ref="fields"><div class="ap-field"><input id="cov-title" type="text" maxlength="240" autocomplete="off" enterkeyhint="done" data-act="cover-custom-title" data-ref="title"><label for="cov-title">${t('sort_title')}</label></div><div class="ap-field"><input id="cov-author" type="text" maxlength="180" autocomplete="off" enterkeyhint="done" data-act="cover-custom-author" data-ref="author"><label for="cov-author">${t('sort_author')}</label></div></div>
<div data-ref="filter"></div><div class="cov-scroll" data-scroll data-ref="scroll"></div>`);
      const id = `cov-${Math.random().toString(36).slice(2, 8)}`; // several phones on a page
      for (const [i, field] of [ui.title, ui.author].entries()) { field.id = `${id}-${i}`; field.nextElementSibling.htmlFor = field.id; }
      ui.title.value = own.title;
      ui.author.value = own.author;
      const bar = filterBar(phone, { get: () => ({ tags: kept.state.tags, favoritesOnly: kept.state.favoritesOnly }), set: (filter) => { ui.scroll.scrollTop = 0; kept.set(filter); } });
      ui.filter.append(bar.el);
      const words = () => (own.custom ? { title: own.title, author: own.author } : kept.state.titles ? 'samples' : null);
      let options = [];
      const zoom = (option, index) => openViewer(phone, el, {
        options, index, words: words(), tryLabel: t('cover_book'), favoritesOnly: kept.state.favoritesOnly,
        onTry: (chosen) => { own.design = chosen.design; own.query = ''; own.shelfId = null; own.listScroll = 0; open('pick'); },
      });
      const grid = createGrid(phone, ui.scroll, { onPick: zoom });
      const none = document.createElement('div');
      none.innerHTML = message(t('cover_empty'));
      ui.scroll.append(none, grid.el);
      function update() {
        options = matching(kept.state);
        setAttr(ui.titles, 'aria-pressed', String(kept.state.titles && !own.custom));
        setAttr(ui.custom, 'aria-pressed', String(own.custom));
        ui.fields.hidden = !own.custom;
        none.hidden = options.length > 0;
        bar.update(options.length);
        grid.set({ options, words: words() });
        grid.hearts();
      }
      onTap(ui.back, leave);
      onTap(ui.titles, () => { const titles = !kept.state.titles || own.custom; own.custom = false; kept.set({ titles }); });
      onTap(ui.custom, () => { own.custom = !own.custom; update(); if (own.custom) ui.title.focus({ preventScroll: true }); });
      for (const [field, name] of [[ui.title, 'title'], [ui.author, 'author']]) field.addEventListener('input', () => { own[name] = field.value; grid.set({ words: words() }); });
      ui.scroll.addEventListener('scroll', () => { own.scroll = ui.scroll.scrollTop; }, { passive: true });
      const offs = [kept.subscribe(update), covers.subscribe(update)];
      const at = own.scroll;
      update();
      ui.scroll.scrollTop = at;
      return { back: leave, destroy() { offs.forEach((off) => off()); grid.destroy(); } };
    }

    /** "Choose a book": which one should wear the design. */
    function pickPage(box) {
      const { t } = phone;
      const lib = libraryFor(phone);
      const ui = render(box, `${HEAD(t, { title: t('cover_choose') })}
<div class="cov-query"><div class="ap-field">${icon('search', 20)}<input type="text" maxlength="200" autocomplete="off" enterkeyhint="search" data-act="choose-cover-query" data-ref="query"><label data-ref="label">${t('sort_title')} · ${t('sort_author')}</label></div></div>
<div class="cov-shelves"><button type="button" class="ap-btn ap-chip" data-act="choose-shelf-all" data-ref="all">${t('search_all_shelves')}</button><button type="button" class="ap-btn ap-chip" data-act="choose-shelf-list" data-ref="list" aria-haspopup="dialog"><span class="ap-ellipsis" data-ref="name"></span>${icon('arrow-down', 18)}</button></div>
<div class="cov-scroll is-list" data-scroll data-ref="scroll"></div>`);
      ui.query.id = `cov-${Math.random().toString(36).slice(2, 8)}`;
      ui.label.htmlFor = ui.query.id;
      ui.query.value = own.query;
      const shelves = () => lib.allShelves(engine.state).filter((x) => !x.system);
      const gallery = () => open('gallery');
      const isAutomatic = (book) => !covers.choice(book.id) && Boolean(covers.automatic(book).design);
      function draw() {
        const shelf = shelves().find((x) => x.id === own.shelfId) ?? null;
        ui.list.hidden = !shelves().length;
        setAttr(ui.all, 'aria-pressed', String(!shelf));
        setAttr(ui.list, 'aria-pressed', String(Boolean(shelf)));
        setText(ui.name, shelf ? shelfName(phone, shelf) : t('shelves_choose'));
        setAttr(ui.name, 'lang', shelf && !shelf.nameKey ? prefs.get().siteLang : null);
        const ids = new Set(lib.allShelves(engine.state)[0].bookIds);
        const asked = plain(own.query).split(' ');
        const rows = engine.state.books
          .filter((book) => ids.has(book.id) && (!shelf || shelf.bookIds.includes(book.id)))
          .filter((book) => { const label = plain(`${book.title} ${book.author ?? ''}`); return asked.every((word) => label.includes(word)); })
          .sort((a, b) => isAutomatic(b) - isAutomatic(a) || (b.playedAt ?? 0) - (a.playedAt ?? 0));
        ui.scroll.innerHTML = rows.length ? '' : message(t('cover_no_books')) + (shelf ? `<button type="button" class="ap-btn ap-text-btn cov-all" data-act="choose-all-shelves">${t('queue_search_all')}</button>` : '');
        const all = ui.scroll.querySelector('[data-act="choose-all-shelves"]');
        if (all) onTap(all, () => { own.shelfId = null; draw(); ui.all.focus({ preventScroll: true }); });
        for (const book of rows) {
          const row = document.createElement('button');
          row.type = 'button';
          row.className = 'cov-book';
          row.dataset.act = 'choose-cover-book';
          row.dataset.book = book.id;
          const r = render(row, `<span class="cov-book-cover" data-ref="cover" aria-hidden="true"></span><span class="cov-book-text"><b class="ap-clamp-2" data-ref="title"></b><span class="ap-ellipsis" data-ref="author"></span><span class="ap-t-label-medium" data-ref="auto">${t('cover_auto')}</span></span>${icon('chevron-right', 20)}`);
          setText(r.title, book.title);
          markLang(r.title, book);
          setText(r.author, book.author ?? '');
          r.author.hidden = !book.author;
          r.auto.hidden = !isAutomatic(book);
          paintCover(r.cover, book);
          onTap(row, () => phone.show('cover-edit', { bookId: book.id, design: own.design, gallery: opts }));
          ui.scroll.append(row);
        }
      }
      onTap(ui.back, gallery);
      onTap(ui.all, () => { own.shelfId = null; ui.scroll.scrollTop = 0; draw(); });
      onTap(ui.list, () => phone.openSheet('cover-shelf', { shelves: shelves(), selected: own.shelfId, choose(id) { own.shelfId = id; ui.scroll.scrollTop = 0; draw(); } }));
      ui.query.addEventListener('input', () => { own.query = ui.query.value; ui.scroll.scrollTop = 0; draw(); });
      ui.scroll.addEventListener('scroll', () => { own.listScroll = ui.scroll.scrollTop; }, { passive: true });
      const at = own.listScroll;
      draw();
      ui.scroll.scrollTop = at;
      const offs = [covers.subscribe(draw), lib.subscribe(draw)];
      return { back: gallery, destroy() { offs.forEach((off) => off()); } };
    }

    open(own.page);
    return {
      back() {
        const top = el.querySelector(':scope > .cov-window [data-act="cover-zoom-close"]');
        if (top) top.click(); else page.back();
        return true;
      },
      unmount() { page.destroy(); },
    };
  },
});

/** "Choose shelf" of the list of books. opts: { shelves, selected, choose(id | null) } */
registerSheet('cover-shelf', {
  className: 'ap-draggable cov-shelf-sheet',
  draggable: true,
  label: (phone) => phone.t('shelves_choose'),
  mount(el, phone, { shelves = [], selected = null, choose = () => {} }) {
    const { t } = phone;
    const ui = render(el, `<div class="ap-grab" data-grab data-act="sheet-handle"><i class="ap-handle ap-handle-m3"></i></div>
<div class="cov-tags-head"><p class="ap-t-title-large" role="heading" aria-level="2">${t('shelves_choose')}</p><button type="button" class="ap-btn ap-circle" data-act="choose-shelf-close" data-ref="close" aria-label="${t('action_close')}">${icon('close', 20)}</button></div>
<div class="cov-query"><div class="ap-field"><input type="text" maxlength="100" autocomplete="off" enterkeyhint="search" data-act="choose-shelf-query" data-ref="query"><label data-ref="label">${t('queue_shelf_search')}</label></div></div>
<div class="cov-shelf-list" data-scroll data-ref="list" role="radiogroup" aria-label="${t('shelves_choose')}"></div>`);
    ui.query.id = `cov-${Math.random().toString(36).slice(2, 8)}`;
    ui.label.htmlFor = ui.query.id;
    const row = (id, name, own) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'ap-pick';
      button.dataset.act = `choose-shelf-${id ?? 'none'}`;
      button.setAttribute('role', 'radio');
      button.setAttribute('aria-checked', String(id === selected));
      button.innerHTML = '<i class="ap-ring"></i><span></span>';
      button.lastElementChild.textContent = name;
      if (own) button.lastElementChild.lang = prefs.get().siteLang;
      onTap(button, () => { phone.closeSheet('cover-shelf'); choose(id); });
      return button;
    };
    function draw() {
      const term = plain(ui.query.value);
      const found = shelves.map((x) => [x, shelfName(phone, x)]).filter(([, name]) => plain(name).includes(term)).sort(([a], [b]) => (b.id === selected) - (a.id === selected));
      ui.list.replaceChildren(...(term ? [] : [row(null, t('search_all_shelves'))]), ...found.map(([x, name]) => row(x.id, name, !x.nameKey)));
      if (!found.length) ui.list.insertAdjacentHTML('beforeend', message(t('queue_shelf_missing')));
    }
    onTap(ui.close, () => phone.closeSheet('cover-shelf'));
    ui.query.addEventListener('input', draw);
    draw();
  },
});

/* ---------- Change cover ---------- */

/** CoverPolicy.kt: words that name a genre, for a book from the catalogue. The site's own books have a design of their genre already. */
const WORDS = {
  LP: 'literatur\\w* piekn\\w*|obyczaj\\w*|literary fiction|beletrystyk\\w*', PS: 'psychologi[aeiy]|psychologie|psychology|psychologiczn\\w*|rozwoj osobist\\w*|poradnik\\w*|self help',
  FA: 'fantastyk\\w*|fantastycz\\w*|fantasy|basn\\w*', SF: 'science fiction|sci fi|scifi|sf', TH: 'thriller\\w*|dreszczow\\w*', SE: 'sensacj\\w*|sensacyjn\\w*|action|akcji', HO: 'horror\\w*|groz[ayie]|straszn\\w*',
  KR: 'kryminal\\w*|detektywistycz\\w*|crime|mystery', RO: 'romans\\w*|romance|romantyczn\\w*|milosn\\w*', PR: 'podroz\\w*|reportaz\\w*|reportage|travel\\w*|wypraw\\w*',
};
function suggested(book) {
  const label = plain(book.genre ?? '');
  const found = Object.keys(WORDS).filter((code) => new RegExp(`\\b(${WORDS[code]})\\b`).test(label));
  const { picture, ...bare } = book;
  const sections = found.length ? found : [design(covers.automatic(bare).design).section];
  return DESIGNS.filter((d) => sections.includes(d.section)).map((d) => designOption(d.id));
}

const photo = (from, src, crop = null, shown = src) => ({ key: `photo-${from}`, from, src, crop, shown });
/** What the book shows now, as an option. */
function currentOption(book) {
  const look = covers.of(book);
  if (look.design) return designOption(look.design);
  const { own, pinned } = kept.photosOf(book.id);
  if (look.picture === book.picture) return photo('book', book.picture);
  if (pinned?.from === 'book' && book.picture) return photo('book', book.picture, pinned.crop, look.picture);
  return photo('own', own?.picture ?? look.picture, own?.crop ?? null, look.picture);
}
const optionOf = (look, book) => (look.design ? designOption(look.design) : photo('book', book.picture));

const TABS = [['suggested', 'cover_suggestions'], ['gallery', 'cover_all'], ['folder', 'cover_folder'], ['device', 'cover_device']];

registerScreen('cover-edit', {
  mount(el, phone, opts) {
    const { t } = phone;
    const book = engine.state.books.find((b) => b.id === opts.bookId) ?? engine.state.books.find((b) => b.id === FEATURED) ?? engine.state.books[0];
    /* The session: nothing touches the book until Save. It lives in the options, so a change of language keeps it. */
    const s = opts.session ??= (() => {
      const current = currentOption(book);
      const saved = kept.photosOf(book.id).own;
      return {
        current, selection: opts.design ? designOption(opts.design) : current, automatic: false, explicit: Boolean(opts.design), removeOwn: false,
        tab: opts.design ? 'gallery' : 'suggested', filter: NO_FILTER, reading: false, problem: null, more: false,
        book: book.picture ? (current.from === 'book' ? current : photo('book', book.picture)) : null,
        own: current.from === 'own' ? current : saved ? photo('own', saved.picture) : null, ownCrop: current.from === 'own' ? null : saved?.crop ?? null,
        oldOwn: current.from === 'own' ? current.src : saved?.picture ?? null, imported: null,
      };
    })();
    const words = { title: book.title, author: book.author };
    const dirty = () => s.explicit || s.automatic || s.removeOwn;

    const box = document.createElement('div');
    box.className = 'cov-screen cov-edit';
    el.append(box);
    const ui = render(box, `${HEAD(t, { title: t('cover_edit'), detail: true, actions: `<button type="button" class="ap-btn ap-text-btn" data-act="cancel-cover" data-ref="cancel">${t('action_cancel')}</button><button type="button" class="ap-btn ap-filled" data-act="save-cover" data-ref="save">${t('profile_save')}</button>` })}
<div class="cov-compare"><div><button type="button" class="cov-look" data-act="cover-preview-current" data-ref="was" aria-label="${t('cover_zoom')}: ${t('cover_current')}"><span class="cov-slot"></span></button><p>${t('cover_current')}</p></div>
<div><button type="button" class="cov-look" data-act="cover-preview-next" data-ref="next" aria-label="${t('cover_zoom')}: ${t('cover_preview')}"><span class="cov-slot"></span></button><p class="is-next">${t('cover_preview')}</p></div></div>
<p class="cov-caption ap-ellipsis" data-ref="caption" role="status"></p>
<div class="cov-tabs" data-strip role="tablist" aria-label="${t('cover_edit')}">${TABS.map(([id, key]) => `<button type="button" role="tab" class="cov-tab" data-act="cover-tab-${id}" data-tab="${id}">${t(key)}</button>`).join('')}</div>
<span class="ap-linear" data-ref="busy"><i></i></span>
<div class="cov-scroll" data-scroll data-ref="scroll"><div data-ref="filter"></div>
<div data-ref="folder">${message(t('queue_cover_empty'))}<div class="cov-actions"><button type="button" class="ap-btn ap-text-btn" data-act="empty-cover-gallery" data-ref="toGallery">${t('cover_gallery')}</button><button type="button" class="ap-btn ap-text-btn" data-act="empty-cover-device" data-ref="toDevice">${t('cover_device')}</button></div></div>
<div data-ref="device"><p class="cov-message is-error" role="alert" data-ref="problem"></p><button type="button" class="ap-btn ap-filled cov-pick-file" data-act="pick-cover" data-ref="pick"></button><input type="file" accept="image/jpeg,image/png,image/webp" tabindex="-1" aria-hidden="true" data-ref="file" hidden>${message(t('queue_cover_supported'))}
<button type="button" class="ap-btn ap-text-btn ap-with-icon" data-act="cover-limits" data-ref="limits">${icon('arrow-down', 16)}${icon('close', 16)}${t('queue_cover_limits')}</button><p class="cov-message" data-ref="details">${t('queue_cover_limit_details')}</p>
<button type="button" class="ap-btn ap-text-btn" data-act="delete-own-cover" data-ref="remove">${t('cover_remove_action')}</button></div>
<div class="cov-actions"><button type="button" class="ap-btn ap-text-btn" data-act="crop-cover" data-ref="crop">${t('cover_crop')}</button><button type="button" class="ap-btn ap-text-btn" data-act="full-cover" data-ref="full">${t('cover_restore')}</button><button type="button" class="ap-btn ap-text-btn ap-with-icon" data-act="automatic-cover" data-ref="auto">${icon('refresh', 16)}${t('cover_reset')}</button></div></div>`);
    setText(ui.detail, [book.title, book.author].filter(Boolean).join(' · '));
    markLang(ui.detail, book);
    const tabs = [...box.querySelectorAll('[data-tab]')];

    /* Choosing */
    function select(option) {
      if (option.from) { const key = option.from === 'book' ? 'book' : s.imported?.src === option.src ? 'imported' : 'own'; s[key] = option; }
      Object.assign(s, { selection: option, explicit: true, automatic: false, problem: null });
      update();
    }
    function reset() {
      Object.assign(s, { selection: optionOf(covers.automatic(book), book), automatic: true, explicit: false, problem: null });
      update();
    }
    const zoom = (options, index, tryOn, favoritesOnly = false) => openViewer(phone, el, { options, index, words, tryLabel: tryOn ? t('cover_try') : null, onTry: select, favoritesOnly });
    let options = [];
    const grid = createGrid(phone, ui.scroll, { onPick: select, onZoom: (option, index) => zoom(options, index, true, s.tab === 'gallery' && s.filter.favoritesOnly) });
    const none = document.createElement('div');
    none.innerHTML = message(t('cover_empty'));
    ui.scroll.append(none, grid.el);
    const bar = filterBar(phone, { get: () => s.filter, set(filter) { s.filter = filter; ui.scroll.scrollTop = 0; update(); } });
    ui.filter.append(bar.el);

    function listed() {
      const found = s.book ? [s.book] : [];
      if (s.tab === 'suggested') return [...found, ...suggested(book)];
      if (s.tab === 'gallery') return matching(s.filter);
      if (s.tab === 'folder') return found;
      const mine = [s.imported, s.removeOwn || s.own?.src === s.imported?.src ? null : s.own].filter(Boolean);
      return mine.map((option, i) => ({ ...option, key: i ? 'photo-saved' : option.key }));
    }
    /** The same picture may stand in the grid with another crop than an earlier preview had: only the whole picture counts. */
    const isChosen = (option) => (option.design ? option.design === s.selection?.design : option.src === s.selection?.src);

    function update() {
      const { selection, tab } = s;
      options = listed();
      paintOption(ui.was.firstElementChild, phone, s.current, words);
      paintOption(ui.next.firstElementChild, phone, selection, words);
      setText(ui.caption, s.automatic ? t('cover_auto') : nameOf(phone, selection));
      setDisabled(ui.save, !dirty() || s.reading);
      ui.busy.style.visibility = s.reading ? '' : 'hidden';
      for (const button of tabs) { const on = button.dataset.tab === tab; setAttr(button, 'aria-selected', String(on)); setAttr(button, 'tabindex', on ? null : '-1'); }
      ui.filter.hidden = tab !== 'gallery';
      ui.folder.hidden = tab !== 'folder' || options.length > 0;
      ui.device.hidden = tab !== 'device';
      setText(ui.problem, s.problem ? t(s.problem) : '');
      ui.problem.hidden = !s.problem;
      setText(ui.pick, t(s.problem ? 'queue_cover_retry' : 'cover_import'));
      setDisabled(ui.pick, s.reading);
      setAttr(ui.limits, 'aria-expanded', String(s.more));
      ui.details.hidden = !s.more;
      ui.remove.hidden = !s.oldOwn || s.removeOwn;
      ui.crop.hidden = !selection?.from;
      ui.full.hidden = !selection?.crop;
      none.hidden = tab !== 'gallery' || options.length > 0;
      if (tab === 'gallery') bar.update(options.length);
      grid.set({ options, words, selected: options.find(isChosen)?.key ?? null, groups: tab === 'gallery' });
      grid.hearts();
    }

    /* The previews give way to the covers when the list is scrolled. */
    const settle = () => setAttr(box, 'data-scrolled', ui.scroll.scrollTop > 20);
    ui.scroll.addEventListener('scroll', settle, { passive: true });

    function turn(tab) { if (s.tab === tab) return; s.tab = tab; ui.scroll.scrollTop = 0; update(); settle(); }
    for (const button of tabs) onTap(button, () => { turn(button.dataset.tab); });
    ui.save.closest('.cov-screen').querySelector('.cov-tabs').addEventListener('keydown', (event) => {
      const step = { ArrowRight: 1, ArrowLeft: -1 }[event.key];
      if (!step) return;
      event.preventDefault();
      const next = tabs.at((tabs.findIndex((x) => x.dataset.tab === s.tab) + step) % tabs.length);
      turn(next.dataset.tab);
      next.focus({ preventScroll: true });
    });
    onTap(ui.toGallery, () => { turn('gallery'); tabs[1].focus({ preventScroll: true }); });
    onTap(ui.toDevice, () => { turn('device'); tabs[3].focus({ preventScroll: true }); });
    onTap(ui.was, () => zoom([s.current], 0, false));
    onTap(ui.next, () => zoom([s.selection], 0, false));
    onTap(ui.auto, reset);

    /* A picture of the listener's own. On a phone Android's photo chooser opens here; on this page the browser's. */
    let alive = true;
    onTap(ui.pick, () => ui.file.click());
    ui.file.addEventListener('change', async () => {
      const [file] = ui.file.files;
      ui.file.value = '';
      if (!file || s.reading) return;
      Object.assign(s, { reading: true, problem: null });
      update();
      let problem = null;
      try {
        const src = await readPicture(file);
        s.imported = photo('own', src);
        Object.assign(s, { selection: s.imported, explicit: true, automatic: false, removeOwn: false });
      } catch (error) { problem = error instanceof InvalidPicture ? error.key : 'queue_cover_access'; }
      Object.assign(s, { reading: false, problem });
      if (!alive) return;
      if (problem) ui.scroll.scrollTop = 0;
      update();
    });
    onTap(ui.limits, () => { s.more = !s.more; update(); });
    onTap(ui.crop, () => openCrop(phone, el, s.selection, ({ crop, shown }) => { if (alive) select({ ...s.selection, crop, shown }); }).catch(() => {}));
    onTap(ui.full, () => select({ ...s.selection, crop: null, shown: s.selection.src }));

    /** Both pictures and what happens to them. → true for yes */
    const askAbout = (title, pictures, confirmLabel) => phone.dialog({
      label: title,
      build(panel, close) {
        const d = render(panel, `<p class="ap-dialog-title ap-serif"></p><div class="cov-ask">${pictures.map(() => '<span class="cov-slot"></span>').join('')}</div><p class="ap-dialog-text">${t('cover_original_safe')}</p><div class="ap-dialog-actions"><button type="button" class="ap-btn ap-text-btn" data-act="dialog-cancel" data-ref="no">${t('action_cancel')}</button><button type="button" class="ap-btn ap-text-btn" data-act="dialog-confirm" data-ref="yes">${confirmLabel}</button></div>`);
        setText(panel.firstElementChild, title);
        panel.querySelectorAll('.cov-slot').forEach((slot, i) => paintCover(slot, { title: '' }, { look: { picture: pictures[i] } }));
        onTap(d.no, () => close(null));
        onTap(d.yes, () => close(true));
      },
    });
    onTap(ui.remove, async () => {
      if (!await askAbout(t('cover_remove'), [s.own?.shown ?? s.oldOwn], t('action_delete')) || !alive) return;
      const used = s.selection.from === 'own' && s.selection.src === s.oldOwn;
      s.removeOwn = true;
      if (used) reset(); else update();
    });

    /* Leaving */
    const goBack = () => {
      if (opts.gallery) phone.show('covers', opts.gallery); // to the list of books the design was tried from
      else phone.show(opts.from ?? 'book', (opts.from ?? 'book') === 'book' ? { from: 'library', ...opts.back, bookId: book.id } : { ...opts.back });
    };
    async function leave() {
      if ((dirty() || s.reading) && !await phone.confirm({ title: t('cover_discard'), detail: '', confirmLabel: t('cover_discard_action'), cancelLabel: t('queue_shelf_return'), danger: false, filled: false })) return;
      if (alive) goBack();
    }
    onTap(ui.back, leave);
    onTap(ui.cancel, leave);
    onTap(ui.save, async () => {
      const chosen = s.selection;
      if (s.explicit && chosen.from === 'own' && s.oldOwn && s.oldOwn !== chosen.src && !await askAbout(t('cover_replace'), [s.own?.shown ?? s.oldOwn, chosen.shown], t('profile_save'))) return;
      if (!alive) return;
      const before = kept.photosOf(book.id);
      const mine = s.explicit && chosen.from === 'own' ? { picture: chosen.src, crop: chosen.crop } : s.removeOwn ? null : before.own;
      const pinned = s.explicit && chosen.from ? { from: chosen.from, crop: chosen.crop } : s.explicit || s.automatic ? null : before.pinned;
      kept.setPhotos(book.id, { own: mine, pinned });
      if (s.automatic) covers.choose(book.id, null);
      else if (s.explicit) covers.choose(book.id, lookOf(chosen));
      if (opts.gallery) phone.show('book', { bookId: book.id, from: 'library' }); // as in the app: the book that was dressed
      else goBack();
    });

    const off = covers.subscribe(() => update());
    update();
    if (s.ownCrop) { // the saved picture as its owner had cut it
      const crop = s.ownCrop;
      s.ownCrop = null;
      loadPicture(s.own.src).then((image) => { s.own = { ...s.own, crop, shown: cutPicture(image, crop) }; if (alive) update(); }, () => {});
    }
    return {
      back() {
        const top = el.querySelector(':scope > .cov-window :is([data-act="cover-zoom-close"], [data-act="cover-back"])');
        if (top) top.click(); else leave();
        return true;
      },
      unmount() { alive = false; off(); grid.destroy(); },
    };
  },
});
