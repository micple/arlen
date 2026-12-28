/** "Download queue" or "Downloads", and "Download settings" (PublicDownloadScreens.kt). */
import { icon, markLang, setAttr } from '../index.js';
import { durationLabel } from '../library/parts.js';
import { languageName } from './browse.js';
import { index, load } from './data.js';
import { bookFrom, button, cancelJob, circle, coverSlot, credit, heading, hint, listen, make, megabytes, progressView, removeReady } from './pieces.js';
import { choiceRow, networkChoice, shelvesOf } from './recording.js';

const scroller = (className) => { const el = make('div', `cat-scroll ${className}`); el.dataset.scroll = ''; return el; };

export function downloadsPage(ctx, entry) {
  const { t, phone, dl } = ctx;
  const list = scroller('cat-queue');
  const el = make('div', '', [list]);
  let lines = []; // [progress view, id]
  let drawn = '';

  function menu(anchor, items) {
    phone.openMenu(anchor, items);
    for (const act of ['queue-cancel', 'queue-remove']) phone.el.querySelector(`.ap-menu [data-act="${act}"]`)?.classList.add('is-danger');
  }
  /** What a finished book and an unfinished one have in common. */
  function row(id, x, book, facts, items, more) {
    const title = make('p', 'cat-title is-small', x.title);
    markLang(title, x);
    const by = credit(phone, x);
    const open = circle('queue-menu', `${t('ux_get_more')}, ${x.title}`, icon('more', 20), () => menu(open, items()), '');
    setAttr(open, 'aria-haspopup', 'menu');
    open.dataset.recording = id;
    const el2 = make('div', 'cat-job', [
      make('div', 'cat-job-head', [coverSlot(52, book), make('div', 'cat-text', [title, x.author && make('p', 'cat-reader is-14 ap-clamp-2', x.author), by && make('p', 'cat-credit', by), facts]), open]),
      ...more,
    ]);
    el2.dataset.job = id;
    return el2;
  }
  function jobRow(job) {
    const line = progressView(phone, dl);
    line.set(job);
    lines.push([line, job.id]);
    const waiting = dl.jobs.filter((x) => !x.active);
    const at = waiting.indexOf(job);
    const held = dl.state.paused;
    const paused = dl.phaseOf(job) === 'paused';
    const keep = held && button('queue-keep', 'ap-pick', '', () => dl.pause(job.id, !job.paused));
    if (keep) { keep.setAttribute('role', 'checkbox'); keep.setAttribute('aria-checked', String(job.paused)); keep.append(make('i', 'ap-box'), make('span', '', t('catalog_keep_paused'))); }
    return row(job.id, job, bookFrom(job), null, () => [
      { act: 'queue-shelves', label: t('catalog_targets') + (job.shelfIds.length ? ` · ${job.shelfIds.length}` : ''), onSelect: () => shelvesOf(ctx, job.id, job.title) },
      ...(at > 0 ? [{ act: 'queue-next', label: t('catalog_next'), onSelect: () => dl.move(job.id, 'next') }, { act: 'queue-up', label: t('catalog_up'), onSelect: () => dl.move(job.id, 'up') }] : []),
      ...(at >= 0 && at < waiting.length - 1 ? [{ act: 'queue-down', label: t('catalog_down'), onSelect: () => dl.move(job.id, 'down') }] : []),
      { act: 'queue-cancel', label: t('catalog_cancel'), onSelect: () => cancelJob(phone, job) },
    ], [
      line.el, keep,
      !held && button(paused ? 'download-resume' : 'download-pause', 'ap-text-btn cat-start', t(paused ? 'detail_resume' : 'action_pause'), () => dl.pause(job.id, !paused)),
    ]);
  }
  function readyRow(x) {
    const { book } = x;
    const about = { title: book.title, author: book.author, lang: book.lang, reader: book.narrator, version: x.version };
    const facts = make('p', 'cat-facts is-quiet', [index() && languageName(phone.lang, book.lang), durationLabel(t, book.duration), x.bytes && megabytes(phone, x.bytes)].filter(Boolean).join(' · '));
    return row(x.id, about, book, facts, () => [
      { act: 'queue-shelves', label: t('catalog_shelves'), onSelect: () => shelvesOf(ctx, x.id, book.title) },
      { act: 'queue-remove', label: t('catalog_remove'), onSelect: () => removeReady(phone, x) },
    ], [button('catalog-play', 'ap-text-btn ap-with-icon cat-start', t('catalog_listen'), () => listen(phone, book.id), icon('play', 18))]);
  }
  function refresh() {
    const { jobs, ready } = dl;
    const key = JSON.stringify([jobs.map((x) => [x.id, dl.phaseOf(x), x.paused, x.shelfIds.length]), dl.state.paused, ready.map((x) => [x.id, x.book.title]), Boolean(index())]);
    if (key === drawn) { step(); return; }
    drawn = key;
    lines = [];
    const at = list.scrollTop;
    list.replaceChildren(...[
      jobs.length > 0 && ready.length > 0 && heading(t('ux_get_state'), 21),
      dl.state.paused && hint(t('catalog_paused_all'), 'cat-gap'),
      (jobs.length > 1 || dl.state.paused) && button('queue-pause-all', `ap-wide cat-gap${dl.state.paused ? ' is-primary' : ''}`, t(dl.state.paused ? 'catalog_resume_all' : 'catalog_pause_all'), () => dl.pauseAll(!dl.state.paused), icon(dl.state.paused ? 'play' : 'pause', 18)),
      ...[...jobs].sort((a, b) => b.active - a.active).map(jobRow),
      !jobs.length && !ready.length && hint(t('catalog_empty'), 'cat-none'),
      !jobs.length && button('queue-find', `ap-wide cat-gap${ready.length ? '' : ' is-primary'}`, t('catalog_find'), ctx.findBooks, icon('search', 18)),
      ready.length > 0 && heading(`${t('catalog_ready')} · ${ready.length}`, 21, 'cat-ready'),
      ...ready.map(readyRow),
    ].filter(Boolean));
    list.scrollTop = at;
  }
  function step() { for (const [line, id] of lines) { const job = dl.job(id); if (job) line.set(job); } }
  if (!index()) load('index').then(refresh, () => {}); // for the names of languages
  return { el, refresh, step, leave() { if (!el.hidden) entry.top = list.scrollTop; }, enter() { list.scrollTop = entry.top ?? 0; } };
}

