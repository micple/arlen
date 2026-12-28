/** The four picks of a first run and the list of the whole catalogue, with the sheet of languages (PublicCatalogList.kt). */
import { icon, langTag, markLang, registerSheet, setAttr, setText, upper } from '../index.js';
import { hideKeyboard } from '../focus.js';
import { durationLabel } from '../library/parts.js';
import { libraryFor } from '../library/store.js';
import { genreName, languageChoices, languageName, ownLanguage, plain, view } from './browse.js';
import { arrived, FILES, filesFor, find, index, loadAll, titleOf, works } from './data.js';
import { bookFrom, button, circle, coverSlot, heading, hint, isStarted, listen, make, progressView } from './pieces.js';
import { downloadsOf } from './store.js';

const POPULAR = 4; // genres in sight before "More"
const CHUNK = 30; // cards drawn at once; the next ones come before the listener gets there

/* ---------- shared with the recording page ---------- */

export const coverOf = (work, recording, width) => coverSlot(width, bookFrom({ ...recording, title: titleOf(work), author: work.author, lang: work.lang }));
export const dramatized = (t, work) => (work.dramatic ? t('ux_browse_dramatized') : null);
export const factsLine = (parts) => make('p', 'cat-facts', parts.filter(Boolean).join(' · '));

/** "Listen to a sample", "Stop sample". `play` when a press may first have to ask for a reader. → { el, refresh() } */
export function sampleButton(ctx, work, recording, { wide = false, name = titleOf(work), play = () => ctx.toggleSample(work, recording) } = {}) {
  const { t } = ctx;
  const size = wide ? 18 : 15;
  const el = button('catalog-sample', wide ? 'ap-wide' : 'cat-sample', '', play);
  el.dataset.recording = recording.id;
  let drawn;
  return {
    el,
    refresh() {
      const phase = ctx.sampling(recording.id);
      if (phase === drawn) return;
      drawn = phase;
      const label = t(phase ? 'catalog_stop' : 'ux_catalog_sample');
      el.innerHTML = phase === 'loading' ? `<i class="ap-spinner" style="--size:${size}px"></i>` : icon(phase ? 'pause' : 'play', size);
      el.append(make('span', '', label));
      el.setAttribute('aria-label', `${label}, ${name}${phase === 'loading' ? `, ${t('listen_loading_sample')}` : ''}`);
    },
  };
}
/** A line of a list for one download: the progress, or "Downloaded". → { el, step() } */
export function downloadLine(ctx, id) {
  const { t, dl } = ctx;
  if (dl.readyOf(id)) {
    const el = make('p', 'cat-done');
    el.innerHTML = icon('check', 15);
    el.append(t('ux_catalog_ready'));
    return { el, step() {} };
  }
  const line = progressView(ctx.phone, dl, { compact: true });
  const step = () => { const job = dl.job(id); if (job) line.set(job); };
  step();
  return { el: line.el, step };
}
const readBy = (t, reader) => `${t('catalog_read_by')} ${reader === '*' ? t('catalog_readers') : reader}`;

/* ---------- pieces of the list ---------- */

function searchField(act, label, value, change, clearLabel) {
  const el = make('div', 'cat-search');
  el.innerHTML = icon('search', 20);
  const input = make('input');
  Object.assign(input, { type: 'text', placeholder: label, value, maxLength: 120, autocomplete: 'off', spellcheck: false, enterKeyHint: 'search' });
  input.dataset.act = act;
  input.setAttribute('aria-label', label);
  const clear = circle(`${act}-clear`, clearLabel, icon('close', 19), () => { input.value = ''; tell(); input.focus({ preventScroll: true }); }, '');
  const tell = () => { clear.hidden = !input.value; change(input.value); };
  clear.hidden = !value;
  input.addEventListener('input', tell);
  input.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' && !event.isComposing) { event.preventDefault(); hideKeyboard(input); }
    if (event.key === 'Escape' && input.value) { event.preventDefault(); event.stopPropagation(); clear.click(); }
  });
  el.append(input, clear);
  return { el, input, set(text) { input.value = text; clear.hidden = !text; } };
}

