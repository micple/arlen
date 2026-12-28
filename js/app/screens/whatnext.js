/**
 * The "What next" tab (DiscoverScreen.kt), its picker "Add to queue" (SearchScreen.kt with SearchTarget.QUEUE, BookShelfPicker.kt)
 * and the sheet that asks before the queue is replaced. How to open and drive them: docs/spec2/api-next.md.
 *   phone.show('whatnext')      where the visitor left it, as the app keeps a tab's place; { at: 'queue' }: from its top
 *   phone.show('queue-picker')  · phone.openSheet('shelf-picker') over it · phone.openSheet('queue-replace')
 */
import './whatnext.strings.js';
import { announce, appTIn, engine, icon, isRehearsing, markLang, messageLine, onTap, paintCover, registerScreen, registerSheet, render, setAttr, setText, tagLabel, togglePlay } from '../index.js';
import { authorOf, bookPress, durationLabel, mountShell, replaceMoved } from '../library/parts.js';
import { ALL, libraryFor, narratorOf, organizer, shelfName } from '../library/store.js';
import { prefs } from '../../site/prefs.js';
import { followFocus, hideKeyboard } from '../focus.js';
import { queue, queueFor } from './whatnext/queue.js';

export { queue, queueFor };

const places = new WeakMap(); // phone → how far its list was scrolled

const line = (className, text, book) => {
  const el = document.createElement('span');
  el.className = className;
  if (text) el.textContent = text;
  if (book) markLang(el, book);
  return el;
};
const button = (className, act, label, about) => {
  const el = document.createElement('button');
  el.type = 'button';
  el.className = `ap-btn ${className}`;
  el.dataset.act = act;
  el.textContent = label;
  if (about) el.setAttribute('aria-label', `${label}: ${about}`); // the visible word first, for speech input
  return el;
};
const coverOf = (book) => {
  const el = line('wn-cover');
  el.setAttribute('aria-hidden', 'true');
  paintCover(el, book);
  return el;
};
/** readerLabel(): nobody is named twice. */
const readerOf = (t, book) => {
  const name = narratorOf(book);
  return name && name.toLowerCase() !== book.author?.toLowerCase() ? t('narrated_by', name) : '';
};
/** localizedDiscoverReason(): the percentage is today's, not the one of the day the book was queued. */
function reasonOf(t, [key, percent], book) {
  if (key !== 'discover_reason_continue') return t(key);
  return book.completed ? t('book_status_finished') : t(key, book.position > 0 && book.duration > 0 ? book.percent : percent);
}

/** Rows and cards are kept by book, so that a changed order moves them and does not draw them again. */
function keep(box, map, items, make) {
  const same = (row, { book }) => row.title === book.title && row.author === book.author; // the visitor can edit both
  for (const [id, row] of map) if (!items.some((x) => x.book.id === id && same(row, x))) { row.el.remove(); map.delete(id); }
  items.forEach((item, i) => {
    const { id, title, author } = item.book;
    let row = map.get(id);
    if (!row) map.set(id, row = { ...make(item.book), title, author });
    if (box.children[i] !== row.el) box.insertBefore(row.el, box.children[i] ?? null);
    row.update(item, i);
  });
}
const drawn = (el) => el.getClientRects().length > 0;

/** FolderRepair: for twenty seconds the folder of these books can still be brought back, and they cannot be played. */
function repair(phone, lib) {
  const el = document.createElement('div');
  el.className = 'wn-repair';
  const undo = button('ap-text-btn', 'queue-undo-source', phone.t('action_undo'));
  onTap(undo, () => lib.undoRemoveFolder());
  el.append(line('ap-t-body-small', phone.t('message_undo_source_before_playback')), undo);
  return el;
}
function follow(lib, queue, fn) {
  const offs = [queue.subscribe(fn), lib.subscribe(fn), organizer.subscribe(fn), prefs.subscribe(fn)];
  return () => { for (const off of offs) off(); };
}
/** The queue's own message, with Undo. The queue speaks it itself, so the line is not a live region. */
function messages(phone, queue) {
  const box = messageLine(phone);
  box.el.removeAttribute('role');
  let shown = null;
  return {
    el: box.el,
    draw(message) {
      if (message === shown) return;
      shown = message;
      if (!message) { box.clear(); return; }
      box.show({ text: phone.t(...message.text), error: Boolean(message.error), onUndo: message.undo ? () => queue.undoRemove() : null });
    },
  };
}

