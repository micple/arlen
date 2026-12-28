/** Parts shared by the gallery and "Change cover": heading, windows over a screen, the grid of covers, the filter, the large view. */
import { covers, design, DESIGNS, heartIcons, icon, onTap, paintCover, reducedMotion, registerSheet, render, SECTIONS, setAttr, setDisabled, setText } from '../index.js';
import { byKeyboard, firstControl } from '../focus.js';
import { DETAILS } from './gallery.data.js';

/*
 * An option is one cover that can be chosen:
 *   { key: 'PR05', design: 'PR05' }                                     one of the 104
 *   { key: 'photo-own', from: 'own' | 'book', src, crop, shown }        a picture: whole, its crop or null, and what the crop leaves
 */
export const designOption = (id) => ({ key: id, design: id });
export const lookOf = (option) => (option.design ? { design: option.design } : { picture: option.shown });

const polish = (phone) => phone.lang === 'pl';
export const nameOf = (phone, option) => (option.design ? design(option.design).name[polish(phone) ? 'pl' : 'en'] : phone.t(option.from === 'own' ? 'cover_own' : 'ux_art_edition'));
/** With the description, which the app has in Polish only. */
const saidOf = (phone, option) => (option.design && polish(phone) ? `${nameOf(phone, option)}. ${DETAILS[option.design][4]}` : nameOf(phone, option));
/** The app's sample author and title of a design. */
const sampleOf = (phone, id) => ({ author: DETAILS[id][1], title: DETAILS[id][polish(phone) ? 3 : 2] });

/** words: { title, author } to write on it, 'samples', or null for the bare design. */
export function paintOption(slot, phone, option, words, size) {
  const text = words === 'samples' && option.design ? sampleOf(phone, option.design) : words && words !== 'samples' ? words : null;
  const shown = Boolean(text?.title || text?.author);
  paintCover(slot, { title: shown ? text.title : '', author: shown ? text.author : '' }, { look: lookOf(option), words: shown, ...(size ? { size } : {}) });
}

/* ---------- heading, windows ---------- */

export const HEAD = (t, { title, detail = false, actions = '' }) => `<header class="cov-head"><button type="button" class="ap-btn ap-circle ap-plain" data-act="cover-back" data-ref="back" aria-label="${t('account_back')}">${icon('back', 20)}</button>
<div class="cov-head-text"><p class="ap-serif${detail ? ' is-tight' : ''} ap-clamp-2" role="heading" aria-level="2">${title}</p>${detail ? '<p class="cov-detail ap-ellipsis" data-ref="detail"></p>' : ''}</div>${actions}</header>`;

/**
 * FullScreenDialog: a window of its own over the whole screen. build(el, close) fills it. Returns { el, close }.
 * What is under it is out of reach until it closes; then the focus goes back to where it was.
 */
export function openWindow(phone, host, { label, build, onClose = () => {} }) {
  const opener = host.contains(document.activeElement) ? document.activeElement : null;
  const under = [...host.children].filter((x) => !x.inert);
  const el = document.createElement('div');
  el.className = 'cov-window';
  el.setAttribute('role', 'dialog');
  el.setAttribute('aria-label', label);
  el.tabIndex = -1;
  let open = true;
  const close = () => {
    if (!open) return;
    open = false;
    const hadFocus = el.contains(document.activeElement);
    for (const x of under) x.inert = false;
    if (hadFocus) (opener?.isConnected && opener.getClientRects().length ? opener : firstControl(host))?.focus({ preventScroll: true });
    el.remove();
    onClose();
  };
  el.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape' || event.defaultPrevented) return;
    event.preventDefault();
    event.stopPropagation();
    close();
  });
  host.append(el);
  build(el, close);
  if (opener || byKeyboard()) ((byKeyboard() && firstControl(el)) || el).focus({ preventScroll: true });
  for (const x of under) x.inert = true;
  return { el, close };
}

/* ---------- the filter ---------- */

const GROUPS = [['cover_section', 'cover_sections'], ['cover_motif', 'cover_motifs'], ['cover_color', 'cover_colors'], ['cover_tone', 'cover_tones'], ['cover_mood', 'cover_moods'], ['cover_style', 'cover_styles'], ['cover_time', 'cover_times']];
const tagNames = (t) => GROUPS.map(([, key]) => t(key).split('|'));
const groupOf = (tag) => Number(tag.split('/')[0]);
const TAGS = new Map(DESIGNS.map(({ id }) => [id, new Set(DETAILS[id][0].flatMap((list, group) => list.map((i) => `${group}/${i}`)))]));