/** "Audiobooks in English": names the language of the recordings, not of the app. */
function languageButton(ctx, clear) {
  const { t, phone, dl, s } = ctx;
  const row = make('div', 'cat-language');
  const pick = button('catalog-languages', 'ap-text-btn ap-with-icon', ' ', () => phone.openSheet('catalog-languages', { single: !clear }), '');
  pick.insertAdjacentHTML('beforeend', icon('down', 18));
  setAttr(pick, 'aria-haspopup', 'dialog');
  const other = clear ? button('catalog-clear-languages', 'ap-text-btn', ' ', clear) : null;
  row.append(...[pick, other].filter(Boolean));
  return {
    el: row,
    refresh() {
      const { languages } = dl.state;
      const names = languages.map((code) => (index() ? languageName(phone.lang, code) : code));
      const others = Boolean(clear) && s.others;
      const [only] = languages;
      const label = others ? t('catalog_temporary') : !languages.length ? t('catalog_all_languages')
        : languages.length === 1 && (only === 'en' || only === 'pl') ? t(`ux_browse_language_${only}`)
          : t('ux_browse_language_other', names.slice(0, 3).join(', ') + (names.length > 3 ? ` +${names.length - 3}` : ''));
      setText(pick.firstElementChild, label);
      // The visible words come first, so that speech input finds them; the names that did not fit follow.
      pick.setAttribute('aria-label', [label, ...(others ? [] : names.slice(3)), t('catalog_language')].join(', '));
      if (!other) return;
      other.hidden = !languages.length;
      setText(other.firstElementChild, t(others ? 'action_undo' : 'listen_show_all_languages'));
    },
  };
}

/** One title. Its card offers a single next step; the readers and the download are on its page. */
function workCard(ctx, work) {
  const { t, phone, dl } = ctx;
  const several = work.recordings.length > 1;
  const [first] = work.recordings;
  const openIt = () => ctx.push({ page: 'recording', id: first.id, work: true });
  const open = button('work', 'cat-open', '', openIt);
  open.dataset.work = work.id;
  open.setAttribute('aria-label', [titleOf(work), work.author].filter(Boolean).join(', '));
  const title = make('p', 'cat-title', titleOf(work));
  markLang(title, work);
  const head = make('div', 'cat-title-row', [title]);
  head.insertAdjacentHTML('beforeend', icon('chevron-right', 17));
  const status = make('div', 'cat-status');
  const action = make('div', 'cat-action');
  const el = make('div', 'cat-work', [open, coverOf(work, first, 74), make('div', 'cat-text', [
    head, status, work.author && make('p', 'cat-author ap-clamp-2', work.author),
    !several && first.reader && make('p', 'cat-reader ap-clamp-2', readBy(t, first.reader)),
    factsLine([languageName(phone.lang, work.lang), !several && first.seconds && durationLabel(t, first.seconds), dramatized(t, work)]),
    several && factsLine([t('ux_browse_recordings', work.recordings.length)]),
    action,
  ])]);
  const sample = sampleButton(ctx, work, first, { play: () => (several ? openIt() : ctx.toggleSample(work, first)) });
  let drawn = '';
  let lines = [];
  return {
    el,
    step() { for (const line of lines) line.step(); },
    refresh() {
      const ready = work.recordings.map((x) => dl.readyOf(x.id)).filter(Boolean).sort((a, b) => b.book.playedAt - a.book.playedAt)[0] ?? null;
      const jobs = [ready?.id, ...work.recordings.map((x) => x.id).filter((id) => dl.job(id))].filter(Boolean);
      const key = `${jobs}|${ready && isStarted(ready.book)}`;
      if (key !== drawn) {
        drawn = key;
        lines = jobs.map((id) => downloadLine(ctx, id));
        status.replaceChildren(...jobs.flatMap((id, i) => [several && make('p', 'cat-reader', readBy(t, work.recordings.find((x) => x.id === id).reader)), lines[i].el].filter(Boolean)));
        action.replaceChildren(ready ? button('catalog-play', 'ap-wide is-primary', t(isStarted(ready.book) ? 'detail_resume' : 'catalog_listen'), () => listen(phone, ready.book.id), icon('play', 18)) : sample.el);
      }
      for (const line of lines) line.step();
      if (!ready) sample.refresh();
    },
  };
}

