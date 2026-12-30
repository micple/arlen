/** The catalogue of badges, the drawings and the addresses of the pictures. Loaded with the first badge page, never with the player. */
import { inEdition } from '../edition.js';
import { engine } from '../index.js';
import { HEARD } from './record.js';

const files = new Map();
export function load(name) {
  if (!files.has(name)) {
    files.set(name, fetch(new URL(`../../../data/story/${name}.json`, import.meta.url))
      .then((r) => { if (!r.ok) throw new Error(`${name}: ${r.status}`); return r.json(); })
      .catch((e) => { files.delete(name); throw e; })); // the next call tries again
  }
  return files.get(name);
}
export const badgeUrl = (id, size = 384) => new URL(`../../../assets/story/${size}/${id}.webp`, import.meta.url).href;
export const rankUrl = (n) => new URL(`../../../assets/story/ranks/${n}.webp`, import.meta.url).href;

const [catalogue, drawn] = await Promise.all([load('badges'), load('drawings')]);
export const drawings = drawn;
export const chapters = catalogue.chapters;
export const badges = catalogue.badges;
export const badgeOf = new Map(badges.map((b) => [b.id, b]));
export const chapterOf = new Map(chapters.map((c) => [c.id, c]));

/** Finished recordings, in seconds: the longest, and how many are no longer than two hours. */
const longest = (story) => Math.max(0, ...story.completions.map((c) => engine.book(c.bookId)?.duration ?? 0));
const short = (story) => story.completions.filter((c) => (engine.book(c.bookId)?.duration ?? Infinity) <= 7200).length;
const months = (story) => new Set(story.completions.map((c) => new Date(c.day * 86_400_000).toISOString().slice(0, 7))).size;
/** What the prepared listener has so far, for what is not earned yet. Times in milliseconds, as the targets. Counts follow from the books heard. */
const SO_FAR = {
  6: (s, stats) => Math.min(stats.longestDay * 1.2, 5 * 3600 - 60) * 1000, 10: () => 3, 12: () => 1, 83: () => 1,
  17: (s) => longest(s) * 1000, 18: short, 98: months, 19: () => inEdition({ en: 1, pl: 2 }), 20: () => 4, 21: () => 4, 22: () => 1, 23: () => inEdition({ en: 6, pl: 7 }), 27: () => 3, 29: () => 1, 30: () => 4,
};
/** The books of the two riddles the prepared listener follows. */
const TRAIL = { 43: 'treasure-island', 47: inEdition({ en: 'pride-and-prejudice', pl: 'pl-duma-i-uprzedzenie' }) };
const TIME = new Set([1, 2, 3, 4, 5, 93, 94, 95, 96]);
const STREAK = new Set([8, 9, 84, 85, 86, 87, 88, 89]);
const FINISHED = new Set([13, 14, 15, 16, 99, 100]);

/** How far a badge is: { value, target, fraction, percent }. `stats`: listening.statsFor(phone). */
export function meter(badge, story, stats) {
  const { id, target } = badge;
  const award = story.awards.get(id);
  let value = 0;
  if (award) value = target;
  else if (badge.chapter === 'collecting') {
    const found = story.claimed.filter((a) => a.secret).map((a) => badgeOf.get(a.id).chapter);
    const each = [...new Set(found)].map((c) => found.filter((x) => x === c).length);
    value = { 90: Math.max(0, ...each), 91: each.length, 92: found.length }[id];
  } else if (FINISHED.has(id)) value = story.completions.length;
  else if (story.base !== 'listener') value = 0;
  else if (TIME.has(id)) value = HEARD * 1000;
  else if (STREAK.has(id)) value = stats.streak;
  else if (TRAIL[id]) { // how much of the book was heard
    const book = engine.book(TRAIL[id]);
    value = book?.start ? (book.start.position / book.duration) * 100 : 0;
  } else if (SO_FAR[id]) value = SO_FAR[id](story, stats);
  if (!award) value = Math.min(value, badge.unit === 'ms' ? target - 60_000 : target - 1); // nothing is earned here
  value = Math.max(0, value);
  return { value, target, fraction: value / target, percent: Math.floor((value / target) * 100) };
}