/** Any tag inside a group, every group. `except`: a group that is not asked. */
function matches(id, { tags, favoritesOnly }, except = -1) {
  if (favoritesOnly && !covers.isFavorite(id)) return false;
  const groups = new Set(tags.map(groupOf));
  groups.delete(except);
  return [...groups].every((group) => tags.some((tag) => groupOf(tag) === group && TAGS.get(id).has(tag)));
}
export const NO_FILTER = Object.freeze({ tags: Object.freeze([]), favoritesOnly: false });
export const matching = (filter) => DESIGNS.filter(({ id }) => matches(id, filter)).map(({ id }) => designOption(id));

/** "Tags", "Favorites", the count, and the chosen tags. get() → the filter, set(filter). Returns { el, update(count) }. */
export function filterBar(phone, { get, set }) {
  const { t } = phone;
  const names = tagNames(t);
  const el = document.createElement('div');
  el.className = 'cov-filter';
  const ui = render(el, `<div class="cov-strip" data-strip><button type="button" class="ap-btn ap-chip" data-act="cover-tags" data-ref="tags" aria-haspopup="dialog">${icon('filter', 16)}${t('learn_l4_title')}</button>
<button type="button" class="ap-btn ap-chip" data-act="cover-favorites-only" data-ref="hearts">${heartIcons(16)}<span>${t('learn_recipe_favorites_name')}</span></button><span class="ap-t-label-large cov-count" data-ref="count" role="status"></span></div>
<div class="cov-strip" data-strip data-ref="chosen" hidden></div>`);
  onTap(ui.tags, () => phone.openSheet('cover-tags', { filter: get(), apply: set }));
  onTap(ui.hearts, () => set({ ...get(), favoritesOnly: !get().favoritesOnly }));
  let drawn = '';
  return {
    el,
    update(count) {
      const { tags, favoritesOnly } = get();
      setAttr(ui.tags, 'aria-pressed', String(tags.length > 0));
      setAttr(ui.hearts, 'aria-pressed', String(favoritesOnly));
      setText(ui.count, `${count} / ${DESIGNS.length}`);
      const now = tags.join();
      if (now === drawn) return;
      drawn = now;
      const hadFocus = ui.chosen.contains(document.activeElement);
      ui.chosen.hidden = !tags.length;
      ui.chosen.innerHTML = tags.length ? `<button type="button" class="ap-btn ap-text-btn" data-act="cover-clear">${t('action_clear')}</button>${tags.map((tag) => `<button type="button" class="ap-btn ap-chip is-input" data-act="cover-tag-off" data-tag="${tag}" aria-pressed="true">${names[groupOf(tag)][Number(tag.split('/')[1])]}${icon('close', 15)}</button>`).join('')}` : '';
      const clear = ui.chosen.querySelector('[data-act="cover-clear"]');
      if (clear) onTap(clear, () => set({ ...get(), tags: [] }));
      for (const chip of ui.chosen.querySelectorAll('[data-tag]')) onTap(chip, () => set({ ...get(), tags: get().tags.filter((tag) => tag !== chip.dataset.tag) }));
      if (hadFocus) (clear ?? ui.tags).focus({ preventScroll: true });
    },
  };
}