registerScreen('whatnext', {
  mount(el, phone, opts) {
    const { t } = phone;
    const ui = render(el, `
<div class="wn">
  <div class="wn-scroll" data-scroll data-ref="scroll">
    <div class="wn-empty" data-ref="empty">${icon('headphones', 42)}<p class="ap-t-title-large">${t('queue_empty_books')}</p>
      <button type="button" class="ap-btn ap-wide is-primary" data-act="discover-choose-folder" data-ref="choose">${icon('folder', 18)}${t('ux_empty_local')}</button>
      <button type="button" class="ap-btn ap-wide" data-act="discover-catalog" data-ref="catalog" hidden>${icon('download', 18)}${t('ux_empty_free')}</button></div>
    <div class="wn-bar" data-ref="bar">
      <div class="wn-head"><p class="ap-t-headline-small">${t('queue_heading')}</p><button type="button" class="ap-btn ap-circle ap-plain" data-act="discover-search" data-ref="search" aria-label="${t('library_find')}">${icon('search', 20)}</button></div>
      <button type="button" class="ap-btn ap-filled ap-with-icon" data-act="queue-add-book" data-ref="add">${icon('plus', 18)}${t('queue_add_title')}</button>
      <button type="button" class="ap-switch-row is-simple" role="switch" data-act="auto-play-next" data-ref="auto"><span>${t('settings_auto_play_next')}</span><i class="ap-switch"></i></button>
    </div>
    <div class="wn-rows" role="list" data-ref="rows"></div>
    <button type="button" class="ap-btn ap-text-btn wn-restore" data-act="queue-restore" data-ref="restore">${t('queue_restore_suggestions')}</button>
    <div class="wn-suggestions" data-ref="suggestions"><p class="ap-t-title-large">${t('ux_player_suggestions')}</p><p class="ap-t-body-small" data-ref="because"></p></div>
    <div class="wn-cards" data-strip data-ref="cards"></div>
    <div class="wn-tags" data-ref="tags"><p class="ap-eyebrow">${t('discover_browse_by_tag')}</p><div data-strip data-ref="tagRow"></div></div>
  </div>
  <div data-ref="shell"></div>
</div>`);
    const shell = mountShell(ui.shell, phone, { active: 'discover' });
    const lib = libraryFor(phone, opts);
    const queue = queueFor(lib);
    const message = messages(phone, queue);
    ui.shell.before(message.el);
    const open = (id) => phone.navigate('book', { bookId: id, from: 'whatnext' });

    onTap(ui.search, () => { lib.set({ everywhere: true }); phone.show('search', { from: 'whatnext' }); });
    onTap(ui.add, () => { pickers.delete(phone); phone.show('queue-picker'); }); // from the start every time, as in the app
    onTap(ui.auto, () => queue.setAuto(!queue.view().auto));
    onTap(ui.restore, () => phone.openSheet('queue-replace', {}));
    onTap(ui.choose, async () => {
      const onBack = () => phone.show('whatnext');
      const { addOwnBooks } = await import('./picker.js');
      addOwnBooks(phone, { onBack }); // the demonstration the first time, then Android's chooser, the import window and the library
    });
    let catalog; // js/app/catalog/hooks.js: asked for only when this phone has no books
    async function offerCatalog() {
      catalog ??= import('../catalog/hooks.js').catch(() => null);
      ui.catalog.hidden = !(await catalog)?.openCatalog;
    }
    onTap(ui.catalog, async () => (await catalog).openCatalog(phone, { shelfId: lib.activeShelf(engine.state).system ? null : lib.activeShelf(engine.state).id }));

    const cards = new Map();
    function makeCard(book) {
      const card = document.createElement('div');
      card.className = 'wn-card';
      card.dataset.book = book.id;
      const press = document.createElement('button');
      press.type = 'button';
      press.dataset.act = 'suggestion';
      const text = line('wn-card-text');
      const reason = line('wn-reason ap-clamp-2');
      text.append(line('ap-t-title-medium ap-clamp-2', book.title, book), line('wn-author ap-clamp-2', authorOf(t, book), book.author && book), reason);
      press.append(coverOf(book), text);
      bookPress(press, phone, () => open(book.id), book.id);
      const add = button('ap-text-btn', 'add-queue', t('queue_add_title'), book.title);
      onTap(add, () => queue.add(book.id));
      const gone = button('ap-text-btn', 'suggestion-unavailable', t('auto_book_unavailable'), book.title);
      onTap(gone, () => open(book.id));
      card.append(press, add, gone);
      return {
        el: card,
        update(item) {
          setText(reason, reasonOf(t, item.reason, item.book));
          add.hidden = lib.isLeaving(book.id);
          gone.hidden = !add.hidden;
        },
      };
    }

    const STATUS = { playing: 'queue_playing', paused: 'queue_paused', next: 'queue_next' };
    const rows = new Map();
    function makeRow(book) {
      const row = document.createElement('div');
      row.className = 'wn-row';
      row.setAttribute('role', 'listitem');
      row.dataset.book = book.id;
      const r = render(row, `<div class="wn-line"><span class="wn-number" data-ref="number"></span>
<button type="button" class="wn-book" data-act="queue-book" data-ref="press"><span class="wn-book-text" data-ref="text"></span></button>
<button type="button" class="ap-btn ap-play ap-play-48" data-act="queue-play" data-ref="play">${icon('play', 18)}${icon('pause', 18)}</button></div>
<div class="wn-actions" data-ref="actions"></div>`);
      const fix = repair(phone, lib);
      r.actions.before(fix);
      const status = line('wn-status');
      const reason = line('wn-origin ap-clamp-2');
      const reader = readerOf(t, book);
      r.press.prepend(coverOf(book));
      r.text.append(status, line('ap-t-title-medium ap-clamp-2', book.title, book));
      if (book.author || !reader) r.text.append(line('wn-author ap-clamp-2', book.author || durationLabel(t, book.duration), book.author && book));
      if (reader) r.text.append(line('wn-reader ap-clamp-2', reader));
      r.text.append(reason);
      bookPress(r.press, phone, () => open(book.id), book.id);
      onTap(r.play, () => {
        if (row.hasAttribute('data-current')) togglePlay(phone); // it stays here, as in the app
        else if (queue.play(book.id)) phone.show('player');
      });
      const arrow = (act, key, glyph, delta) => {
        const el = button('ap-circle ap-plain', act, '');
        el.innerHTML = icon(glyph, 20);
        el.setAttribute('aria-label', `${t(key)}, ${book.title}`);
        onTap(el, () => queue.move(book.id, delta));
        return el;
      };
      const up = arrow('queue-up', 'discover_move_up', 'arrow-up', -1);
      const down = arrow('queue-down', 'discover_move_down', 'arrow-down', 1);
      const remove = button('ap-text-btn', 'queue-remove', t('ux_player_queue_remove'), book.title);
      onTap(remove, () => queue.remove(book.id));
      r.actions.append(up, down, remove);
      return {
        el: row,
        update(item, i) {
          setText(r.number, String(i + 1));
          setText(reason, reasonOf(t, item.reason, item.book));
          setText(status, item.status ? t(STATUS[item.status]) : '');
          status.hidden = !item.status;
          const plays = item.status === 'playing';
          setAttr(row, 'data-current', plays || item.status === 'paused' || null);
          setAttr(r.play, 'data-playing', plays);
          setAttr(r.play, 'aria-label', `${t(plays ? 'action_pause' : 'action_play')}, ${book.title}`);
          r.play.hidden = lib.isLeaving(book.id);
          fix.hidden = !r.play.hidden;
        },
        /** After the order is known. The control under the keyboard may be one the row no longer has. */
        ends(first, last) { up.hidden = first; down.hidden = last; },
      };
    }

    let tagsDrawn = '';
    function drawTags(books) {
      const { siteLang } = prefs.get();
      const counts = new Map();
      for (const book of books) for (const tag of lib.tagsOf(book)) counts.set(tag, (counts.get(tag) ?? 0) + 1);
      const tags = [...counts].map(([tag, count]) => ({ tag, count, name: tagLabel(tag) })).sort((a, b) => a.name.localeCompare(b.name, siteLang));
      const key = JSON.stringify(tags);
      if (key === tagsDrawn) return;
      tagsDrawn = key;
      ui.tags.hidden = !tags.length;
      ui.tagRow.replaceChildren(...tags.map(({ tag, name, count }) => {
        const chip = button('ap-outlined', 'queue-tag', '');
        chip.append('#', line('', name), ` · ${count}`);
        chip.children[0].lang = siteLang;
        onTap(chip, () => { lib.selectShelf(ALL); lib.set({ tag }); phone.show('library'); });
        return chip;
      }));
    }

    function drawBecause(book) {
      ui.because.hidden = !book;
      if (!book) return;
      const [before, after] = t('discover_because_finished', '\u0001').split('\u0001');
      if (ui.because.textContent !== before + book.title + after) ui.because.replaceChildren(before, line('', book.title, book), after);
    }
    function draw(v) {
      const some = v.books.length > 0;
      ui.empty.hidden = some;
      if (!some) offerCatalog();
      ui.bar.hidden = !some;
      setAttr(ui.auto, 'aria-checked', String(v.auto));
      ui.rows.style.setProperty('--wn-digits', String(v.entries.length).length);
      keep(ui.rows, rows, v.entries, makeRow);
      v.entries.forEach((e, i) => rows.get(e.id).ends(i === 0, i === v.entries.length - 1));
      ui.restore.hidden = !v.entries.length || !v.proposed.length;
      ui.suggestions.hidden = ui.cards.hidden = !v.suggestions.length;
      drawBecause(v.finished);
      keep(ui.cards, cards, v.suggestions, makeCard);
      drawTags(v.books);
    }

    let shown = false;
    function refresh() {
      const v = queue.view();
      message.draw(v.message);
      const held = ui.rows.contains(document.activeElement) ? document.activeElement : null;
      const row = held?.closest('.wn-row');
      if (!shown) { shown = true; draw(v); shell(engine.state, lib.view(engine.state).mini); return; } // nothing stood anywhere yet
      const blocks = [ui.empty, ui.bar, ui.restore, ui.suggestions, ui.cards, ui.tags, ...ui.cards.children, ...ui.rows.children];
      const { scrollLeft } = ui.cards;
      replaceMoved(ui.scroll, blocks, () => draw(v));
      ui.cards.scrollLeft = scrollLeft; // a strip in a new box starts from its beginning
      shell(engine.state, lib.view(engine.state).mini); // a library that has just been emptied has nothing in the player
      if (!row?.isConnected) return;
      if (document.activeElement === held && drawn(held)) { followFocus(held); return; }
      // Its row has moved, or it is at an end now and has lost "Up" or "Down": the focus stays with the book.
      const next = drawn(held) ? held : [...row.querySelectorAll('.wn-actions button')].find(drawn);
      next?.focus({ preventScroll: true });
    }

    refresh();
    ui.scroll.scrollTop = opts.at === 'queue' && !opts.placed ? 0 : places.get(phone) ?? 0;
    opts.placed = true; // drawn again for another language: it stays where it is
    ui.scroll.addEventListener('scroll', () => places.set(phone, ui.scroll.scrollTop), { passive: true });

    let was = `${engine.state.bookId}|${engine.state.playing || engine.state.waiting}`;
    return {
      update(state) {
        const now = `${state.bookId}|${state.playing || state.waiting}`;
        if (now !== was) { was = now; refresh(); return; } // the lines "Now playing" and "Up next"
        shell(state, lib.view(state).mini);
      },
      back() { phone.show('library'); return true; },
      unmount: follow(lib, queue, refresh),
    };
  },
});

