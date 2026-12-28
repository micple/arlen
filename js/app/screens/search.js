/** Search (SearchScreen.kt; docs/spec2/1-library.md 1.17): results while you type, on this shelf or on all of them. */
import '../library/strings.js';
import { prefs } from '../../site/prefs.js';
import { announce, appTIn, engine, icon, isRehearsing, markLang, onTap, registerScreen, render, setAttr, setText, tagLabel } from '../index.js';
import { hideKeyboard } from '../focus.js';
import { authorOf, bookPress, cover, durationLabel, follow, radioGroup } from '../library/parts.js';
import { spelling } from '../library/facts.js';
import { ALL, libraryFor, narratorOf, organizer, shelfName } from '../library/store.js';

/** The app's search index splits text into words, without case and accents (searchSpelling). */
const words = (text) => spelling(text).match(/[\p{L}\p{N}]+/gu) ?? [];
const startsOne = (own, q) => own.some((w) => w.startsWith(q));

/**
 * Every typed word must begin some word of the title, the author, the narrator, a tag, the folder or the genre.
 * detailsOf(book) → { folder, genreWords } (lib.detailsOf); without it folders and genres are not looked at.
 */
export function findBooks(books, query, tagsOf = organizer.tagsOf, detailsOf = () => ({})) {
  const typed = words(query);
  const groups = { titles: [], authors: [], narrators: [], metadata: [] };
  if (!typed.length) return groups;
  const hits = (text) => { const own = words(text); return typed.map((q) => startsOne(own, q)); };
  for (const book of [...books].sort((a, b) => a.title.localeCompare(b.title))) {
    const { folder = '', genreWords = '' } = detailsOf(book);
    const fields = { titles: hits(book.title), authors: hits(book.author), narrators: hits(narratorOf(book)), metadata: hits([...tagsOf(book).map((tag) => tagLabel(tag)), folder ?? '', genreWords].join(' ')) };
    if (!typed.every((_, i) => Object.values(fields).some((f) => f[i]))) continue;
    groups[Object.keys(fields).find((name) => fields[name].every(Boolean)) ?? 'metadata'].push(book);
  }
  // A whole word stands above the beginning of one (SearchUiState.ranked).
  const same = (text) => words(text).join(' ') === typed.join(' ');
  const rank = (b) => {
    if (same(b.title)) return 0;
    if (same(b.author) || same(narratorOf(b))) return 1;
    const own = words(`${b.title} ${b.author ?? ''} ${narratorOf(b) ?? ''}`);
    return typed.every((q) => own.includes(q)) ? 2 : typed.every((q) => startsOne(own, q)) ? 3 : 4;
  };
  for (const list of Object.values(groups)) list.sort((a, b) => rank(a) - rank(b));
  return groups;
}

/** Why a book of the last group was found, as the app words it (matchMetadata): 'Folder · a › b', 'Genre · x', '#tag'. */
function reasonsOf(t, query, tags, { folder, genre, genreWords }) {
  const typed = words(query);
  const fits = (text) => words(text).some((w) => typed.some((q) => w.startsWith(q)));
  const mine = tags.filter(fits);
  return [folder && fits(folder) && `${t('ux_folder')} · ${folder}`, genre && fits(genreWords) && `${t('ux_genre')} · ${genre}`, mine.length && mine.map((tag) => `#${tag}`).join(' ')].filter(Boolean);
}