/** The tags. Only "Show results" applies what was ticked; every other way out drops it. opts: { filter, apply(filter) } */
registerSheet('cover-tags', {
  className: 'ap-on-bg ap-draggable cov-tags',
  draggable: true,
  label: (phone) => phone.t('learn_l4_title'),
  mount(el, phone, opts) {
    const { t } = phone;
    const names = tagNames(t);
    const filter = opts.filter ?? NO_FILTER;
    const draft = opts.draft ??= { tags: [...filter.tags], open: new Set([1, ...filter.tags.map(groupOf)]) }; // a language change draws the sheet again
    const ui = render(el, `<div class="ap-grab" data-grab data-act="sheet-handle"><i class="ap-handle ap-handle-m3"></i></div>
<div class="cov-tags-head"><p class="ap-t-title-large" role="heading" aria-level="2">${t('learn_l4_title')}</p><button type="button" class="ap-btn ap-text-btn" data-act="cover-reset-tags" data-ref="reset">${t('action_clear')}</button><button type="button" class="ap-btn ap-circle ap-plain" data-act="cover-close-tags" data-ref="close" aria-label="${t('action_close')}">${icon('close', 20)}</button></div>
<div class="cov-groups" data-scroll>${GROUPS.map(([key], g) => `<section><button type="button" class="cov-group" data-act="cover-group-${g}" data-group="${g}"><span class="ap-t-title-medium">${t(key)}</span><b></b>${icon('arrow-down', 18)}${icon('chevron-right', 18)}</button>
<div class="cov-chips">${names[g].map((name, i) => `<button type="button" class="ap-btn ap-chip" data-act="cover-tag-${g}-${i}" data-tag="${g}/${i}">${icon('check', 16)}<span></span></button>`).join('')}</div></section>`).join('')}</div>
<div class="cov-foot"><button type="button" class="ap-btn ap-filled" data-act="cover-filter-done" data-ref="done"></button></div>`);
    const chips = [...el.querySelectorAll('[data-tag]')];
    const groups = [...el.querySelectorAll('[data-group]')];
    const now = () => ({ ...filter, tags: draft.tags });
    function update() {
      const counts = new Map();
      for (const { id } of DESIGNS) for (const tag of TAGS.get(id)) if (matches(id, now(), groupOf(tag))) counts.set(tag, (counts.get(tag) ?? 0) + 1);
      for (const chip of chips) {
        const { tag } = chip.dataset;
        const on = draft.tags.includes(tag);
        const count = counts.get(tag) ?? 0;
        setAttr(chip, 'aria-pressed', String(on));
        chip.firstElementChild.style.display = on ? '' : 'none';
        chip.classList.toggle('is-on', on);
        setText(chip.lastElementChild, `${names[groupOf(tag)][Number(tag.split('/')[1])]} · ${count}`);
        setDisabled(chip, !on && !count);
      }
      groups.forEach((button, g) => {
        const open = draft.open.has(g);
        const chosen = draft.tags.filter((tag) => groupOf(tag) === g).length;
        setAttr(button, 'aria-expanded', String(open));
        button.nextElementSibling.hidden = !open;
        setText(button.querySelector('b'), chosen ? String(chosen) : '');
      });
      setDisabled(ui.reset, !draft.tags.length);
      setText(ui.done, t('library_filter_show_count', matching(now()).length));
    }
    for (const chip of chips) onTap(chip, () => {
      const { tag } = chip.dataset;
      draft.tags = draft.tags.includes(tag) ? draft.tags.filter((x) => x !== tag) : [...draft.tags, tag];
      update();
    });
    groups.forEach((button, g) => onTap(button, () => { if (!draft.open.delete(g)) draft.open.add(g); update(); }));
    onTap(ui.reset, () => { draft.tags = []; update(); });
    onTap(ui.close, () => phone.closeSheet('cover-tags'));
    onTap(ui.done, () => { phone.closeSheet('cover-tags'); opts.apply?.(now()); });
    update();
  },
});

/* ---------- a heart ---------- */

function heart(phone, id, act) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'ap-btn ap-circle ap-plain ap-heart';
  button.dataset.act = act;
  button.innerHTML = heartIcons(20);
  const update = () => {
    const on = covers.isFavorite(id);
    setAttr(button, 'aria-pressed', String(on));
    setAttr(button, 'aria-label', `${phone.t(on ? 'cover_unfavorite' : 'cover_favorite')}: ${nameOf(phone, designOption(id))}`);
  };
  onTap(button, () => covers.toggleFavorite(id));
  update();
  return { button, update };
}

/* ---------- the grid ---------- */

/** One size for the whole grid: the smallest file that fills a tile of about 170 px. */
const TILE_SIZE = () => (devicePixelRatio > 1.2 ? 'm' : 's');

/**
 * CoverGrid. `scroll` is the list it stands in: a tile is painted when it comes near, and only then is its picture asked for.
 *   grid.set({ options, words, selected?, groups })     groups: a heading also over the first genre
 * onPick(option, index), onZoom(option, index) → with it every tile has a magnifier ("Change cover").
 */
