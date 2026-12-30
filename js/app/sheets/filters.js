/**
 * The filter panel (K/ui/LibraryFilterPanel.kt): a copy of the filters is changed here, and only "Show results" applies it.
 *   phone.openSheet('filters', { applied })   applied(changed): after the library shows the results
 * Its lists of folders, genres, authors and tags (LibraryFacetFilters.kt) and the other sheets it leads to come in its place and give it back.
 */
import '../library/filter.strings.js';
import { EDITION } from '../edition.js';
import { announce, heartIcons, icon, markLang, onTap, registerSheet, render, setAttr, setDisabled, setText } from '../index.js';
import { hideKeyboard } from '../focus.js';
import { styles } from '../styles.js';
import { radioGroup } from '../library/parts.js';
import { spelling } from '../library/facts.js';
import { authorLabel, bookBy, categoryLabel, categoryName, folderText, genreLabels, SORT_KEYS, STATUS_KEYS } from '../library/filters.js';
import { genreTerms, libraryFor, NO_FILTERS, organizer, RECENT, ruleCount, shelfName, SORTS, STATUSES } from '../library/store.js';

await styles('filters');
const grab = '<div class="ap-grab" data-grab data-act="sheet-handle"><i class="ap-handle ap-handle-m3"></i></div>';
let fieldId = 0;

/** Opens another sheet from the panel. When the visitor closes that one, the panel comes back as it was, unless something else has opened. */
function detour(phone, opts, name, options, from) {
  let pressed = 0;
  const seen = () => { pressed = performance.now(); };
  const types = ['pointerup', 'keydown', 'click'];
  for (const type of types) phone.el.addEventListener(type, seen, true);
  const off = phone.on('sheet', (sheet) => {
    if (sheet.name !== name || sheet.open) return;
    off();
    for (const type of types) phone.el.removeEventListener(type, seen, true);
    const byVisitor = performance.now() - pressed < 1000;
    queueMicrotask(() => {
      if (byVisitor && !phone.sheet && phone.screen === 'library' && libraryFor(phone).activeShelf().id === opts.draft.shelfId) phone.openSheet('filters', { ...opts, turn: (opts.turn ?? 0) + 1, from });
    });
  });
  phone.openSheet(name, options);
}
/** Names between dots, each in the language of its book: [[text, book | null]]. */
const dotted = (names) => names.flatMap(([text, book], i) => {
  const one = document.createElement('bdi');
  one.textContent = text;
  markLang(one, book);
  return i ? [' · ', one] : [one];
});