/* ---------- the search of the picker ---------- */

/** searchSpelling(): without case and accents; the app's index then splits the text into words. */
const spelling = (text) => (text ?? '').toLowerCase().replaceAll('ł', 'l').normalize('NFD').replace(/\p{M}/gu, '');
const words = (text) => spelling(text).match(/[\p{L}\p{N}]+/gu) ?? [];
const FIELDS = ['titles', 'authors', 'narrators', 'metadata'];

/** Every typed word must begin some word of the book. → [[field, books]], ordered as LibrarySearch.kt does it: whole words before beginnings. */
function findBooks(books, query, lib) {
  const typed = words(query);
  const groups = new Map(FIELDS.map((name) => [name, []]));
  const ranks = new Map();
  const has = (own, how) => typed.map((q) => own.some((w) => how(w, q)));
  const begins = (w, q) => w.startsWith(q);
  for (const book of [...books].sort((a, b) => a.title.localeCompare(b.title))) {
    const { folder, genreWords } = lib.detailsOf(book);
    const own = [words(book.title), words(book.author), words(narratorOf(book)), words([...lib.tagsOf(book).map(tagLabel), folder, genreWords].join(' '))];
    const hits = own.map((x) => has(x, begins));
    if (!typed.length || !typed.every((_, i) => hits.some((f) => f[i]))) continue;
    const at = hits.findIndex((f) => f.every(Boolean));
    groups.get(FIELDS[at < 0 ? 3 : at]).push(book);
    const whole = (x) => x.join(' ') === typed.join(' ');
    const names = own.slice(0, 3).flat();
    ranks.set(book.id, whole(own[0]) ? 0 : whole(own[1]) || whole(own[2]) ? 1 : has(names, (w, q) => w === q).every(Boolean) ? 2 : has(names, begins).every(Boolean) ? 3 : 4);
  }
  const rank = (book) => ranks.get(book.id);
  return [...groups].filter(([, list]) => list.length).map(([name, list]) => [name, list.sort((a, b) => rank(a) - rank(b))]).sort(([, a], [, b]) => rank(a[0]) - rank(b[0]));
}
/** Why a book was found that has the words neither in its title nor in a name. */
function matchOf(t, book, query, lib) {
  const typed = words(query);
  const says = (text) => words(text).some((w) => typed.some((q) => w.startsWith(q)));
  const { folder, genre, genreWords } = lib.detailsOf(book);
  return [says(folder) && `${t('ux_folder')} · ${folder}`, genre && says(genreWords) && `${t('ux_genre')} · ${genre}`,
    lib.tagsOf(book).map(tagLabel).filter(says).map((tag) => `#${tag}`).join(' ')].filter(Boolean);
}
/** suggestSearch(): one word one letter away from a word of a title or a name, all the others fitting that same book. */
function nearQuery(books, query) {
  const typed = [...query.matchAll(/[\p{L}\p{N}]+/gu)];
  const plain = typed.map(([w]) => spelling(w));
  const word = (w) => w.length >= 3 && /^\p{L}+$/u.test(w);
  let best = null;
  let most = -1;
  for (const book of books) {
    const original = [book.title, book.author, narratorOf(book)].filter(Boolean).flatMap((x) => x.match(/[\p{L}\p{N}]+/gu) ?? []);
    const own = original.map(spelling);
    const wrong = plain.flatMap((w, i) => (own.some((x) => x.startsWith(w)) ? [] : [i]));
    if (wrong.length !== 1 || !word(plain[wrong[0]])) continue;
    const typo = plain[wrong[0]];
    own.forEach((x, i) => {
      if (!word(x) || !oneEdit(typo, x)) return;
      const score = plain.filter((w) => own.includes(w)).length * 2 + (x[0] === typo[0] ? 1 : 0);
      if (score <= most) return;
      const at = typed[wrong[0]];
      best = query.slice(0, at.index) + original[i] + query.slice(at.index + at[0].length);
      most = score;
    });
  }
  return best;
}
function oneEdit(a, b) {
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (i < a.length && i < b.length && a[i] === b[i]) i++;
  if (a.length > b.length) return a.slice(i + 1) === b.slice(i);
  if (b.length > a.length) return b.slice(i + 1) === a.slice(i);
  return i < a.length && (a.slice(i + 1) === b.slice(i + 1) || (a[i] === b[i + 1] && a[i + 1] === b[i] && a.slice(i + 2) === b.slice(i + 2)));
}

