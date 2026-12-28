/** What the catalogue, the queue and the library's card have in common (DownloadParts.kt, PublicBrowserHost.kt). */
import './downloads.strings.js';
import { engine, langTag, onTap, paintCover, setText } from '../index.js';
import { mayPlay } from '../play.js';
import { libraryFor } from '../library/store.js';
import { downloadsOf } from './store.js';

/** make('p', 'ap-hint', 'words'), make('div', 'cat-row', [child, child]) */
export function make(tag, className = '', content = null) {
  const el = document.createElement(tag);
  if (className) el.className = className;
  if (Array.isArray(content)) el.append(...content.filter(Boolean)); else if (content !== null) el.textContent = content;
  return el;
}
/** A button of the app: glyph is markup from icon(), text is only text. */
export function button(act, className, text, press, glyph = '') {
  const el = make('button', `ap-btn ${className}`);
  el.type = 'button';
  el.dataset.act = act;
  if (glyph) el.innerHTML = glyph;
  if (text) el.append(make('span', '', text));
  onTap(el, press);
  return el;
}
export const circle = (act, label, glyph, press, className = 'is-surface') => {
  const el = button(act, `ap-circle ap-plain ${className}`, '', press, glyph);
  el.setAttribute('aria-label', label);
  return el;
};
export const heading = (text, size, className = '') => { const el = make('p', `ap-heading ${className}`, text); el.style.setProperty('--size', size); return el; };
export const hint = (text, className = '') => make('p', `ap-hint ${className}`, text);

/** 1 MB = 1 000 000 bytes, as in a data plan. */
export function megabytes(phone, bytes) {
  const n = new Intl.NumberFormat(langTag(phone.lang), { maximumFractionDigits: bytes < 1e7 ? 1 : 0, useGrouping: false }).format(bytes / 1e6);
  return phone.t('format_megabytes', n);
}
/** "Read by Mark F. Smith · version 3", or '' when nobody is named. */
export function credit(phone, { reader, version }) {
  const who = reader === '*' ? phone.t('catalog_readers') : reader ? phone.t('book_read_by', reader) : null;
  return [who, version].filter(Boolean).join(' · ');
}
/** A recording's cover: the library's own small picture, or its stand-in design. `width` in px; the slot never changes its size. */
export function coverSlot(width, book) {
  const el = make('span', 'cat-cover');
  el.setAttribute('aria-hidden', 'true');
  el.style.width = `${width}px`;
  paintCover(el, book);
  return el;
}
const PICTURES = new URL('../../../assets/catalog-covers/', import.meta.url).href;
/** For paintCover: an order in the queue, or a recording with the title of its work. */
export const bookFrom = ({ id, title, author, lang, cover, design }) => ({ id: `catalog:${id}`, title, author, lang, ...(cover && { picture: PICTURES + cover }), ...(design && { design }) });

const REASONS = { preparing: 'ux_net_preparing', downloading: 'download_status_downloading', saving: 'ux_net_saving', queued: 'catalog_waiting_book' };
/**
 * The line, "42% · 41 MB of 98 MB" and the reason. compact: one line for lists. → { el, set(job) }
 * No live region: a screen reader would be told every step over the control the listener is trying to reach.
 */
export function progressView(phone, dl, { compact = false, downloading = REASONS.downloading } = {}) {
  const bar = make('span', 'ap-linear', [make('i')]);
  const numbers = make('p', 'cat-facts');
  const reason = hint('');
  const el = make('div', 'cat-progress', [bar, numbers, reason]);
  bar.setAttribute('aria-hidden', 'true');
  return {
    el,
    set(job) {
      const phase = dl.phaseOf(job);
      const bytes = dl.bytesOf(job);
      const percent = Math.floor((100 * bytes) / (job.bytes || 1));
      bar.style.setProperty('--p', String(percent / 100));
      setText(numbers, phone.t('ux_net_progress', percent, megabytes(phone, bytes), megabytes(phone, job.bytes)));
      setText(reason, phone.t(phase === 'paused' ? (dl.state.paused ? 'catalog_paused_all' : 'catalog_paused') : phase === 'downloading' ? downloading : REASONS[phase]));
      numbers.hidden = compact && phase !== 'downloading';
      reason.hidden = compact && phase === 'downloading';
    },
  };
}

/** CatalogDialog: a heading, contents that scroll with the buttons, the buttons at the end. fill(box, close) → [buttons] */
export function dialog(phone, title, fill) {
  return phone.dialog({
    label: title, className: 'cat-dialog',
    build(el, close) {
      const box = make('div', 'cat-dialog-text');
      const foot = make('div', 'cat-dialog-foot');
      el.append(heading(title, 22), box, foot);
      foot.append(...fill(box, close));
    },
  });
}
/** QuestionDialog in red words. → true when it was meant */
export const ask = (phone, { title, name, body, yes, no }) => dialog(phone, title, (box, close) => {
  box.append(make('p', 'cat-strong', name), make('p', '', body));
  return [button('dialog-cancel', 'ap-text-btn', no, () => close(false)), button('dialog-confirm', 'ap-text-btn is-danger', yes, () => close(true))];
});

/** "Remove from queue" asks first. */
export async function cancelJob(phone, job) {
  const { t } = phone;
  const dl = downloadsOf(libraryFor(phone));
  const note = dl.state.folder ? ` ${t('catalog_confirm_remove')}` : '';
  if (await ask(phone, { title: t('catalog_cancel'), name: job.title, body: t('catalog_cancel_body') + note, yes: t('catalog_cancel'), no: t('integration_keep') })) dl.cancel(job.id);
}
/** "Remove download" asks first. Its place and bookmarks stay for the day it is downloaded again. */
export async function removeReady(phone, { book }) {
  const { t } = phone;
  const dl = downloadsOf(libraryFor(phone));
  const note = dl.state.folder ? ` ${t('catalog_confirm_remove')}` : '';
  if (await ask(phone, { title: t('catalog_remove'), name: book.title, body: t('catalog_remove_body') + note, yes: t('action_delete'), no: t('action_cancel') })) dl.remove(book.id);
}
/** "Listen" and "Resume" of a finished download: the player opens and plays. */
export function listen(phone, bookId) {
  if (!mayPlay(phone, bookId)) return false;
  engine.stopSample();
  engine.selectBook(bookId, { play: true });
  libraryFor(phone).played(bookId);
  phone.show('player');
  return true;
}
export const isStarted = (book) => book.status === 'started';
