/** The page of a title with its readers, or of one recording; the first confirmation; the shelves chosen before a download (PublicRecordingScreen.kt). */
import { icon, markLang, registerSheet, setAttr, setDisabled } from '../index.js';
import { downloadId } from '../library/downloads.js';
import { durationLabel } from '../library/parts.js';
import { shelfName, shelfTint } from '../library/store.js';
import { prefs } from '../../site/prefs.js';
import { languageName } from './browse.js';
import { find, hostedAs, index, seek, titleOf } from './data.js';
import { coverOf, downloadLine, dramatized, factsLine, sampleButton } from './home.js';
import { button, circle, credit, dialog, heading, hint, isStarted, listen, make, megabytes, progressView } from './pieces.js';

const nameOf = (t, x) => (x.reader === '*' ? t('catalog_readers') : x.reader || index().libraries[x.id.slice(0, 2)].name);
/** A plain link to the library's own page, in a new tab. */
function link(href, label) {
  const el = make('a', 'cat-link', `${label} ↗`);
  Object.assign(el, { href, target: '_blank', rel: 'noopener noreferrer' });
  el.dataset.act = 'catalog-link';
  return el;
}

/** entry: { id, work, chosen, shelves }. work: true shows all its readers; `chosen` is the one for the sample and the download. */
export function recordingPage(ctx, entry) {
  const { t, phone, dl, lib } = ctx;
  const main = make('div', 'cat-scroll cat-recording');
  main.dataset.scroll = '';
  const slot = make('div', 'cat-slot');
  const panel = make('div', 'cat-panel');
  const el = make('div', '', [main, slot, panel]);
  let work = null;
  let parts = []; // sample buttons and lines of downloads: { refresh?, step? }
  let panelParts = [];
  let mainKey = '';
  let panelKey = '';

  function begin(found) {
    work = found.work;
    const many = entry.work && work.recordings.length > 1;
    // The app leaves the choice of a reader open. Of the titles this page hosts one reader can be heard and downloaded: that one is chosen already, and stands first.
    entry.chosen ??= many ? work.recordings.find((x) => hostedAs(x.id))?.id ?? null : found.recording.id;
    ctx.changed();
    refresh();
  }
  const chosen = () => work.recordings.find((x) => x.id === entry.chosen) ?? null;
  const readers = () => (entry.work && work.recordings.length > 1 ? [...work.recordings].sort((a, b) => Boolean(hostedAs(b.id)) - Boolean(hostedAs(a.id))) : []);

  function choose(id) {
    if (entry.chosen === id) return;
    entry.chosen = id;
    if (ctx.s.sampling && ctx.s.sampling.id !== id && ctx.sampling(ctx.s.sampling.id)) ctx.toggleSample(work, { id: ctx.s.sampling.id }); // the voice of another reader stops
    ctx.changed();
    refresh();
  }

  /* ---- what scrolls ---- */

  function readerRow(x) {
    const on = x.id === entry.chosen;
    const row = button('catalog-reader', 'cat-reader-pick', '', () => choose(x.id));
    row.dataset.recording = x.id;
    row.setAttribute('role', 'radio');
    row.setAttribute('aria-checked', String(on));
    row.append(make('i', 'ap-ring'), make('span', '', [
      make('b', '', nameOf(t, x)), make('span', 'ap-hint', [x.version, durationLabel(t, x.seconds), index().libraries[x.id.slice(0, 2)].name].filter(Boolean).join(' · ')),
    ]));
    const sample = sampleButton(ctx, work, x, { name: nameOf(t, x), play: () => { choose(x.id); ctx.toggleSample(work, x); } });
    const line = dl.readyOf(x.id) || (dl.job(x.id) && !on) ? downloadLine(ctx, x.id) : null; // the panel says it for the chosen one
    parts.push(sample, ...(line ? [line] : []));
    return make('div', 'cat-reader-row', [make('div', '', [row, sample.el]), line?.el]);
  }
  function about(x, alone) {
    const { libraries } = index();
    const kind = x.id.slice(0, 2);
    const { name, page, license } = libraries[kind];
    const url = kind === 'wl' ? `${page}${x.id.slice(3)}/` : page + (x.page ?? '');
    const art = x.credit ?? (x.cover ? { credit: name, page: url, license } : null);
    return make('div', 'cat-about', [
      ...(alone ? [
        heading(t('catalog_about'), 19), x.genre && hint(x.genre), license && link(license, t('catalog_source')),
        link(url, kind === 'wl' ? `${t('ux_catalog_license')} · ${name}` : name),
      ] : []),
      ...(art ? [hint(t('ux_art_credit', art.credit)), make('div', 'cat-links', [link(art.page, t('ux_art_page')), link(art.license, t('ux_art_terms'))])] : []),
    ]);
  }
  /** For a recording that has been ordered: the shelf this visit is about, and all shelves. */
  function shelfActions(x) {
    const job = dl.job(x.id);
    const ready = dl.readyOf(x.id);
    if (!job && !ready) return [];
    const target = lib.allShelves().find((shelf) => !shelf.system && shelf.id === ctx.s.shelfId);
    const there = target && (ready ? target.bookIds.includes(ready.book.id) : job.shelfIds.includes(target.id));
    const add = target && button('catalog-add-existing', 'ap-wide', `${t(there ? 'catalog_on_shelf' : ready ? 'catalog_add_here' : 'catalog_add_later')} · ${shelfName(phone, target)}`, () => {
      if (ready) lib.putOnShelf(ready.book.id, target.id, true); else dl.shelves(x.id, [...job.shelfIds, target.id]);
      mainKey = '';
      refresh();
    }, icon(there ? 'check' : 'plus', 18));
    if (add) setDisabled(add, there);
    return [add, button('catalog-manage-shelves', 'ap-text-btn ap-with-icon', t(ready ? 'catalog_shelves' : 'catalog_targets'), () => shelvesOf(ctx, x.id, titleOf(work)), icon('books', 18))].filter(Boolean);
  }
  function drawMain() {
    const x = chosen();
    const list = readers();
    const shown = x ?? work.recordings[0];
    const place = main.scrollTop;
    parts = [];
    const title = heading(titleOf(work), 25, 'is-centred cat-page-title');
    markLang(title, work);
    const by = !list.length && credit(phone, shown);
    const blurb = shown.blurb ?? work.blurb;
    const words = blurb && make('p', 'cat-blurb', blurb);
    if (words) markLang(words, work);
    const wide = list.length ? null : sampleButton(ctx, work, shown, { wide: true });
    if (wide) parts.push(wide);
    let rows = null;
    if (list.length) {
      rows = make('div', 'cat-readers', [heading(t('ux_browse_recordings', list.length), 19), ...list.map(readerRow)]);
      rows.setAttribute('role', 'radiogroup');
      rows.setAttribute('aria-label', t('ux_browse_choose_reader'));
    }
    main.replaceChildren(...[
      coverOf(work, shown, 132), title, work.author && make('p', 'is-centred cat-page-author', work.author), by && make('p', 'cat-credit is-centred', by),
      factsLine([languageName(phone.lang, work.lang), !list.length && durationLabel(t, shown.seconds), dramatized(t, work)]),
      wide?.el, words, rows, ...(x ? shelfActions(x) : []), about(shown, Boolean(x)),
    ].filter(Boolean));
    main.scrollTop = place;
  }

  /* ---- the panel at the bottom ---- */

  function shelfButton(x) {
    const own = lib.allShelves().filter((shelf) => !shelf.system);
    const ids = shelvesFor(ctx, x.id);
    const on = own.filter((shelf) => ids.includes(shelf.id));
    const label = !on.length ? t('listen_choose_shelves') : `${t('shelves_title')} · ${on.length === 1 ? shelfName(phone, on[0]) : on.length}`;
    const el2 = button('catalog-choose-shelves', 'ap-text-btn cat-shelf-pick', label, () => shelvesOf(ctx, x.id, titleOf(work), refresh), icon('books', 19));
    el2.insertAdjacentHTML('beforeend', icon('chevron-right', 18));
    return el2;
  }
  function drawPanel() {
    const x = chosen();
    const list = readers();
    panelParts = [];
    if (!x) {
      const off = button('catalog-download', 'ap-wide is-primary', t('action_download'), () => {}, icon('download', 18));
      setDisabled(off, true);
      panel.replaceChildren(make('p', 'cat-strong is-centred', t('ux_browse_choose_reader')), off);
      return;
    }
    const size = megabytes(phone, x.bytes);
    const job = dl.job(x.id);
    const ready = dl.readyOf(x.id);
    const out = [list.length && make('p', 'cat-strong is-centred ap-clamp-2', `${t('catalog_read_by')} ${nameOf(t, x)} · ${size}`)];
    if (ready) out.push(button('catalog-play', 'ap-wide is-primary', t(isStarted(ready.book) ? 'detail_resume' : 'catalog_listen'), () => listen(phone, ready.book.id), icon('play', 18)));
    else if (job) {
      const line = progressView(phone, dl);
      const step = () => { const mine = dl.job(x.id); if (mine) line.set(mine); };
      step();
      panelParts.push({ step });
      const paused = dl.phaseOf(job) === 'paused';
      out.push(line.el,
        paused && button('download-resume', 'ap-wide is-primary', t(dl.state.paused ? 'catalog_resume_all' : 'detail_resume'), () => (dl.state.paused ? dl.pauseAll(false) : dl.pause(x.id, false))),
        !paused && button('download-pause', 'ap-text-btn', t('action_pause'), () => dl.pause(x.id, true)),
        button('recording-in-queue', 'ap-text-btn', t(dl.ready.length ? 'ux_net_open_downloads' : 'listen_show_queue'), ctx.queue));
    } else {
      out.push(shelfButton(x), button('catalog-download', 'ap-wide is-primary', t('action_download') + (list.length ? '' : ` · ${size}`), () => download(ctx, work, x), icon('download', 18)));
    }
    panel.replaceChildren(...out.filter(Boolean));
  }

  function refresh() {
    if (!work) return;
    const x = chosen();
    const states = work.recordings.map((r) => (dl.readyOf(r.id) ? 'ready' : dl.job(r.id) ? 'job' : '')).join();
    const nextMain = `${entry.chosen}|${states}`;
    if (nextMain !== mainKey) { mainKey = nextMain; drawMain(); }
    const job = x && dl.job(x.id);
    const ready = x && dl.readyOf(x.id);
    const nextPanel = `${nextMain}|${job && dl.phaseOf(job)}|${dl.state.paused}|${ready && isStarted(ready.book)}|${dl.ready.length}|${x && shelvesFor(ctx, x.id)}|${lib.allShelves().length}`;
    if (nextPanel !== panelKey) { panelKey = nextPanel; drawPanel(); }
    for (const part of parts) part.refresh?.();
    step();
  }
  function step() { for (const part of [...parts, ...panelParts]) part.step?.(); }

  const found = index() && find(entry.id);
  if (found) queueMicrotask(() => begin(found));
  else {
    main.append(make('div', 'cat-wait', [hint(t('catalog_loading'))]));
    const look = () => seek(entry.id).then((x) => { if (x) begin(x); else throw new Error(entry.id); }).catch(() => {
      main.replaceChildren(make('div', 'cat-wait', [hint(t('catalog_unavailable'), 'is-error'), button('catalog-retry', 'ap-wide', t('catalog_retry'), look, icon('refresh', 18))]));
    });
    look();
  }
  return { el, slot, refresh, step, leave() { if (!el.hidden) entry.top = main.scrollTop; }, enter() { main.scrollTop = entry.top ?? 0; } };
}