/** "Loading the catalogue", or "Try again" when a file did not come. */
function waiting(ctx, failed, again) {
  return make('div', 'cat-wait', [failed ? button('catalog-retry', 'ap-wide', ctx.t('catalog_retry'), again, icon('refresh', 18)) : hint(ctx.t('catalog_loading'))]);
}

/* ---------- Start ---------- */

export function startPage(ctx, entry) {
  const { t, phone, dl } = ctx;
  const language = languageButton(ctx, null);
  const list = make('div', 'cat-scroll cat-picks');
  list.dataset.scroll = '';
  const cards = make('div', 'cat-cards');
  list.append(make('div', '', [heading(t('ux_browse_start_title'), 26), language.el]), cards);
  const el = make('div', '', [list, make('div', 'cat-pinned', [button('catalog-show-all', 'ap-wide', t('ux_browse_full_catalog'), () => ctx.push({ page: 'home' }), icon('books', 18))])]);
  let drawn = null;
  let failed = false;

  const own = () => {
    const all = index().languages;
    const [code = ownLanguage(phone.lang)] = dl.state.languages;
    return all.find((x) => x.code === code) ?? all.find((x) => x.code === 'en');
  };
  function pick({ id, genre }) {
    const { work, recording } = find(id);
    const title = make('span', 'cat-title', titleOf(work));
    markLang(title, work);
    const card = button('catalog-pick', 'cat-pick', '', () => ctx.push({ page: 'recording', id }));
    card.dataset.recording = id;
    card.append(coverOf(work, recording, 68), make('span', 'cat-text', [
      make('span', 'cat-genre', upper(phone.lang, genreName(phone.lang, genre))), title, make('span', 'cat-author ap-clamp-2', work.author),
      make('span', 'cat-facts', [languageName(phone.lang, work.lang), durationLabel(t, recording.seconds)].join(' · ')),
    ]));
    return card;
  }
  async function draw() {
    language.refresh();
    const key = String(dl.state.languages);
    if (drawn === key) return;
    drawn = key;
    if (!index() || !arrived(own().startFiles)) {
      cards.replaceChildren(waiting(ctx, false));
      try { await loadAll([]); await loadAll(own().startFiles); } catch { failed = true; }
      if (drawn !== key) return;
      if (failed) { failed = false; cards.replaceChildren(waiting(ctx, true, () => { drawn = null; draw(); })); return; }
    }
    language.refresh();
    cards.replaceChildren(...own().starts.map(pick));
  }
  return { el, refresh: draw, leave() { entry.top = list.scrollTop; }, enter() { list.scrollTop = entry.top ?? 0; } };
}

/* ---------- Home ---------- */