/* ---------- "Add to queue": every book, with the queue's own button in each result ---------- */

const GROUPS = { titles: 'search_group_titles', authors: 'search_group_authors', narrators: 'search_group_narrators', metadata: 'search_group_metadata' };
const BOOK_STATUS = { finished: 'book_status_finished', started: 'book_status_in_progress', new: 'book_status_not_started' };
const SETTLE_MS = 700; // the number of results is said once the visitor has stopped typing

/** What is typed and chosen on a phone's picker. It is kept while a book's page is visited, and begins anew with every "Add to queue". */
const pickers = new WeakMap();
function pickerOf(phone) {
  if (!pickers.has(phone)) pickers.set(phone, { query: '', shelfId: null, top: 0, changed: null });
  return pickers.get(phone);
}
function pickShelf(phone, shelfId) {
  const mine = pickerOf(phone);
  mine.shelfId = shelfId;
  mine.top = 0;
  mine.changed?.();
}
/** All but "All books", without the one that is being deleted (pickerShelves). */
const shelvesFor = (lib) => lib.allShelves(engine.state).filter((x) => x.id !== ALL && x.id !== lib.state.removing?.id);

registerScreen('queue-picker', {
  mount(el, phone, opts) {
    const { t } = phone;
    const lib = libraryFor(phone, {});
    const queue = queueFor(lib);
    const mine = pickerOf(phone);
    if (opts.query !== undefined) { mine.query = opts.query; delete opts.query; }
    const ui = render(el, `
<div class="wn wn-picker">
  <div class="wn-top"><button type="button" class="ap-btn ap-circle ap-plain" data-act="picker-back" data-ref="back" aria-label="${t('account_back')}">${icon('back', 20)}</button>
    <div class="wn-field">${icon('search', 19)}<input type="search" maxlength="120" autocomplete="off" autocapitalize="off" spellcheck="false" enterkeyhint="search" data-act="picker-field" data-ref="input" placeholder="${t('queue_add_title')}" aria-label="${t('queue_add_title')}"></div></div>
  <div class="wn-chips"><button type="button" class="ap-btn ap-chip" data-act="picker-all" data-ref="all"><span class="ap-clamp-2">${t('search_all_shelves')}</span></button>
    <button type="button" class="ap-btn ap-chip" data-act="picker-shelf" data-ref="shelf" aria-haspopup="dialog"><span class="ap-clamp-2" data-ref="shelfName"></span>${icon('down', 18)}</button></div>
  <div class="wn-results" data-scroll data-ref="results"><div data-ref="found"></div></div>
</div>`);
    const message = messages(phone, queue);
    ui.results.after(message.el);
    const back = () => { phone.show('whatnext'); return true; };
    onTap(ui.back, back);
    onTap(ui.all, () => pickShelf(phone, null));
    onTap(ui.shelf, () => phone.openSheet('shelf-picker', {}));
    ui.input.value = mine.query;
    const type = (query) => { mine.query = query; mine.top = 0; mine.changed(); };
    ui.input.addEventListener('input', () => type(ui.input.value));
    ui.input.addEventListener('keydown', (event) => {
      if (event.key === 'Enter' && !event.isComposing) { event.preventDefault(); hideKeyboard(ui.input); }
      if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); back(); }
    });

    let saying = 0;
    let said = '';
    function tell(key, total) {
      if (key === said) return;
      said = key;
      clearTimeout(saying);
      if (!key || isRehearsing()) return;
      const { siteLang } = prefs.get();
      saying = setTimeout(() => announce(appTIn(siteLang, 'search_result_count', total)), SETTLE_MS);
    }

    let actions = [];
    function result(book, on, why) {
      const card = document.createElement('div');
      card.className = 'wn-result';
      card.dataset.book = book.id;
      const press = document.createElement('button');
      press.type = 'button';
      press.dataset.act = 'picker-book';
      const text = line('wn-result-text');
      const meta = line('wn-result-meta');
      meta.append(line('ap-t-label-small wn-accent', t(BOOK_STATUS[book.status])), line('ap-t-label-small', durationLabel(t, book.duration)));
      text.append(line('ap-t-title-medium ap-clamp-2', book.title, book), ...why.map((x) => line('ap-t-body-small wn-accent', x)));
      if (on) text.append(line('ap-t-label-small wn-accent ap-clamp-2', on));
      text.append(line('ap-t-body-small ap-ellipsis', authorOf(t, book), book.author && book));
      const reader = readerOf(t, book);
      if (reader) text.append(line('ap-t-body-small ap-clamp-2', reader));
      text.append(meta);
      press.append(coverOf(book), text);
      bookPress(press, phone, () => phone.navigate('book', { bookId: book.id, from: 'queue-picker' }), book.id);
      const place = line('wn-place');
      const add = button('ap-outlined', 'picker-add', t('queue_add_title'), book.title);
      add.dataset.book = book.id;
      onTap(add, () => queue.add(book.id));
      const fix = repair(phone, lib);
      actions.push(() => {
        const at = queue.placeOf(book.id);
        const had = document.activeElement === add;
        fix.hidden = !lib.isLeaving(book.id);
        place.hidden = !at;
        add.hidden = at > 0 || !fix.hidden;
        if (at) setText(place, t('queue_position', at));
        if (had && add.hidden) press.focus({ preventScroll: true });
      });
      card.append(press, place, fix, add);
      return card;
    }

    let list = '';
    function refresh() {
      const { message: now, books } = queue.view();
      message.draw(now);
      const shelves = shelvesFor(lib);
      const shelf = shelves.find((x) => x.id === mine.shelfId) ?? null; // gone or being deleted: all shelves again
      setAttr(ui.all, 'aria-pressed', String(!shelf));
      setAttr(ui.shelf, 'aria-pressed', String(Boolean(shelf)));
      ui.shelf.hidden = !shelves.length;
      setText(ui.shelfName, shelf ? shelfName(phone, shelf) : t('shelves_choose'));
      setAttr(ui.shelfName, 'lang', shelf && !shelf.nameKey ? prefs.get().siteLang : null);
      if (ui.input.value !== mine.query) ui.input.value = mine.query;

      const query = mine.query.trim();
      const all = query ? findBooks(books, query, lib) : books.length ? [['titles', books]] : [];
      const groups = shelf ? all.map(([name, found]) => [name, found.filter((b) => shelf.bookIds.includes(b.id))]).filter(([, found]) => found.length) : all;
      const size = (x) => x.reduce((sum, [, found]) => sum + found.length, 0);
      const total = size(groups);
      const outside = size(all) - total;
      tell(query && [query, shelf?.id].join('|'), total);
      const own = shelves.filter((x) => !x.system);
      const key = JSON.stringify([query, shelf?.id, outside, groups.map(([name, found]) => [name, found.map((b) => [b.id, b.title, b.author, b.status])]), own.map((x) => [shelfName(phone, x), x.bookIds])]);
      if (key !== list) {
        list = key;
        actions = [];
        ui.found.replaceChildren(line('wn-muted', t('search_result_count', total)));
        if (!total) ui.found.append(...nothing(books, query, shelf, outside));
        for (const [name, found] of groups) {
          ui.found.append(line('ap-t-label-small wn-accent wn-group', t(GROUPS[name])));
          for (const book of found) ui.found.append(result(book, own.filter((x) => x.bookIds.includes(book.id)).map((x) => shelfName(phone, x)).join(' · '), name === 'metadata' ? matchOf(t, book, query, lib) : []));
        }
        for (const action of actions) action();
        ui.results.scrollTop = mine.top;
      } else replaceMoved(ui.results, [...ui.found.children], () => { for (const action of actions) action(); });
    }
    /** A narrower shelf without results says how many there are elsewhere. */
    function nothing(books, query, shelf, outside) {
      const parts = [];
      if (outside > 0) parts.push(line('ap-t-title-medium', t('search_other_count', outside)));
      else {
        parts.push(line('ap-t-title-large', t('search_empty_title')));
        const near = query && nearQuery(books, query);
        if (near) {
          const word = button('ap-text-btn', 'picker-suggestion', t('search_suggest_query', near));
          onTap(word, () => type(near));
          parts.push(word);
        }
        parts.push(line('wn-muted', t('local_search_empty')));
      }
      if (shelf) {
        const wide = button('ap-text-btn', 'picker-search-all', t('queue_search_all'));
        onTap(wide, () => pickShelf(phone, null));
        parts.push(wide);
      }
      return parts;
    }

    mine.changed = refresh;
    refresh();
    ui.results.addEventListener('scroll', () => { mine.top = ui.results.scrollTop; }, { passive: true });
    const off = follow(lib, queue, refresh);
    return {
      back,
      update: refresh,
      unmount() { off(); clearTimeout(saying); if (mine.changed === refresh) mine.changed = null; },
    };
  },
});