/* ---------- ordering ---------- */

/** The shelves chosen for a recording before it is ordered; at first the shelf this visit began on. */
const shelvesFor = ({ s, lib }, id) => s.shelves?.[id] ?? (lib.allShelves().some((x) => !x.system && x.id === s.shelfId) ? [s.shelfId] : []);

function download(ctx, work, recording) {
  if (!hostedAs(recording.id)) { ctx.phone.handOver('not-hosted'); return; }
  ctx.s.order = recording.id;
  if (ctx.dl.state.accepted) { order(ctx); ctx.say(ctx.dl.state.paused ? 'catalog_added_paused' : 'ux_net_added', ctx.dl.state.paused ? 'resume' : 'queue'); return; }
  ctx.s.confirm = { wifiOnly: ctx.dl.state.wifiOnly, folder: ctx.dl.state.folder };
  openConfirmation(ctx);
}
function order(ctx) {
  const { work, recording } = find(ctx.s.order);
  ctx.dl.order({ ...recording, of: hostedAs(recording.id), title: titleOf(work), author: work.author, lang: work.lang }, shelvesFor(ctx, recording.id));
}

/** Two radio rows for the network. `hints`: with a line under each. */
export function networkChoice(t, wifiOnly, choose, hints = false) {
  const box = make('div', 'cat-choices', [[true, 'ux_net_rule_wifi', 'ux_get_wifi_hint', 'rule-wifi'], [false, 'ux_net_rule_both', 'ux_get_both_hint', 'rule-both']]
    .map(([value, name, detail, act]) => choiceRow(act, t(name), hints ? t(detail) : null, value === wifiOnly, () => choose(value))));
  box.setAttribute('role', 'radiogroup');
  box.setAttribute('aria-label', t('ux_get_title'));
  return box;
}
export function choiceRow(act, name, detail, on, press, glyph = '') {
  const row = button(act, 'cat-choice', '', press);
  row.setAttribute('role', 'radio');
  row.setAttribute('aria-checked', String(on));
  row.append(make('i', 'ap-ring'), make('span', '', [make('b', '', name), detail && make('span', 'ap-hint', detail)]));
  if (glyph) row.insertAdjacentHTML('beforeend', glyph);
  return row;
}