/** One letter too many, too few, another, or two in the wrong order. */
function oneEdit(a, b) {
  if (Math.abs(a.length - b.length) > 1) return false;
  const n = Math.min(a.length, b.length);
  let i = 0;
  while (i < n && a[i] === b[i]) i += 1;
  if (i === n) return a.length !== b.length;
  if (a.length > n) return a.slice(i + 1) === b.slice(i);
  if (b.length > n) return b.slice(i + 1) === a.slice(i);
  return a.slice(i + 1) === b.slice(i + 1) || (a[i] === b[i + 1] && a[i + 1] === b[i] && a.slice(i + 2) === b.slice(i + 2));
}
/** "Did you mean": the query with one word put right, when all its other words are in the same book (suggestSearch). */
export function suggestion(query, books) {
  const tokens = [...query.matchAll(/[\p{L}\p{N}]+/gu)];
  const typed = tokens.map(([word]) => spelling(word));
  const word = /^\p{L}{3,}$/u;
  let best = null;
  let most = -1;
  for (const book of books) {
    const own = [book.title, book.author, narratorOf(book)].flatMap((text) => String(text ?? '').match(/[\p{L}\p{N}]+/gu) ?? []);
    const plain = own.map(spelling);
    const wrong = typed.map((w, i) => i).filter((i) => !startsOne(plain, typed[i]));
    if (wrong.length !== 1 || !word.test(typed[wrong[0]])) continue;
    const typo = typed[wrong[0]];
    plain.forEach((candidate, i) => {
      if (!word.test(candidate) || !oneEdit(typo, candidate)) return;
      const score = typed.filter((w) => plain.includes(w)).length * 2 + Number(candidate[0] === typo[0]);
      const at = tokens[wrong[0]].index;
      const text = query.slice(0, at) + own[i] + query.slice(at + tokens[wrong[0]][0].length);
      if (score > most && text.length <= 120) { best = text; most = score; }
    });
  }
  return best;
}

const GROUPS = [['titles', 'search_group_titles'], ['authors', 'search_group_authors'], ['narrators', 'search_group_narrators'], ['metadata', 'search_group_metadata']];
const STATUS = { finished: 'book_status_finished', started: 'book_status_in_progress', new: 'book_status_not_started' };
/** What was found is said once the visitor has stopped typing: once, however many phones show this search. */
const SETTLE_MS = 700;
let said = null;
let saying = 0;
export function tell(search, count) {
  if (search === said) return;
  said = search;
  clearTimeout(saying);
  if (search === null || isRehearsing()) return;
  const { siteLang } = prefs.get();
  saying = setTimeout(() => announce(count ? appTIn(siteLang, 'search_result_count', count) : appTIn(siteLang, 'search_empty_title')), SETTLE_MS);
}

const focused = new WeakSet(); // a language change draws the screen again; it must not take the focus twice

/** The tab search was opened from: Back returns there, also after a visit to a book. */
const cameFrom = new WeakMap();