export function homePage(ctx, entry) {
  const { t, phone, dl, s } = ctx;
  const title = heading(t('catalog_title'), 26, 'cat-home-title');
  const field = searchField('catalog-query', t('catalog_search'), s.query, (text) => search(text, 120), t('action_clear'));
  const language = languageButton(ctx, () => { if (s.others) { s.others = false; draw(); } else dl.set({ languages: [] }); });
  const line = make('span', 'ap-linear cat-line', [make('i')]);
  line.setAttribute('aria-hidden', 'true');
  const list = make('div', 'cat-scroll cat-results');
  list.dataset.scroll = '';
  const show = button('catalog-show-results', 'ap-wide is-primary', ' ', () => { entry.all = false; drawChips(); list.scrollTop = 0; focusList(); });
  const pinned = make('div', 'cat-pinned is-tight', [show]);
  const el = make('div', '', [title, field.el, language.el, line, list, pinned]);
  const said = make('p', 'cat-hidden');
  said.setAttribute('role', 'status');
  el.append(said);

  const chips = make('div', 'cat-chips');
  let now = null; // the listing on screen
  let cards = [];
  let rest = []; // what is still to be drawn
  let last = null;
  let ask = 0;
  let timer = 0;

  function search(text, wait) {
    s.query = text;
    s.others = false;
    entry.all = false;
    clearTimeout(timer);
    title.hidden = Boolean(text.trim());
    timer = setTimeout(draw, text.trim() ? wait : 0);
  }
  const spoken = () => {
    const own = ownLanguage(phone.lang);
    const { languages } = dl.state;
    return !languages.length || languages.includes(own) ? own : [...languages].sort()[0];
  };

  /** Draws what the query, the languages and the genres ask for; the listing before it stays until its files are here. */
  async function draw() {
    const mine = ++ask;
    const query = s.query.trim();
    language.refresh();
    title.hidden = Boolean(query);
    const files = () => (query ? FILES : filesFor(dl.state.languages));
    if (!index() || !arrived(files())) {
      line.dataset.on = '';
      if (!now) list.replaceChildren(waiting(ctx, false));
      try { await loadAll([]); await loadAll(files()); } catch {
        if (mine !== ask) return;
        delete line.dataset.on;
        now = null;
        list.replaceChildren(waiting(ctx, true, draw));
        return;
      }
      if (mine !== ask) return;
      delete line.dataset.on;
      language.refresh();
    }
    const filter = { query, languages: dl.state.languages, genres: s.genres, others: s.others, preferred: spoken() };
    const key = JSON.stringify(filter);
    if (key === last) return;
    const again = last === null; // drawn anew with the same filter: the place is kept
    last = key;
    now = view(works(), filter);
    drawList();
    if (!again && !entry.all) list.scrollTop = 0;
    if (!again) setText(said, t('search_result_count', now.count));
  }

  function sectionTitle({ kind, language: code }) {
    const lists = now.sections.filter((x) => x.kind === 'top').length;
    if (kind === 'english') return t('ux_browse_english_section');
    if (kind === 'all') return lists ? t('ux_browse_rest') : null;
    if (kind !== 'top') return null;
    if (!s.genres.length) return t(`ux_browse_top_${code}`);
    return t('ux_browse_top_genre') + (lists > 1 ? ` · ${languageName(phone.lang, code)}` : '');
  }
  function drawList() {
    const query = s.query.trim();
    drawChips();
    cards = [];
    rest = now.sections.flatMap((section) => { const name = sectionTitle(section); return [...(name ? [name] : []), ...section.works]; });
    const top = [chips];
    if (!now.sections.length) {
      const { languages } = dl.state;
      const names = s.others || !languages.length ? t('catalog_all_languages') : languages.map((code) => languageName(phone.lang, code)).join(', ');
      top.push(make('div', 'cat-empty', [
        make('p', 'cat-strong', query ? t('listen_no_results', query) : t('ux_browse_empty')), hint(t('listen_filter_language', names)),
        query && button('catalog-clear-query', 'ap-text-btn', t('listen_clear_query'), clear),
        button('catalog-change-language', 'ap-text-btn', t('listen_change_language'), () => phone.openSheet('catalog-languages', { single: false })),
        s.genres.length > 0 && button('catalog-clear-genres', 'ap-text-btn', t('ux_browse_clear_genres'), () => { s.genres = []; draw(); }),
      ]));
    }
    if (query && now.hidden > 0 && !s.others) {
      top.push(make('div', 'cat-empty', [hint(`${t('catalog_elsewhere')} · ${now.hidden}`), button('catalog-others', 'ap-text-btn', t('catalog_others'), () => { s.others = true; draw(); })]));
    }
    list.replaceChildren(...top);
    more(Math.max(CHUNK, entry.drawn ?? 0));
  }
  function more(n = CHUNK) {
    for (const x of rest.splice(0, n)) {
      if (typeof x === 'string') { list.append(heading(x, 21, 'cat-section')); continue; }
      const card = workCard(ctx, x);
      card.refresh();
      cards.push(card);
      list.append(card.el);
    }
  }
  list.addEventListener('scroll', () => { if (rest.length && list.scrollTop + 3 * list.clientHeight > list.scrollHeight) more(); }, { passive: true });

  function drawChips() {
    if (!now) return;
    const searching = Boolean(s.query.trim());
    const most = searching ? 0 : POPULAR;
    const some = now.genres.filter(({ id }, i) => entry.all || i < most || s.genres.includes(id)); // a chosen one stays in sight: it explains the short list
    chips.replaceChildren(...some.map(({ id, count }) => {
      const on = s.genres.includes(id);
      const chip = button(`genre-${id}`, 'ap-chip cat-chip', `${genreName(phone.lang, id)} (${count})`, () => { s.genres = on ? s.genres.filter((x) => x !== id) : [...s.genres, id]; draw(); }, on ? icon('check', 16) : '');
      chip.setAttribute('aria-pressed', String(on));
      return chip;
    }));
    if (now.genres.length > most) {
      const label = t(entry.all ? 'ux_catalog_less' : searching ? 'ux_browse_genres' : 'ux_browse_more_genres');
      const all = button('catalog-more-genres', 'ap-text-btn ap-with-icon', label, () => { entry.all = !entry.all; drawChips(); });
      if (!entry.all) all.insertAdjacentHTML('beforeend', icon('down', 16));
      setAttr(all, 'aria-expanded', String(Boolean(entry.all)));
      all.setAttribute('aria-label', searching && !entry.all ? label : `${label}, ${t('ux_browse_genres')}`);
      chips.append(all);
    }
    chips.hidden = !now.genres.length;
    pinned.hidden = !(entry.all && now.genres.length);
    setText(show.firstElementChild, t('listen_show_results', new Intl.NumberFormat(langTag(phone.lang)).format(now.count)));
  }
  function focusList() { if (!phone.scripting && el.contains(document.activeElement)) chips.querySelector('button')?.focus({ preventScroll: true }); }
  function clear() { field.set(''); search('', 0); }

  pinned.hidden = true;
  return {
    el, clear,
    refresh() { draw(); for (const card of cards) card.refresh(); },
    step() { for (const card of cards) card.step(); },
    leave() { if (el.hidden) return; entry.top = list.scrollTop; entry.drawn = cards.length + 2; },
    enter() { list.scrollTop = entry.top ?? 0; },
    destroy() { clearTimeout(timer); ask += 1; },
  };
}

