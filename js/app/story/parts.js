/** Pieces of the badge pages (StoryWidgets.kt, BadgeFace.kt) as markup, and the words that go with them. */
import { icon, langTag, paintCover } from '../index.js';
import { durationLabel } from '../library/parts.js';
import { timeLabel } from '../format.js';
import { blank, ornament, secretBack, volumeArt, waxSeal } from './art.js';
import { badgeUrl, chapterOf, meter, rankUrl } from './data.js';
import { bookNow } from './record.js';

export const esc = (text) => String(text).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const ROMAN = ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X'];
/** storyKey: how titles and authors are compared in a search. */
export const key = (text) => String(text ?? '').toLowerCase().normalize('NFKD').replaceAll('ł', 'l').replace(/\p{M}/gu, '').replace(/['’]/g, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

/** The words of one phone. */
export function words(phone) {
  const t = (name, ...args) => esc(phone.t(name, ...args));
  const item = (name, i) => t(`${name}:${i}`);
  const w = {
    t,
    points: (n) => t('story_points', n),
    duration: (seconds) => esc(durationLabel(phone.t, seconds)),
    date: (day) => esc(new Intl.DateTimeFormat(langTag(phone.lang), { dateStyle: 'medium', timeZone: 'UTC' }).format(new Date(day * 86_400_000))),
    name: (b) => item('story_badge_names', b.id - 1),
    picture: (b) => item('story_badge_art', b.id - 1),
    hint: (b) => item('story_hints', b.id - 31),
    reply: (b) => item('story_replies', b.id - 31),
    chapter: (id) => item('story_chapters', chapterOf.get(id).n),
    riddle: (b) => t('story_riddle', b.riddle),
    rank: (n) => item('story_ranks', Math.min(n, 11) - 1),
    volume: (n) => (n > 10 ? t('story_legend_volume', ROMAN[n - 10] ?? n - 10) : t('story_volume', ROMAN[n])),
    rule(b) {
      const text = item('story_badge_rules', b.id - 1);
      if (b.byAuthor) return `${text} · ${w.duration(b.target / 1000)}<br>${t('story_by_author')}`;
      return b.kind === 'secret' ? `${text} · ${b.target}%` : text;
    },
    progress(b, m) {
      if (b.unit === 'percent') return `${m.percent}%`;
      return b.unit === 'ms' ? `${w.duration(m.value / 1000)} / ${w.duration(m.target / 1000)}` : `${m.value} / ${m.target}`;
    },
    mark: (m) => esc(m.label ?? phone.t('bookmark_default_label', timeLabel(m.position))),
  };
  return w;
}

/* ---------- pieces ---------- */

export const card = (body, more = '') => `<div class="sy-card"${more}>${body}</div>`;
export const line = '<i class="sy-line"></i>';
export const eyebrow = (text) => `<p class="ap-eyebrow">${text}</p>`;
export const section = (text, more = '') => `<p class="ap-t-headline-small sy-section ${more}">${text}</p>`;
export const fact = (label, value) => `<p class="sy-fact"><span>${label}</span><b class="ap-t-label-large">${value}</b></p>`;
export const quiet = (text) => `<p class="sy-quiet">${text}</p>`;
export const bar = (fraction) => `<span class="ap-progress sy-bar" style="--p:${Math.min(1, Math.max(0, fraction)).toFixed(3)}" aria-hidden="true"><i></i></span>`;
export const main = (act, label, { off = false, data = '' } = {}) => `<button type="button" class="ap-btn ap-filled sy-main" data-act="${act}"${data}${off ? ' aria-disabled="true"' : ''}>${label}</button>`;
export const textButton = (act, label, data = '') => `<button type="button" class="ap-btn ap-text-btn" data-act="${act}"${data}>${label}</button>`;
export const chip = (act, label, on, data = '') => `<button type="button" class="ap-btn ap-chip" data-act="${act}" aria-pressed="${on}"${data}>${label}</button>`;
/** StoryLink: a row that leads further. */
export const link = (act, title, { detail = '', art = '', data = '' } = {}) => `<button type="button" class="ap-btn sy-link" data-act="${act}"${data}>${art}<span class="sy-link-text"><span class="ap-t-title-large">${title}</span>${detail ? `<span class="ap-t-body-medium sy-quiet">${detail}</span>` : ''}</span><span class="sy-go">${icon('chevron-right', 24)}</span></button>`;
export const mark = (name) => `<span class="sy-mark">${icon(name, 28)}</span>`;

/* ---------- pictures: always decoration, the words are beside them or in the button's name ---------- */

const sized = (size) => (size ? `style="width:${size}px"` : '');
/** The picture of a badge in full colour. */
export const medallion = (id, { size = 0, large = false, lazy = true, alt = '' } = {}) => `<span class="sy-face" data-key="${id}${large ? 'l' : ''}" ${sized(size)}><img class="sy-blank" src="${blank()}" alt=""><img src="${badgeUrl(id, large ? 640 : 384)}" width="384" height="384" alt="${alt}" decoding="async"${lazy ? ' loading="lazy"' : ''}></span>`;
export const seal = (size = 0) => `<span class="sy-face" data-key="seal" ${sized(size)}><img src="${waxSeal()}" width="400" height="400" alt=""></span>`;
/** The side of a badge that the listener may see. A secret that is not claimed never gives its number away in an address. */
export function face(badge, story, stats, { size = 0, large = false, lazy = true, alt = '' } = {}) {
  const award = story.awards.get(badge.id);
  if (award) return award.claimed ? medallion(badge.id, { size, large, lazy, alt }) : seal(size);
  if (badge.kind === 'secret') return `<span class="sy-face" data-key="back-${badge.chapter}" ${sized(size)}><img src="${secretBack(badge.chapter)}" width="400" height="400" alt=""></span>`;
  const { fraction } = meter(badge, story, stats);
  const width = size || (large ? 350 : 114);
  const stroke = (Math.min(5, Math.max(2, width * 0.028)) / width) * 100;
  const ring = (more) => `<circle cx="50" cy="50" r="${(50 - stroke / 2).toFixed(2)}" stroke-width="${stroke.toFixed(2)}" ${more}/>`;
  return `<span class="sy-face is-sepia" data-key="${badge.id}s${large ? 'l' : ''}" ${sized(size)}><img class="sy-blank" src="${blank()}" alt=""><img src="${badgeUrl(badge.id, large ? 640 : 384)}" width="384" height="384" alt="${alt}" decoding="async"${lazy ? ' loading="lazy"' : ''}><svg viewBox="0 0 100 100" fill="none" aria-hidden="true">${ring('stroke="var(--app-ink)" stroke-opacity=".24"')}${fraction > 0 ? ring(`stroke="#DC9014" stroke-linecap="round" pathLength="100" stroke-dasharray="${(fraction * 100).toFixed(1)} 100" transform="rotate(-90 50 50)"`) : ''}</svg></span>`;
}
/** The book of a rank; 12 is the sealed one. `step`: with the ornaments of that level. */
export const rankArt = (n, size, step = 1) => `<span class="sy-rank${step > 1 ? ' is-adorned' : ''}" data-key="rank${n}" ${sized(size)}><img src="${rankUrl(n)}" width="350" height="350" alt="" decoding="async">${ornament(step)}</span>`;
export const volumePicture = (n, design, w, h) => `<img class="sy-volume" src="${volumeArt(n, design)}" width="${w}" height="${h}" alt="" style="width:${w}px;height:${h}px">`;
/** A slot for the cover of a book; paintSlots() fills it. */
export const jacket = (bookId, w, h) => `<span class="sy-cover" data-keep="${esc(bookId)}" data-cover-of="${esc(bookId)}" aria-hidden="true"${w ? ` style="width:${w}px;height:${h}px"` : ''}></span>`;
export function paintSlots(root) {
  for (const slot of root.querySelectorAll('[data-cover-of]')) {
    const book = bookNow(slot.dataset.coverOf);
    if (book) paintCover(slot, book);
  }
}

/* ---------- drawing ---------- */

/** Makes `el` look like `html` with as few changes as possible: pictures, scrolling, focus and what was typed stay. */
export function patch(el, html) {
  const next = el.cloneNode(false);
  next.innerHTML = html;
  children(el, next);
  paintSlots(el);
}
const alike = (a, b) => a.nodeType === b.nodeType && a.nodeName === b.nodeName
  && (a.nodeType !== 1 || (a.dataset.act === b.dataset.act && a.dataset.key === b.dataset.key && a.dataset.keep === b.dataset.keep && a.dataset.id === b.dataset.id));
function children(from, to) {
  let at = from.firstChild;
  for (const node of [...to.childNodes]) {
    let match = at;
    while (match && !alike(match, node)) match = match.nextSibling;
    if (!match) { from.insertBefore(node, at); continue; }
    while (at !== match) { const gone = at; at = at.nextSibling; gone.remove(); }
    at = match.nextSibling;
    sync(match, node);
  }
  while (at) { const gone = at; at = at.nextSibling; gone.remove(); }
}
function sync(from, to) {
  if (from.nodeType !== 1) { if (from.nodeValue !== to.nodeValue) from.nodeValue = to.nodeValue; return; }
  if (from.dataset.keep !== undefined) return; // looked after elsewhere: a painted cover, a field, a drawn card
  for (const { name } of [...from.attributes]) if (!to.hasAttribute(name) && name !== 'data-in') from.removeAttribute(name);
  for (const { name, value } of to.attributes) if (from.getAttribute(name) !== value) from.setAttribute(name, value);
  children(from, to);
}

/** One listener for all buttons of a box: acts['data-act'](button). */
export function wire(box, acts) {
  const click = (event) => {
    const button = event.target.closest('[data-act]');
    if (button && box.contains(button) && button.getAttribute('aria-disabled') !== 'true') acts[button.dataset.act]?.(button);
  };
  box.addEventListener('click', click);
  return () => box.removeEventListener('click', click);
}
/** A picture that has arrived takes the place of the blank medal. */
export function watchPictures(box) {
  const loaded = (event) => { if (event.target.matches?.('.sy-face > img:not(.sy-blank)')) event.target.parentElement.dataset.in = ''; };
  box.addEventListener('load', loaded, true);
  return () => box.removeEventListener('load', loaded, true);
}
