/**
 * The ways into the free audiobooks for other screens (docs/spec2/CONTRACT.md, section 3; docs/spec2/api-catalog.md).
 * Small: the catalogue, its data and its covers load when it is opened. Back leads to the screen the visitor came from;
 * `back`: options for that screen.
 */
import { downloadId } from '../library/downloads.js';
import { libraryFor } from '../library/store.js';
import { icon } from '../icons.js';
import { styles } from '../styles.js';
import { bookFrom, button, cancelJob, coverSlot, credit, heading, hint, isStarted, listen, make, progressView } from './pieces.js';
import { downloadsOf, onDownloads } from './store.js';

const open = (phone, page, { back = null, ...rest } = {}) => phone.navigate('catalog', { page, back, from: phone.screen === 'catalog' ? 'library' : phone.screen, force: true, ...rest });

/** start: the four picks of a first run. shelfId: new downloads also go to this shelf. */
export const openCatalog = (phone, { start = false, shelfId = null, back = null } = {}) => open(phone, start ? 'start' : 'home', { shelfId, back });
export const openDownloads = (phone, { back = null } = {}) => open(phone, 'downloads', { back });
export const openDownloadSettings = (phone, { back = null } = {}) => open(phone, 'settings', { back });
/** The page of one recording, for the link on the page of a downloaded book. catalogId: bookOf(id).catalogId */
export const openRecording = (phone, catalogId, back = {}) => open(phone, 'recording', { recording: catalogId, back: { bookId: downloadId(catalogId), ...back } });

const dlOf = (phone) => downloadsOf(libraryFor(phone));
/** any: there is something to show · active: 1 while a book is on its way · waiting: the others in the queue · problems: never any here */
export function downloadsState(phone) {
  const dl = dlOf(phone);
  const active = dl.jobs.some((job) => !['queued', 'paused'].includes(dl.phaseOf(job))) ? 1 : 0;
  return { any: dl.any, active, waiting: dl.jobs.length - active, problems: 0 };
}
export const networkRule = (phone) => (dlOf(phone).state.wifiOnly ? 'wifi' : 'both');
export { onDownloads };

/** LibraryDownloads.kt: the big card of a first download, or a bar over the other books. The host stays empty when there is nothing to show. */
export function libraryDownloads(host, phone) {
  const { t } = phone;
  const lib = libraryFor(phone);
  const dl = downloadsOf(lib);
  let drawn = '';
  let bars = []; // [progress view, id of the job]
  let styled = false;
  let ended = false;

  /** Only a first download has the large card, until the listener starts the finished book. */
  function firstOf(ready) {
    const { bookIds } = lib.allShelves()[0];
    if (!bookIds.length) return dl.current;
    return bookIds.length === 1 && ready.length === 1 && ready[0].book.id === bookIds[0] && ready[0].book.status === 'new' ? ready[0] : null;
  }
  function progress(job, options) {
    const line = progressView(phone, dl, options);
    line.set(job);
    bars.push([line, job.id]);
    return line.el;
  }

  function card(first, compact) {
    const job = first.book ? null : first;
    const about = job ?? { ...first.book, reader: first.book.narrator, version: first.version };
    const book = job ? bookFrom(job) : first.book;
    const remaining = dl.jobs.length - 1;
    const paused = job && dl.phaseOf(job) === 'paused';
    const by = credit(phone, about);
    return make('div', 'cat-card', [
      ...(compact ? [make('div', 'cat-card-row', [coverSlot(52, book), make('div', '', [heading(about.title, 18), by && make('p', 'cat-credit', by)])])]
        : [coverSlot(132, book), heading(about.title, 22, 'is-centred'), about.author && make('p', 'is-centred', about.author), by && make('p', 'cat-credit is-centred', by)]),
      job ? progress(job, { downloading: 'listen_downloading' }) : hint(t('catalog_ready'), 'cat-wide'),
      !job && button('download-listen', 'ap-wide is-primary', t(isStarted(first.book) ? 'detail_resume' : 'catalog_listen'), () => listen(phone, first.book.id), icon('play', 18)),
      paused && button('download-resume', 'ap-wide is-primary', t(dl.state.paused ? 'catalog_resume_all' : 'detail_resume'), () => (dl.state.paused ? dl.pauseAll(false) : dl.pause(job.id, false))),
      job && make('div', 'cat-actions is-centred', [
        !paused && button('download-pause', 'ap-text-btn', t('action_pause'), () => dl.pause(job.id, true)),
        button('download-cancel', 'ap-text-btn is-danger', t('catalog_cancel'), () => cancelJob(phone, job)),
      ]),
      job && remaining > 0 && hint(t('ux_get_remaining', remaining)),
      job && button('download-queue', 'ap-outlined cat-wide', t('listen_show_queue'), () => openDownloads(phone)),
    ]);
  }
  function bar(job) {
    const by = credit(phone, job);
    const remaining = dl.jobs.length - 1;
    const open = button('download-bar', 'cat-bar', '', () => openDownloads(phone), icon('download', 20));
    open.append(make('span', 'cat-bar-text', [make('b', 'ap-clamp-2', job.title), by && make('span', 'cat-credit', by), progress(job), remaining > 0 && hint(t('ux_get_remaining', remaining))]));
    open.insertAdjacentHTML('beforeend', icon('chevron-right', 16));
    return open;
  }

  function update() {
    if (ended || !styled) return;
    const { current, ready } = dl;
    const first = firstOf(ready);
    const shown = current ?? first;
    const key = !shown ? '' : JSON.stringify([current?.id, current && dl.phaseOf(current), dl.jobs.length, dl.state.paused, first && (first.book?.id ?? first.id)]);
    if (key !== drawn) {
      drawn = key;
      bars = [];
      host.replaceChildren(...(shown ? [make('div', 'cat-library', [
        first && card(first, shown !== first),
        shown !== first && bar(shown),
        current && button('download-notifications', 'ap-text-btn cat-wide', t('ux_net_notifications'), () => phone.handOver('notifications')),
      ])] : []));
      return;
    }
    for (const [line, id] of bars) { const job = dl.job(id); if (job) line.set(job); }
  }

  const off = dl.subscribe((what) => {
    if (ended) return;
    if (phone.visible || what === 'change') update();
    if (what === 'change') host.dispatchEvent(new CustomEvent('catalog:downloads', { bubbles: true }));
  });
  styles('catalog').then(() => { styled = true; update(); });
  return { update, destroy() { ended = true; off(); host.replaceChildren(); } };
}
