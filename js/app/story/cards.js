/** The badge cards of Stats and You (StorySummary.kt, Collection.kt, NewBadges.kt). hooks.js draws them into the other screens. */
import { engine, icon } from '../index.js';
import { styles } from '../styles.js';
import { listening } from '../screens/stats.js';
import './story.strings.js';
import { badgeOf, meter } from './data.js';
import { openStory } from './hooks.js';
import { bar, card, eyebrow, face, fact, line, link, mark, medallion, patch, quiet, rankArt, seal, volumePicture, watchPictures, wire, words } from './parts.js';
import { FLOORS, levelsOf, recordFor, storyOf } from './record.js';

await styles('story');
export { listening };

const GOAL = 600; // ten minutes of audio
/** The record counts by the clock; the goal counts audio, so a faster book gets there sooner. */
export const heardToday = (stats) => stats.week[stats.today] * (stats.speed ?? 1);

/** LevelGoals */
export function goals(w, level) {
  const { t, points } = w;
  if (level.legend) return `<p class="sy-quiet sy-mid">${t('story_next_star', level.next - level.points)}</p>`;
  const next = level.rank + 1;
  return `<p class="sy-accent sy-mid">${t('award_level_left', level.level + 1, points(level.next - level.points))}</p>
<p class="sy-quiet sy-mid">${t('award_rank_from', w.rank(next), points(FLOORS[levelsOf(next)[0] - 1]))}</p>`;
}
export const stars = (n) => '★'.repeat(n) + '☆'.repeat(5 - n);
const standing = (w, { level, points }) => `${w.t('story_level', level)} · ${w.points(points)}`;
export const legendLine = (w, level) => (level.legend ? `<p class="sy-mid">${w.volume(level.volume)} · ${stars(level.stars)}</p>` : '');

/** The card that leads to the waiting seals. */
export const sealLink = (w, story) => card(link('story-seals', w.t('story_seals'), {
  detail: w.t('story_break_info'), art: `<span class="sy-counted">${seal(48)}${story.counting ? `<b>${story.sealed.length}</b>` : ''}</span>`,
}));
export const awardLabel = (w, id) => { const b = badgeOf.get(id); return `${w.name(b)}, ${w.picture(b)}`; };
export const awardButton = (w, id, size) => `<button type="button" class="ap-btn sy-award" data-act="story-award" data-id="${id}" aria-label="${awardLabel(w, id)}">${medallion(id, { size })}</button>`;

/** A card that draws itself again when the record or, through update(), the listening changes. */
function mount(host, phone, markup, acts) {
  const w = words(phone);
  const box = document.createElement('div');
  box.className = 'sy sy-embed';
  host.append(box);
  let html = '';
  const update = () => {
    const next = markup(w, storyOf(phone), listening.statsFor(phone));
    if (next === html) return;
    html = next;
    patch(box, next);
    host.hidden = !next;
  };
  const off = recordFor(phone).subscribe(update);
  const unwire = wire(box, {
    'story-levels': () => openStory(phone, 'levels'), 'story-new-badges': () => openStory(phone, 'new'), 'story-seals': () => openStory(phone, 'seals'),
    'story-collection': () => openStory(phone, 'collection'), 'story-settings': () => openStory(phone, 'settings'), 'story-guide': () => openStory(phone, 'intro'),
    'story-award': (b) => openStory(phone, 'badge', { id: Number(b.dataset.id) }), ...acts,
  });
  const unwatch = watchPictures(box);
  update();
  return { update, destroy() { off(); unwire(); unwatch(); box.remove(); } };
}