registerSheet('filters', {
  className: 'ap-draggable flt-sheet',
  draggable: true,
  label: (phone) => phone.t('library_filters'),
  mount(el, phone, opts) {
    const { t } = phone;
    const lib = libraryFor(phone);
    const draft = (opts.draft ??= lib.filters.draft());
    const open = (opts.open ??= { shelf: false, category: false, sort: false }); // the lists unfolded in the panel
    const own = lib.allShelves().filter((x) => !x.system && x.id !== lib.state.removing?.id);
    const shelf = lib.activeShelf();
    const onMain = shelf.system === true;
    const here = shelfName(phone, shelf);
    const there = lib.filters.options(draft.edited);
    const entry = (act, name, title) => `<button type="button" class="flt-entry" data-act="${act}" data-ref="${name}"><span><span>${title}</span><span data-ref="${name}Value"></span></span>${icon('down', 22)}</button>`;
    const ui = render(el, `${grab}
<div class="flt-head"><p class="ap-t-headline-small">${t('library_filters')}</p><button type="button" class="ap-btn ap-circle ap-plain" data-act="filter-sources" data-ref="sources" aria-label="${t('sources_title')}">${icon('folder', 20)}</button><button type="button" class="ap-btn ap-circle ap-plain" data-act="filters-cancel" data-ref="cancel" aria-label="${t('library_filter_cancel')}">${icon('close', 20)}</button></div>
<div class="flt-body" data-scroll data-ref="body">
  <p class="flt-scope" data-ref="scope"></p>
  <p class="ap-t-title-medium flt-title">${t('library_filter_status')}</p>
  <div class="flt-status" data-ref="status">${STATUSES.map((name) => `<button type="button" class="ap-btn" data-act="status-${name.toLowerCase()}"><i aria-hidden="true">${icon('check', 16)}</i><span>${t(STATUS_KEYS[name])}</span></button>`).join('')}</div>
  <div class="flt-chips">
    <button type="button" class="ap-btn ap-filter" data-act="filter-listened" data-ref="listened"><span>${t('shelf_recent_name')}</span></button>
    <button type="button" class="ap-btn ap-filter" data-act="filter-favorites" data-ref="favorites"><span>${heartIcons(15)}${t('learn_recipe_favorites_name')}</span></button>
  </div>
  <div data-ref="target" hidden>${entry('filter-shelf', 'shelf', t('shelves_choose'))}<div data-ref="shelfList" hidden></div></div>
  <div class="flt-facets">${there.folders.length ? entry('filter-folders', 'folders', t('ux_folder')) : ''}${there.genres.length ? entry('filter-genres', 'genres', t('ux_genres_file')) : ''}${entry('filter-authors', 'authors', t('search_group_authors'))}${entry('filter-tags', 'tags', t('detail_tags'))}
  ${onMain ? `<button type="button" class="ap-btn ap-text-btn flt-link" data-act="filter-choose-shelf" data-ref="choose">${t('shelves_choose')}</button>`
    : `${entry('filter-category', 'category', t('library_filter_collection'))}<div data-ref="categoryBox" hidden><div data-ref="categoryList"></div>
  <div class="flt-links"><button type="button" class="ap-btn ap-text-btn" data-act="manage-categories" data-ref="manage">${t('library_filter_manage_collections')}</button><button type="button" class="ap-btn ap-text-btn" data-act="new-shelf-category" data-ref="create">${t('collections_new')}</button></div></div>`}</div>
  <div class="flt-order"><p data-ref="fixed">${t('recent_listening_order')}</p>
  <div data-ref="sortBox">${entry('library-sort', 'sort', t('library_filter_sort'))}<div data-ref="sortList" hidden></div></div></div>
</div>
<p class="flt-stale" role="alert" data-ref="stale"></p>
<div class="flt-acts"><button type="button" class="ap-btn ap-text-btn" data-act="filters-reset" data-ref="reset">${t('action_clear')}</button><button type="button" class="ap-btn ap-filled" data-act="filters-apply" data-ref="apply"></button></div>`);

    const change = (patch) => { draft.edited = { ...draft.edited, ...patch }; refresh(); };
    const leave = () => phone.closeSheet('filters');
    /** A list of which one is chosen: [[value, label, data-act]]. */
    function radios(box, label, rows, pick) {
      box.innerHTML = rows.map(([, , act]) => `<button type="button" class="ap-pick flt-pick" data-act="${act}"><i class="ap-ring" aria-hidden="true"></i><span></span></button>`).join('');
      rows.forEach(([value, text], i) => {
        setText(box.children[i].lastElementChild, text);
        onTap(box.children[i], () => pick(value));
      });
      const mark = radioGroup(box, label);
      return (value) => {
        const at = rows.findIndex(([x]) => x === value);
        mark(box.children[at]);
        if (at < 0 && box.firstElementChild) box.firstElementChild.tabIndex = 0;
      };
    }
    // Two columns while the longest word fits in one, as the app decides it.
    const fit = new ResizeObserver(() => ui.status.toggleAttribute('data-one', (Math.max(...[...ui.status.children].map((x) => x.lastElementChild.scrollWidth)) + 64) * 2 + 8 > ui.status.clientWidth));
    fit.observe(ui.status);
    const markStatus = radioGroup(ui.status, t('library_filter_status'));
    STATUSES.forEach((name, i) => onTap(ui.status.children[i], () => change({ status: name })));
    const markSort = radios(ui.sortList, t('library_filter_sort'), SORTS.map((name) => [name, t(SORT_KEYS[name]), `library-sort-${name.toLowerCase()}`]), (sort) => change({ sort }));
    const markShelf = radios(ui.shelfList, t('shelves_choose'), [[null, here, 'filter-shelf-all'], ...own.map((x) => [x.id, shelfName(phone, x), 'filter-shelf-option'])], (id) => {
      draft.target = id;
      open.shelf = false;
      refresh();
      ui.shelf.focus({ preventScroll: true }); // the list it was in has folded
    });
    const markCategory = ui.categoryList && radios(ui.categoryList, t('library_filter_collection'), [[null, t('library_filter_all_collections'), 'filter-category-none'], ...organizer.categoriesOn(shelf.id).map((c) => [c.id, categoryLabel(t, c.name), 'filter-category-option'])], (collection) => change({ collection }));

    for (const key of ['listened', 'favorites']) onTap(ui[key], () => change({ [key]: !draft.edited[key] }));
    for (const [button, key] of [[ui.shelf, 'shelf'], [ui.category, 'category'], [ui.sort, 'sort']]) if (button) onTap(button, () => { open[key] = !open[key]; refresh(); });
    for (const kind of ['folders', 'genres', 'authors', 'tags']) if (ui[kind]) onTap(ui[kind], () => detour(phone, opts, 'filter-facets', { kind, draft }, kind));
    if (ui.choose) onTap(ui.choose, () => detour(phone, opts, 'shelf-switcher', {}, 'choose'));
    if (ui.manage) onTap(ui.manage, () => { leave(); phone.navigate('categories', { from: phone.screen }); });
    if (ui.create) onTap(ui.create, async () => {
      const { newCategorySheet } = await import('./new-category.js');
      registerSheet('filter-new-category', newCategorySheet);
      if (el.isConnected && phone.sheet === 'filters') detour(phone, opts, 'filter-new-category', { shelfId: shelf.id }, 'create');
    });
    onTap(ui.sources, () => { leave(); phone.navigate('sources', { from: phone.screen }); });
    onTap(ui.cancel, leave);
    onTap(ui.reset, () => { draft.edited = { ...NO_FILTERS, sort: draft.edited.sort }; draft.target = null; refresh(); });
    onTap(ui.apply, () => {
      if (!lib.filters.apply(draft)) { setText(ui.stale, t('library_filter_stale')); return; }
      leave();
      opts.applied?.();
    });

    function refresh() {
      if (lib.activeShelf().id !== draft.shelfId) { queueMicrotask(leave); return; } // the panel belongs to the shelf it was opened on
      const { edited: x, target } = draft;
      const history = draft.shelfId === RECENT || x.listened;
      const chooseScope = onMain && (history || x.favorites || target !== null);
      const targetName = own.find((shelf_) => shelf_.id === target);
      const scope = targetName ? shelfName(phone, targetName) : here;
      setText(ui.scope, t('queue_filter_scope', scope));
      markStatus(ui.status.children[STATUSES.indexOf(x.status)]);
      setAttr(ui.listened, 'aria-pressed', String(x.listened));
      ui.listened.hidden = draft.shelfId === RECENT;
      setAttr(ui.favorites, 'aria-pressed', String(x.favorites));
      ui.target.hidden = !chooseScope;
      if (ui.choose) ui.choose.hidden = chooseScope;
      setText(ui.shelfValue, scope);
      markShelf(target);
      if (ui.foldersValue) setText(ui.foldersValue, x.folder === null ? t('ux_folders_all') : folderText(t, x.folder));
      if (ui.genresValue) setText(ui.genresValue, genreLabels(lib, x).join(' · ') || t('filter_all'));
      const authors = x.authors.map((key) => [authorLabel(t, lib, key), bookBy(lib, key)]);
      if (ui.authorsValue.textContent !== (authors.map(([name]) => name).join(' · ') || t('library_filter_all_authors'))) {
        if (authors.length) ui.authorsValue.replaceChildren(...dotted(authors)); else setText(ui.authorsValue, t('library_filter_all_authors'));
      }
      const tags = new Map(lib.filters.options(x).tags.map((tag) => [tag.id, tag.label]));
      setText(ui.tagsValue, x.tags.map((tag) => tags.get(tag) ?? t('library_filter_missing_tag')).join(' · ') || t('library_filter_all_tags'));
      if (markCategory) {
        const name = categoryName(x.collection);
        setText(ui.categoryValue, x.collection === null ? t('library_filter_all_collections') : name ? categoryLabel(t, name) : t('library_filter_missing_collection'));
        markCategory(x.collection);
        ui.categoryBox.hidden = !open.category;
        setAttr(ui.category, 'aria-expanded', String(open.category));
      }
      ui.fixed.hidden = !history;
      ui.sortBox.hidden = history;
      setText(ui.sortValue, t(SORT_KEYS[x.sort]));
      markSort(x.sort);
      ui.sortList.hidden = !open.sort;
      ui.shelfList.hidden = !open.shelf;
      setAttr(ui.sort, 'aria-expanded', String(open.sort));
      setAttr(ui.shelf, 'aria-expanded', String(open.shelf));
      setDisabled(ui.reset, !ruleCount(x) && target === null); // the app leaves it on, and pressing it then does nothing
      setText(ui.apply, t('library_filter_show_count', lib.filters.count(draft)));
    }
    refresh();
    if (opts.from) ui[opts.from]?.setAttribute('data-autofocus', ''); // back from another sheet: where it was opened
    ui.body.scrollTop = opts.top ?? 0;
    ui.body.addEventListener('scroll', () => { opts.top = ui.body.scrollTop; }, { passive: true });
    const off = lib.subscribe(refresh);
    return { update: refresh, unmount() { off(); fit.disconnect(); } };
  },
});