/** The only approval: the network, the folder and the terms for this and every later download. */
export async function openConfirmation(ctx) {
  const { t, s, dl, phone } = ctx;
  const yes = await dialog(phone, t('ux_get_title'), (box, close) => {
    function draw(focus = null) {
      const { wifiOnly, folder } = s.confirm;
      const name = make('p', 'cat-folder');
      name.innerHTML = icon('folder', 18);
      name.append(make('b', '', folder ?? t('catalog_default')));
      box.replaceChildren(
        networkChoice(t, wifiOnly, (value) => { s.confirm.wifiOnly = value; draw(value ? 'rule-wifi' : 'rule-both'); }),
        hint(t('listen_network_remember')), make('i', 'cat-divider'),
        name, hint(t(folder ? 'catalog_keep' : 'catalog_uninstall')),
        make('div', 'cat-links', [
          button('catalog-change-folder', 'ap-text-btn', t('ux_get_change_folder'), () => ctx.pickFolder((chosen) => { s.confirm.folder = chosen; })),
          folder && button('catalog-save-private', 'ap-text-btn', t('ux_get_private'), () => { s.confirm.folder = null; draw('catalog-change-folder'); }),
        ]),
        make('i', 'cat-divider'), make('p', '', t('catalog_terms')),
      );
      if (focus && !phone.scripting) box.querySelector(`[data-act="${focus}"]`)?.focus({ preventScroll: true });
    }
    draw();
    return [button('dialog-cancel', 'ap-text-btn', t('action_cancel'), () => close(false)), button('dialog-confirm', 'ap-wide is-primary', t('catalog_agree'), () => close(true))];
  });
  if (s.picking) return; // on the way to Android's chooser: the same question comes back
  const { confirm } = s;
  s.confirm = null;
  if (!yes) return;
  dl.accept(confirm);
  order(ctx);
  ctx.toLibrary();
}