function stats(w, s, heard) {
  const { t } = w;
  const parts = [];
  if (s.shown) {
    if (s.pending.length) parts.push(card(link('story-new-badges', t('story_new_badge_count', String(s.pending.length)), { art: `<span class="sy-medal">${icon('award-medal', 26)}</span>` })));
    const done = Math.min(GOAL, heardToday(heard));
    parts.push(card(`<button type="button" class="ap-btn sy-level" data-act="story-levels"><span class="sy-rankrow">${rankArt(s.level.rank, 72)}<span><span class="ap-eyebrow">${t('story_your_rank')}</span><span class="ap-t-headline-small">${w.rank(s.level.rank)}</span><span>${standing(w, s.level)}</span></span><span class="sy-go">${icon('chevron-right', 24)}</span></span>
${legendLine(w, s.level)}${bar(s.level.fraction)}${goals(w, s.level)}</button>
${s.unlocked ? '' : line + quiet(t('award_ten_minutes', w.name(badgeOf.get(1))))}
<p class="ap-t-title-medium">${t('story_streak_goal')}</p><p class="sy-accent">${t('award_goal_progress', w.duration(done), w.duration(GOAL))}</p>${bar(done / GOAL)}
<p class="ap-t-body-medium sy-quiet">${t('award_goal_speed')}</p>${fact(t('story_gold'), `${s.gold} / 3`)}`));
    if (s.sealed.length) parts.push(sealLink(w, s));
    if (s.unlocked) {
      const latest = s.claimed.slice(0, 4);
      const pinned = s.pin && badgeOf.get(s.pin);
      parts.push(card(`${latest.length ? `${eyebrow(t('story_latest'))}<div class="sy-latest">${latest.map((a) => awardButton(w, a.id)).join('')}</div>` : ''}
${link('story-collection', t('story_see_collection'), { detail: `${s.claimed.length} / 100` })}
${pinned ? line + eyebrow(t('story_pinned')) + link('story-pinned', `${w.chapter(pinned.chapter)} · ${w.riddle(pinned)}`, { detail: `${meter(pinned, s, heard).percent}%`, art: face(pinned, s, heard, { size: 60 }), data: ` data-id="${pinned.id}"` }) : ''}`));
    }
    parts.push(card(`${link('story-settings', t('story_display_badges'))}${s.unlocked ? line + link('story-guide', t('story_badge_guide')) : ''}`));
  }
  if (heard.total > 0) parts.push(times(w, s, heard));
  return parts.join('');
}

const KINDS = [['books', 'start_folder'], ['courses', 'shelves_kind_courses'], ['shows', 'shelves_kind_podcasts']];
/** Time by the clock and of the recordings; by kind once something other than audiobooks was heard. */
function times(w, s, heard) {
  const { t } = w;
  const wall = heard.total;
  const content = s.content ? s.content + Math.max(0, wall - s.contentWall) * (heard.speed ?? 1) : wall * (heard.speed ?? 1);
  let kinds = '';
  if (s.base === 'listener') {
    const sums = { books: 0, courses: 0, shows: 0 };
    for (const b of engine.state.books) if (b.start) sums[b.kind] += b.start.position / b.start.speed;
    sums.books += Math.max(0, wall - sums.books - sums.courses - sums.shows);
    if (sums.courses + sums.shows > 0) kinds = `${line}${eyebrow(t('story_time_kind'))}${KINDS.map(([kind, key]) => fact(t(key), w.duration(sums[kind]))).join('')}`;
  }
  return card(`${fact(t('story_wall'), w.duration(wall))}${fact(t('story_content'), w.duration(content))}${kinds}`);
}

export const statsCards = (host, phone) => mount(host, phone, stats, { 'story-pinned': (b) => openStory(phone, 'badge', { id: Number(b.dataset.id) }) });

export const profileRank = (host, phone) => mount(host, phone, (w, s) => (s.shown
  ? `<button type="button" class="ap-btn sy-rankrow is-small" data-act="story-levels">${rankArt(s.level.rank, 44)}<span><span class="ap-t-title-large">${w.rank(s.level.rank)}</span><span class="sy-quiet">${standing(w, s.level)}</span></span><span class="sy-go">${icon('chevron-right', 24)}</span></button>` : ''), {});

export const profileCard = (host, phone) => mount(host, phone, (w, s) => {
  const { t } = w;
  const n = s.level.volume;
  return card(`${s.shown && s.unlocked ? `${link('story-volumes', t('story_volumes'), { detail: `${w.volume(n)} · ${t('story_current')}`, art: volumePicture(n, (n - 1) % 3, 52, 72) })}${line}
${link('story-collection', t('story_collection'), { detail: `${s.claimed.length} / 100`, art: s.claimed.length ? medallion(s.claimed[0].id, { size: 52 }) : seal(52) })}
${link('story-secrets', t('story_secrets'), { detail: `${s.secrets} / 50`, art: mark('compass') })}${line}` : ''}
${link('story-memories', t('story_memories'), { detail: `${t('stats_books_finished')} · ${s.completions.length}`, art: mark('books') })}`);
}, { 'story-volumes': () => openStory(phone, 'volumes'), 'story-secrets': () => openStory(phone, 'secrets'), 'story-memories': () => openStory(phone, 'memories') });