export function createGrid(phone, scroll, { onPick, onZoom = null }) {
  const el = document.createElement('div');
  el.className = 'cov-grid';
  const tiles = new Map(); // key → tile
  const heads = new Map(); // 'PR' → heading
  let now = { options: [], words: null, selected: null, groups: true };
  const near = new IntersectionObserver((entries) => {
    for (const { target, isIntersecting } of entries) { const tile = target.covTile; tile.near = isIntersecting; if (isIntersecting) paint(tile); }
  }, { root: scroll, rootMargin: '400px 0px' });
  const paint = (tile) => paintOption(tile.slot, phone, tile.option, now.words, tile.option.design ? TILE_SIZE() : undefined);

  function makeTile(option) {
    const box = document.createElement('div');
    box.className = 'cov-tile';
    const ui = render(box, `<button type="button" class="ap-btn cov-pick" data-act="cover-tile-${option.key}" data-ref="pick"><span class="cov-slot" data-ref="slot"></span><i class="cov-badge">${icon('check', 18)}</i></button>
<div class="cov-under" data-ref="under"><span class="cov-name" aria-hidden="true"><span class="ap-clamp-2" data-ref="name"></span></span></div>`);
    const tile = { box, slot: ui.slot, pick: ui.pick, option, near: false, heart: null };
    if (option.design) ui.pick.dataset.design = option.design;
    setText(ui.name, nameOf(phone, option));
    onTap(ui.pick, () => onPick(tile.option, now.options.indexOf(tile.option)));
    if (onZoom) {
      const zoom = document.createElement('button');
      zoom.type = 'button';
      zoom.className = 'ap-btn ap-circle ap-plain';
      zoom.dataset.act = `cover-zoom-${option.key}`;
      zoom.setAttribute('aria-label', `${phone.t('cover_zoom')}: ${nameOf(phone, option)}`);
      zoom.innerHTML = icon('search', 18);
      onTap(zoom, () => onZoom(tile.option, now.options.indexOf(tile.option)));
      ui.under.append(zoom);
    }
    if (option.design) { tile.heart = heart(phone, option.design, `cover-heart-${option.design}`); ui.under.append(tile.heart.button); }
    setAttr(ui.pick, 'aria-label', onZoom ? saidOf(phone, option) : `${phone.t('cover_zoom')}: ${saidOf(phone, option)}`);
    box.covTile = tile;
    return tile;
  }
  function headOf(code, count) {
    if (!heads.has(code)) {
      const head = document.createElement('div');
      head.className = 'cov-genre';
      head.innerHTML = '<p class="ap-serif" role="heading" aria-level="3"></p><span></span><i></i>';
      head.firstElementChild.textContent = phone.t('cover_sections').split('|')[Object.keys(SECTIONS).indexOf(code)]; // the same order in every language
      heads.set(code, head);
    }
    const head = heads.get(code);
    setText(head.children[1], String(count));
    return head;
  }

  return {
    el,
    set(next) {
      now = { ...now, ...next };
      const { options, selected, groups } = now;
      const order = [];
      let last = null;
      options.forEach((option, index) => {
        const code = option.design?.slice(0, 2) ?? null;
        if (code && code !== last && (groups || index > 0)) order.push(headOf(code, options.filter((x) => x.design?.startsWith(code)).length));
        last = code;
        let tile = tiles.get(option.key);
        if (!tile) { tile = makeTile(option); tiles.set(option.key, tile); }
        tile.option = option;
        if (onZoom) { const on = option.key === selected; setAttr(tile.pick, 'aria-pressed', String(on)); }
        order.push(tile.box);
      });
      // Only what is in another place is touched: a tile that stays keeps its picture and its focus.
      const keep = new Set(order);
      for (const child of [...el.children]) if (!keep.has(child)) { if (child.covTile) { near.unobserve(child); child.covTile.near = false; } child.remove(); }
      order.forEach((child, i) => {
        if (el.children[i] !== child) el.insertBefore(child, el.children[i] ?? null);
        if (child.covTile) near.observe(child); // observing twice is nothing
      });
      for (const { box } of tiles.values()) if (box.isConnected && box.covTile.near) paint(box.covTile);
    },
    hearts() { for (const tile of tiles.values()) tile.heart?.update(); },
    destroy() { near.disconnect(); },
  };
}

/* ---------- the large view ---------- */

/**
 * CoverViewer: one cover over the whole screen, the others a swipe away.
 *   options, index · words as for the grid · tryLabel, onTry(option): the button under it, or none · favoritesOnly: one that loses its heart goes
 */