/* ---------- "Choose shelf": which shelf the picker lists ---------- */

let fields = 0;
registerSheet('shelf-picker', {
  className: 'ap-draggable wn-shelves',
  draggable: true,
  label: (phone) => phone.t('shelves_choose'),
  mount(el, phone) {
    const { t } = phone;
    const lib = libraryFor(phone);
    const chosen = shelvesFor(lib).find((x) => x.id === pickerOf(phone).shelfId)?.id ?? null;
    const id = `wn-shelf-${++fields}`;
    const ui = render(el, `
<div class="ap-grab" data-grab data-act="sheet-handle"><span class="ap-handle ap-handle-m3"></span></div>
<div class="wn-shelves-head"><p class="ap-t-title-large">${t('shelves_choose')}</p><button type="button" class="ap-btn ap-circle" data-act="shelf-picker-close" data-ref="close" aria-label="${t('action_close')}">${icon('close', 20)}</button></div>
<div class="ap-field"><input id="${id}" type="text" maxlength="100" autocomplete="off" spellcheck="false" enterkeyhint="search" data-act="shelf-picker-field" data-ref="input"><label for="${id}">${t('queue_shelf_search')}</label></div>
<div class="wn-shelves-list" data-scroll data-ref="list" role="radiogroup" aria-label="${t('shelves_choose')}"></div>`);
    const close = () => phone.closeSheet('shelf-picker');
    onTap(ui.close, close);
    let leaving = false; // the rows keep their places while the sheet goes down
    function row(act, name, on, shelfId, own) {
      const el = document.createElement('button');
      el.type = 'button';
      el.className = 'ap-pick';
      el.dataset.act = act;
      if (shelfId) el.dataset.shelf = shelfId;
      el.setAttribute('role', 'radio');
      el.setAttribute('aria-checked', String(on));
      el.innerHTML = '<i class="ap-ring"></i>';
      const label = line('', name);
      if (own) label.lang = prefs.get().siteLang;
      el.append(label);
      onTap(el, () => { leaving = true; close(); pickShelf(phone, shelfId); });
      return el;
    }
    let shown = '';
    function refresh() {
      if (leaving) return;
      const term = spelling(ui.input.value.trim());
      const shelves = shelvesFor(lib).sort((a, b) => (b.id === chosen) - (a.id === chosen)).map((x) => ({ id: x.id, name: shelfName(phone, x), own: !x.nameKey })).filter((x) => spelling(x.name).includes(term));
      const key = JSON.stringify([term, shelves]);
      if (key === shown) return;
      shown = key;
      ui.list.replaceChildren(...(term ? [] : [row('shelf-picker-all', t('search_all_shelves'), !chosen, null)]),
        ...(shelves.length ? [] : [line('wn-muted', t('queue_shelf_missing'))]),
        ...shelves.map((x) => row('shelf-picker-shelf', x.name, x.id === chosen, x.id, x.own)));
      ui.list.scrollTop = 0;
      fits();
    }
    const fits = () => setAttr(ui.list, 'data-fits', ui.list.scrollHeight <= ui.list.clientHeight + 1);
    ui.input.addEventListener('input', refresh);
    ui.input.addEventListener('keydown', (event) => { if (event.key === 'Enter' && !event.isComposing) { event.preventDefault(); hideKeyboard(ui.input); } });
    refresh();
    const observer = new ResizeObserver(fits);
    observer.observe(ui.list);
    const off = lib.subscribe(refresh);
    return { unmount() { off(); observer.disconnect(); } };
  },
});