/* ---------- the sheet of languages ---------- */

registerSheet('catalog-languages', {
  className: 'ap-on-bg ap-draggable cat-sheet',
  draggable: true,
  label: (phone) => phone.t('catalog_language'),
  mount(el, phone, { single = false }) {
    const { t } = phone;
    const dl = downloadsOf(libraryFor(phone));
    const list = make('div', 'cat-options');
    list.dataset.scroll = '';
    if (single) { list.setAttribute('role', 'radiogroup'); list.setAttribute('aria-label', t('catalog_language')); }
    const grab = make('div', 'ap-grab', [make('i', 'ap-handle ap-handle-m3')]);
    grab.dataset.grab = '';
    const none = make('p', 'cat-none', t('search_result_count', 0));
    const field = searchField('catalog-language-query', t('catalog_query_language'), '', filter, t('action_clear'));
    const clear = button('catalog-deselect', 'ap-text-btn', t('catalog_deselect'), () => dl.set({ languages: [] }));
    el.append(...[
      grab, heading(t('catalog_language'), 23, 'cat-inset'), !single && hint(t('catalog_all_hint'), 'cat-inset'), field.el, none, list,
      !single && make('div', 'cat-sheet-foot', [clear, button('catalog-language-done', 'ap-wide is-primary', t('catalog_done'), () => phone.closeSheet('catalog-languages'))]),
    ].filter(Boolean));
    const rows = index() ? languageChoices(phone.lang).map(({ code, name }) => {
      const row = button(`language-${code}`, 'cat-option', name, () => {
        if (single) { dl.set({ languages: [code] }); phone.closeSheet('catalog-languages'); return; }
        const { languages } = dl.state;
        dl.set({ languages: languages.includes(code) ? languages.filter((x) => x !== code) : [...languages, code] });
      });
      row.setAttribute('role', single ? 'radio' : 'checkbox');
      row.append(make('i', single ? 'ap-ring' : 'ap-box'));
      list.append(row);
      return { row, code, words: plain(`${name} ${code}`) };
    }) : [];
    function filter(text) {
      const query = plain(text);
      for (const { row, words } of rows) row.hidden = !words.includes(query);
      none.hidden = rows.some(({ row }) => !row.hidden);
    }
    function refresh() {
      const { languages } = dl.state;
      for (const { row, code } of rows) setAttr(row, 'aria-checked', String(languages.includes(code)));
      setAttr(clear, 'aria-disabled', languages.length ? null : 'true');
    }
    filter('');
    refresh();
    return { unmount: dl.subscribe(refresh) };
  },
});