const LISTS = { // title, the sentence over the rows
  folders: ['ux_folder', null], genres: ['ux_genres_file', 'ux_genres_any'], authors: ['search_group_authors', 'queue_filter_authors'], tags: ['detail_tags', 'ux_tags_every'],
};
/** One of the panel's lists. "Done" puts what is ticked into the panel's copy; closing changes nothing. One folder at most, several of the others. */
registerSheet('filter-facets', {
  className: 'ap-draggable flt-sheet',
  draggable: true,
  label: (phone) => phone.t('library_filters'),
  mount(el, phone, opts) {
    const { t } = phone;
    const lib = libraryFor(phone);
    const { kind, draft } = opts;
    const one = kind === 'folders';
    const picked = (opts.picked ??= new Set(one ? [draft.edited.folder].filter((x) => x !== null) : draft.edited[kind]));
    const id = `flt-search-${fieldId++}`;
    const [titleKey, ruleKey] = LISTS[kind];
    const title = t(titleKey);
    el.closest('.ap-panel').setAttribute('aria-label', title);
    const options = lib.filters.options(draft.edited)[kind];
    const ui = render(el, `${grab}
<div class="flt-find"><p class="ap-t-title-large">${title}</p>
<div class="ap-field"><input id="${id}" type="text" autocomplete="off" enterkeyhint="done" data-act="facet-search" data-ref="input"><label for="${id}">${t('facets_search_list')}</label></div></div>
<div class="flt-body" data-scroll data-ref="body">${ruleKey ? `<p class="flt-rule" data-ref="rule">${t(ruleKey)}</p>` : ''}<p class="flt-none" data-ref="none">${t(options.length ? 'queue_filter_no_match' : kind === 'tags' ? 'queue_filter_tags_empty' : 'facets_no_options')}</p><div role="${one ? 'radiogroup' : 'group'}" data-ref="list"></div></div>
<div class="flt-acts is-apart"><button type="button" class="ap-btn ap-text-btn" data-act="facet-clear" data-ref="clear">${t('action_clear')}</button><button type="button" class="ap-btn ap-filled" data-act="facet-apply" data-ref="done">${t('player_done')}</button></div>`);
    ui.list.setAttribute('aria-label', title);
    const rows = options.map(({ id: key, label, count }) => {
      const row = document.createElement('button');
      row.type = 'button';
      row.className = 'ap-pick flt-pick';
      row.dataset.act = 'facet-option';
      row.setAttribute('role', one ? 'radio' : 'checkbox');
      row.innerHTML = `<i class="${one ? 'ap-ring' : 'ap-box'}" aria-hidden="true"></i><span></span><span></span>`;
      const text = one ? folderText(t, key) : label || t('unknown_author');
      setText(row.children[1], text);
      if (kind === 'authors') markLang(row.children[1], bookBy(lib, key));
      else if (kind !== 'tags') setAttr(row.children[1], 'lang', EDITION); // a word of the files
      setText(row.children[2], String(count));
      onTap(row, () => {
        if (one) { picked.clear(); picked.add(key); } else if (!picked.delete(key)) picked.add(key);
        refresh();
      });
      ui.list.append(row);
      return { row, key, text: spelling(kind === 'genres' ? genreTerms(text) : text) };
    });
    function refresh() {
      const typed = spelling(ui.input.value);
      opts.query = ui.input.value;
      let shown = 0;
      for (const { row, key, text } of rows) {
        row.hidden = !text.includes(typed);
        shown += Number(!row.hidden);
        setAttr(row, 'aria-checked', String(picked.has(key)));
      }
      if (ui.rule) ui.rule.hidden = Boolean(typed) || !options.length;
      ui.none.hidden = shown > 0;
      setDisabled(ui.clear, !picked.size);
    }
    ui.input.value = opts.query ?? '';
    let telling = 0;
    ui.input.addEventListener('input', () => {
      ui.body.scrollTop = 0;
      refresh();
      clearTimeout(telling); // once, when the typing rests
      telling = setTimeout(() => announce({ text: ui.none.hidden ? t('search_result_count', rows.filter(({ row }) => !row.hidden).length) : ui.none.textContent, lang: phone.el.lang }), 500);
    });
    ui.input.addEventListener('keydown', (event) => { if (event.key === 'Enter' && !event.isComposing) { event.preventDefault(); hideKeyboard(ui.input); } });
    onTap(ui.clear, () => { picked.clear(); refresh(); });
    onTap(ui.done, () => {
      draft.edited = { ...draft.edited, ...(one ? { folder: [...picked][0] ?? null } : { [kind]: [...picked] }) };
      phone.closeSheet('filter-facets');
    });
    refresh();
    return { unmount() { clearTimeout(telling); } };
  },
});