registerScreen('search', {
  mount(el, phone, opts) {
    const { t } = phone;
    const lib = libraryFor(phone, opts);
    const ui = render(el, `
<div class="lib-search">
  <div class="lib-search-top"><button type="button" class="ap-btn ap-circle ap-plain" data-act="search-back" data-ref="back" aria-label="${t('account_back')}">${icon('chevron-left', 20)}</button>
    <div class="lib-field">${icon('search', 19)}<input type="search" maxlength="120" autocomplete="off" autocapitalize="off" spellcheck="false" enterkeyhint="search" data-act="search-field" data-ref="input" placeholder="${t('local_search_field')}" aria-label="${t('local_search_field')}"></div></div>
  <div class="lib-scope" data-ref="scope">
    <button type="button" class="ap-btn lib-chip" data-act="scope-shelf" data-ref="here"><span class="lib-chip-check">${icon('check', 16)}</span><span class="ap-clamp-2" data-ref="hereName"></span><span data-ref="hereCount"></span></button>
    <button type="button" class="ap-btn lib-chip" data-act="scope-all" data-ref="everywhere"><span class="lib-chip-check">${icon('check', 16)}</span><span class="ap-clamp-2">${t('search_all_shelves')}</span><span data-ref="allCount"></span></button>
  </div>
  <p class="lib-scope-all" data-ref="scopeAll">${t('search_all_shelves')}</p>
  <div class="lib-results" data-scroll data-ref="results"></div>
</div>`);
    if (opts.from) cameFrom.set(phone, opts.from);
    const back = () => { phone.show(cameFrom.get(phone) ?? 'library'); return true; };
    onTap(ui.back, back);
    onTap(ui.here, () => scope(false));
    onTap(ui.everywhere, () => scope(true));
    const markScope = radioGroup(ui.scope, t('library_find'));
    const scope = (everywhere) => { ui.results.scrollTop = 0; lib.set({ everywhere }); };
    ui.input.value = lib.state.query;
    ui.input.addEventListener('input', () => { ui.results.scrollTop = 0; lib.set({ query: ui.input.value }); });
    ui.input.addEventListener('keydown', (event) => {
      if (event.key === 'Enter' && !event.isComposing) { event.preventDefault(); hideKeyboard(ui.input); }
      if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); back(); }
    });
    if (!phone.scripting && !lib.state.query && !focused.has(opts) && el.getRootNode().activeElement !== document.body) {
      focused.add(opts);
      setTimeout(() => { if (el.isConnected && !phone.scripting) ui.input.focus({ preventScroll: true }); });
    }

    function result(book, on, why) {
      const card = document.createElement('button');
      card.type = 'button';
      card.className = 'lib-result';
      card.dataset.act = 'result';
      card.dataset.book = book.id;
      const r = render(card, `<span class="lib-result-text"><span class="ap-t-title-medium ap-clamp-2" data-ref="title"></span><span class="lib-result-why" data-ref="why"></span><span class="lib-label is-accent ap-clamp-2" data-ref="on"></span><span class="ap-ellipsis lib-result-by" data-ref="author"></span><span class="ap-clamp-2 lib-result-by" data-ref="reader"></span>
<span class="lib-result-meta"><span class="lib-label is-accent">${t(STATUS[book.status])}</span><span class="lib-label">${durationLabel(t, book.duration)}</span></span></span>`);
      const reader = narratorOf(book);
      setText(r.title, book.title);
      markLang(r.title, book);
      if (book.author) markLang(r.author, book);
      setText(r.why, why.join('\n'));
      r.why.hidden = !why.length;
      setText(r.on, on);
      r.on.hidden = !on;
      setText(r.author, authorOf(t, book));
      setText(r.reader, reader ? t('narrated_by', reader) : '');
      r.reader.hidden = !reader;
      card.prepend(cover(book));
      bookPress(card, phone, () => {
        lib.rememberSearch();
        phone.navigate('book', { bookId: book.id, from: 'search' });
      }, book.id);
      return card;
    }

    let drawn = '';
    function refresh() {
      const { query, everywhere, recents } = lib.state;
      const v = lib.view(engine.state);
      const shelves = lib.allShelves(engine.state);
      const books = lib.booksOf();
      const every = shelves[0].bookIds.map((id) => books.find((b) => b.id === id)).filter(Boolean);
      // On "All books" without filters there is nothing narrower to choose.
      const single = v.shelf.id === ALL && !v.filters;
      const wide = everywhere || single;
      const blank = !query.trim();
      const all = findBooks(every, query, lib.tagsOf, lib.detailsOf);
      const ids = new Set(v.books.map((b) => b.id));
      const here = Object.fromEntries(Object.entries(all).map(([name, list]) => [name, list.filter((b) => ids.has(b.id))]));
      const size = (groups) => Object.values(groups).reduce((sum, list) => sum + list.length, 0);
      ui.scope.hidden = single;
      ui.scopeAll.hidden = !single;
      setText(ui.hereName, [shelfName(phone, v.shelf), v.saved?.name ?? (v.filters > 0 && t('library_filters'))].filter(Boolean).join(' · '));
      setText(ui.hereCount, String(blank ? v.books.length : size(here)));
      setText(ui.allCount, String(blank ? every.length : size(all)));
      markScope(wide ? ui.everywhere : ui.here);
      if (ui.input.value !== query) ui.input.value = query;

      const groups = wide ? all : here;
      tell(blank ? null : [query.trim(), wide, v.shelf.id].join('|'), size(groups));
      const key = JSON.stringify([query.trim(), wide, blank && recents, v.shelf.id, Object.values(groups).map((list) => list.map((b) => [b.id, b.status, b.title, b.author])), every.map((b) => lib.tagsOf(b).map((name) => tagLabel(name)))]);
      if (key === drawn) return;
      drawn = key;
      const list = ui.results;
      list.textContent = '';
      if (blank) {
        list.innerHTML = `<div class="lib-hint"><p class="ap-t-title-large">${t('search_hint_title')}</p><p class="lib-search-note">${t('local_search_hint')}</p></div>`;
        if (!recents.length) return;
        const head = document.createElement('div');
        head.className = 'lib-recents';
        head.innerHTML = `<p class="lib-label is-accent">${t('search_recent')}</p><button type="button" class="ap-btn ap-text-btn" data-act="clear-recents">${t('action_clear')}</button>`;
        onTap(head.lastElementChild, () => { lib.set({ recents: [] }); if (!phone.scripting) ui.input.focus({ preventScroll: true }); });
        list.firstElementChild.append(head);
        for (const recent of recents) {
          const row = document.createElement('button');
          row.type = 'button';
          row.className = 'lib-recent';
          row.dataset.act = 'recent-search';
          row.textContent = recent;
          onTap(row, () => { lib.set({ query: recent }); if (!phone.scripting) ui.input.focus({ preventScroll: true }); });
          list.firstElementChild.append(row);
        }
        return;
      }
      const inner = document.createElement('div');
      inner.className = 'lib-found';
      list.append(inner);
      const typed = query.trim().toLowerCase();
      const counts = new Map();
      for (const b of wide ? every : v.books) for (const name of lib.tagsOf(b)) if (tagLabel(name).toLowerCase().includes(typed)) counts.set(name, (counts.get(name) ?? 0) + 1);
      if (counts.size) {
        const tags = document.createElement('div');
        tags.innerHTML = `<p class="lib-label is-accent">${t('search_matching_tags')}</p><div class="lib-tags"></div>`;
        for (const [name, count] of counts) {
          const chip = document.createElement('button');
          chip.type = 'button';
          chip.dataset.act = 'tag';
          chip.textContent = t('search_tag_result', tagLabel(name), count);
          onTap(chip, () => {
            if (wide) { lib.selectShelf(ALL); lib.set({ tag: name }); } else lib.set({ tags: [...new Set([...v.rules.tags, name])] });
            phone.show('library');
          });
          tags.lastElementChild.append(chip);
        }
        inner.append(tags);
      }
      const total = size(groups);
      if (!total) {
        const none = document.createElement('div');
        none.className = 'lib-none';
        const elsewhere = wide ? 0 : size(all);
        const corrected = !elsewhere && !counts.size ? suggestion(query, every) : null;
        none.innerHTML = `${elsewhere ? `<p class="ap-t-title-medium">${t('search_other_count', elsewhere)}</p>` : `<p class="ap-t-title-large">${t('search_empty_title')}</p>${corrected ? '<button type="button" class="ap-btn ap-text-btn" data-act="search-suggestion"></button>' : ''}<p class="lib-search-note">${t('local_search_empty')}</p>`}${wide ? '' : `<button type="button" class="ap-btn ap-text-btn" data-act="widen">${t('facets_show_all')}</button>`}`;
        const typeOn = () => { if (!phone.scripting) ui.input.focus({ preventScroll: true }); };
        const fix = none.querySelector('[data-act="search-suggestion"]');
        if (fix) { setText(fix, t('search_suggest_query', corrected)); onTap(fix, () => { lib.set({ query: corrected }); typeOn(); }); }
        const widen = none.querySelector('[data-act="widen"]');
        if (widen) onTap(widen, () => { scope(true); typeOn(); });
        inner.append(none);
        return;
      }
      inner.insertAdjacentHTML('beforeend', `<p class="lib-search-note">${t('search_result_count', total)}</p>`);
      for (const [name, label] of GROUPS) {
        if (!groups[name].length) continue;
        inner.insertAdjacentHTML('beforeend', `<p class="lib-label is-accent lib-group">${t(label)}</p>`);
        for (const book of groups[name]) {
          inner.append(result(book, shelves.filter((x) => !x.system && x.bookIds.includes(book.id)).map((x) => shelfName(phone, x)).join(' · '),
            name === 'metadata' ? reasonsOf(t, query, lib.tagsOf(book).map((tag) => tagLabel(tag)), lib.detailsOf(book)) : []));
        }
      }
    }
    const off = follow(lib, refresh);
    return { update: refresh, back, unmount: off };
  },
});