/* ---------- shelves of a book that is not here yet ---------- */

/** `after`: the shelves of an unordered recording have changed. A finished book has the sheet of the book page. */
export function shelvesOf(ctx, id, title, after = () => {}) {
  const { phone, dl, s } = ctx;
  if (dl.readyOf(id)) { phone.openSheet('book-shelves', { bookId: downloadId(id) }); return; }
  phone.openSheet('catalog-shelves', {
    title, lib: ctx.lib, ordered: Boolean(dl.job(id)),
    get: () => dl.job(id)?.shelfIds ?? shelvesFor(ctx, id),
    set(ids) { if (dl.job(id)) dl.shelves(id, ids); else { s.shelves = { ...s.shelves, [id]: ids }; after(); } },
  });
}
registerSheet('catalog-shelves', {
  className: 'ap-on-bg ap-fixed cat-sheet',
  label: (phone) => phone.t('catalog_shelves'),
  mount(el, phone, { title, lib, ordered, get, set }) {
    const { t } = phone;
    const head = make('div', 'cat-sheet-head cat-inset', [heading(t('catalog_shelves'), 23), circle('shelf-close', t('action_close'), icon('close', 20), () => phone.closeSheet('catalog-shelves'))]);
    const count = hint('');
    const list = make('div', 'cat-options');
    list.dataset.scroll = '';
    const note = hint([ordered && t('catalog_auto'), t('catalog_kept')].filter(Boolean).join(' '), 'cat-shelf-note');
    el.append(head, make('div', 'cat-inset', [make('p', 'cat-strong ap-clamp-2', title), count]), list,
      make('div', 'cat-sheet-foot', [button('shelf-done', 'ap-wide', t('catalog_done'), () => phone.closeSheet('catalog-shelves'))]));
    async function create() {
      const values = await phone.form({
        title: t('shelves_create'), confirmLabel: t('catalog_new_shelf'), fields: [{ name: 'shelf', label: t('catalog_new_name'), value: '', max: 60, required: true }],
        check: ({ shelf }) => (lib.nameInUse(shelf) ? { field: 'shelf', text: t('message_shelf_exists', shelf.trim()) } : null),
      });
      if (!values || lib.createShelfFor('', values.shelf)) return;
      set([...get(), lib.allShelves().filter((x) => !x.system).at(-1).id]);
      draw();
    }
    function draw() {
      const own = lib.allShelves().filter((x) => !x.system);
      const ids = get();
      const at = list.scrollTop;
      count.textContent = `${t('catalog_selected')} · ${own.filter((x) => ids.includes(x.id)).length} / ${own.length}`;
      list.replaceChildren(button('shelf-create', 'ap-text-btn ap-with-icon', t('shelves_create'), create, icon('plus', 18)), ...own.map((shelf) => {
        const on = ids.includes(shelf.id);
        const row = button(`assign-${shelf.id}`, 'cat-option', '', () => { set(on ? ids.filter((x) => x !== shelf.id) : [...ids, shelf.id]); draw(); });
        const dot = make('i', 'cat-shelf-dot');
        dot.style.background = shelfTint(shelf);
        const name = make('span', '', shelfName(phone, shelf));
        setAttr(name, 'lang', prefs.get().siteLang);
        row.setAttribute('role', 'checkbox');
        row.setAttribute('aria-checked', String(on));
        row.append(dot, name, make('i', 'ap-box'));
        return row;
      }), note);
      list.scrollTop = at;
    }
    draw();
  },
});