/* ---------- "Restore suggestions": what would leave and what would come ---------- */

registerSheet('queue-replace', {
  className: 'ap-draggable wn-replace',
  draggable: true,
  label: (phone) => phone.t('queue_restore_suggestions'),
  mount(el, phone, opts) {
    const { t } = phone;
    const queue = queueFor(libraryFor(phone));
    // Frozen while the sheet is open, as in the app: listening may go on meanwhile.
    opts.frozen ??= (({ entries, proposed }) => ({ entries: entries.map((e) => e.book), proposed: proposed.map((e) => e.book) }))(queue.view());
    const { entries, proposed } = opts.frozen;
    const ui = render(el, `
<div class="ap-grab" data-grab data-act="sheet-handle"><span class="ap-handle ap-handle-m3"></span></div>
<div class="wn-replace-list" data-scroll data-ref="scroll"><p>${t('queue_replacement_detail')}</p>
  <button type="button" class="ap-btn ap-outlined" data-act="queue-keep" data-ref="keep">${t('queue_keep_mine')}</button>
  <button type="button" class="ap-btn ap-filled" data-act="queue-replace" data-ref="replace">${t('queue_replace')}</button>
</div>`);
    const add = (className, ...parts) => { const p = document.createElement('p'); p.className = className; p.append(...parts); ui.keep.before(p); };
    const leaving = entries.filter((book) => !proposed.some((b) => b.id === book.id));
    if (leaving.length) add('ap-t-title-medium', t('queue_will_remove'));
    for (const book of leaving) add('wn-leaving', line('', book.title, book));
    add('ap-t-title-medium', t('queue_proposed'));
    proposed.forEach((book, i) => add('wn-coming', `${i + 1}. `, line('', book.title, book)));
    const close = () => phone.closeSheet('queue-replace');
    onTap(ui.keep, close);
    onTap(ui.replace, () => {
      close();
      queue.replace({ current: entries.map((b) => b.id), proposed: proposed.map((b) => b.id) });
    });
    const fits = () => setAttr(ui.scroll, 'data-fits', ui.scroll.scrollHeight <= ui.scroll.clientHeight + 1);
    const observer = new ResizeObserver(fits);
    observer.observe(ui.scroll);
    return { unmount: () => observer.disconnect() };
  },
});