export function openViewer(phone, host, { options, index = 0, words, tryLabel = null, onTry = () => {}, favoritesOnly = false }) {
  const { t } = phone;
  let list = options;
  let at = index;
  let off = () => {};
  return openWindow(phone, host, {
    label: t('cover_zoom'),
    onClose: () => off(),
    build(el, close) {
      el.classList.add('cov-viewer');
      const ui = render(el, `<div class="cov-viewer-head"><button type="button" class="ap-btn ap-circle ap-plain" data-act="cover-zoom-close" data-ref="close" aria-label="${t('action_close')}">${icon('close', 20)}</button>
<div class="cov-viewer-name" role="status"><p class="ap-clamp-2" data-ref="name"></p><p class="ap-t-label-medium" data-ref="code"></p></div><span class="cov-viewer-heart" data-ref="heart"></span></div>
<div class="cov-pager" data-ref="pager" dir="ltr"></div>
<div class="cov-viewer-nav" data-ref="nav"><button type="button" class="ap-btn ap-circle ap-plain" data-act="cover-zoom-previous" data-ref="prev" aria-label="${t('cover_previous')}">${icon('back', 20)}</button><span data-ref="place"></span><button type="button" class="ap-btn ap-circle ap-plain" data-act="cover-zoom-next" data-ref="next" aria-label="${t('cover_next')}">${icon('chevron-right', 20)}</button></div>
${tryLabel ? `<div class="cov-foot"><button type="button" class="ap-btn ap-filled" data-act="cover-try" data-ref="try">${tryLabel}</button></div>` : ''}`);
      const { pager } = ui;
      const near = new IntersectionObserver((entries) => {
        for (const { target, isIntersecting } of entries) if (isIntersecting) { near.unobserve(target); paintOption(target.firstElementChild, phone, target.covOption, words); }
      }, { root: pager, rootMargin: '0px 60%' });
      const pages = list.map((option) => {
        const page = document.createElement('div');
        page.className = 'cov-page';
        page.innerHTML = '<span class="cov-slot"></span>';
        page.setAttribute('role', 'img');
        page.setAttribute('aria-label', saidOf(phone, option));
        page.covOption = option;
        pager.append(page);
        near.observe(page);
        return page;
      });
      let beat = null; // the heart of the cover on show
      let going = null; // an arrow is still on its way there
      function show() {
        const option = list[at];
        setText(ui.name, nameOf(phone, option));
        setText(ui.code, option.design ?? '');
        if (beat?.id !== option.design) {
          const hadFocus = ui.heart.contains(document.activeElement);
          beat = option.design ? { id: option.design, ...heart(phone, option.design, 'cover-viewer-heart') } : null;
          ui.heart.replaceChildren(...(beat ? [beat.button] : []));
          if (hadFocus) (beat?.button ?? ui.close).focus({ preventScroll: true });
        } else beat?.update();
        ui.nav.hidden = list.length < 2;
        setText(ui.place, `${at + 1} / ${list.length}`);
        setDisabled(ui.prev, at === 0);
        setDisabled(ui.next, at === list.length - 1);
        pages.forEach((page) => setAttr(page, 'aria-hidden', page.covOption === option ? null : 'true'));
      }
      const jump = (smooth) => pager.scrollTo({ left: at * pager.clientWidth, behavior: smooth && !reducedMotion() ? 'smooth' : 'instant' });
      function go(step) {
        const next = Math.min(list.length - 1, Math.max(0, at + step));
        if (next === at) return;
        at = going = next;
        show();
        jump(true);
      }
      pager.addEventListener('scroll', () => {
        const seen = Math.min(list.length - 1, Math.round(pager.scrollLeft / (pager.clientWidth || 1)));
        if (going !== null) { if (seen === going) going = null; return; }
        if (seen !== at) { at = seen; show(); }
      }, { passive: true });
      for (const type of ['pointerdown', 'wheel', 'scrollend']) pager.addEventListener(type, () => { going = null; }, { passive: true });
      el.addEventListener('keydown', (event) => {
        const step = { ArrowRight: 1, ArrowLeft: -1 }[event.key];
        if (step) { event.preventDefault(); go(step); }
      });
      onTap(ui.close, close);
      onTap(ui.prev, () => go(-1));
      onTap(ui.next, () => go(1));
      if (tryLabel) onTap(ui.try, () => { const option = list[at]; close(); onTry(option); });
      const sizes = new ResizeObserver(() => { if (going === null) jump(false); });
      sizes.observe(pager);
      const offCovers = covers.subscribe(() => {
        if (favoritesOnly) {
          const left = list.filter((option) => covers.isFavorite(option.design));
          if (!left.length) { close(); return; }
          if (left.length !== list.length) {
            for (const page of [...pages]) if (!left.includes(page.covOption)) { page.remove(); pages.splice(pages.indexOf(page), 1); }
            list = left;
            at = Math.min(at, list.length - 1);
            jump(false);
          }
        }
        show();
      });
      off = () => { offCovers(); near.disconnect(); sizes.disconnect(); };
      show();
      jump(false);
    },
  });
}