export function settingsPage(ctx, entry) {
  const { t, phone, dl } = ctx;
  const list = scroller('cat-settings');
  const el = make('div', '', [list]);
  let drawn = '';
  function refresh() {
    const { state: { wifiOnly, folder }, jobs, ready } = dl;
    const key = JSON.stringify([wifiOnly, folder, jobs.length, ready.map((x) => x.id)]);
    if (key === drawn) return;
    drawn = key;
    const at = list.scrollTop;
    const pick = () => ctx.pickFolder((name) => dl.set({ folder: name }));
    const folders = make('div', 'cat-choices is-loose', [
      choiceRow('folder-private', t('catalog_default'), t('catalog_uninstall'), !folder, () => dl.set({ folder: null })),
      choiceRow('folder-pick', folder ?? t('shelves_choose_folder'), t('catalog_keep'), Boolean(folder), pick, folder ? icon('edit', 18) : ''),
    ]);
    folders.setAttribute('role', 'radiogroup');
    folders.setAttribute('aria-label', t('catalog_folder'));
    const network = networkChoice(t, wifiOnly, (value) => dl.set({ wifiOnly: value }), true);
    network.classList.add('is-loose');
    network.setAttribute('aria-label', t('ux_get_network'));
    list.replaceChildren(...[
      heading(t('ux_get_network'), 20), network, make('i', 'cat-divider'),
      heading(t('catalog_folder'), 20), folders, hint(t('ux_get_new_only')), make('i', 'cat-divider'),
      ready.length > 0 && hint(`${t('shelves_book_count', ready.length)} · ${megabytes(phone, ready.reduce((sum, x) => sum + x.bytes, 0))}`),
      dl.any && button('settings-open-queue', 'ap-wide', t(ready.length ? 'catalog_downloaded' : 'catalog_queue') + (jobs.length ? ` · ${t('ux_get_pending', jobs.length)}` : ''), ctx.queue, icon('download', 18)),
      button('settings-browse', 'ap-text-btn ap-with-icon cat-start', t('catalog_title'), ctx.findBooks, icon('books', 18)), make('i', 'cat-divider'),
      heading(t('catalog_rules'), 20), ...['catalog_terms', 'catalog_sample_note', 'catalog_data_note'].map((name) => hint(t(name))),
    ].filter(Boolean));
    list.scrollTop = at;
  }
  return { el, refresh, leave() { if (!el.hidden) entry.top = list.scrollTop; }, enter() { list.scrollTop = entry.top ?? 0; } };
}
