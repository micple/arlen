/** Fixed data for tests: ?fixture=golden|golden-chapters|worst|worst-one|end|timer|timer-chapter|bedtime|return. See docs/kit-api.md and docs/spec2/api-engine.md. */
import { makeBook } from './books.js';
import { engine } from './engine.js';

const at = (book, position, speed) => ({ ...book, start: { position, speed, completed: false } });
const LONG_TITLE = 'The Life and Strange Surprizing Adventures of Robinson Crusoe, of York, Mariner: Who Lived Eight and Twenty Years All Alone in an Un-inhabited Island on the Coast of America';
const LONG_AUTHOR = 'Przemysław Bartholomew Fitzgerald-Wiśniewski and Associates';

const orbit = makeBook({
  id: 'orbit', title: 'Orbit of Silence', author: 'Jan Nowak', duration: 7320,
  titles: ['I · The Lighthouse', 'II · Salt and Cedar', 'III · The Lamp Room', 'IV · Afterword'], starts: [0, 2400, 4800, 7200],
});
// The list in docs/ref/chapters-*.png: 32 chapters of 3:48, chapter 27 active at 0:12.
const listed = { 24: 'The Island\'s Edge', 25: 'What the Gulls Knew', 26: 'The Long Silence', 27: 'Smoke and Ash', 28: 'Voices in the Reeds', 29: 'The Bronze Mirror', 30: 'Daughters of Helios', 31: 'The Tide Turns', 32: 'An Oath Under Stars' };
const orbit32 = makeBook({
  id: 'orbit32', title: 'Orbit of Silence', author: 'Jan Nowak', duration: 32 * 228.75,
  titles: Array.from({ length: 32 }, (_, i) => `${i + 1}. ${listed[i + 1] ?? 'Chapter'}`), starts: Array.from({ length: 32 }, (_, i) => i * 228.75),
});
const worst = makeBook({
  id: 'worst', title: LONG_TITLE, author: LONG_AUTHOR, duration: 360061, format: 'files',
  titles: Array.from({ length: 60 }, (_, i) => `${i + 1} - In Which the Narrator Explains at Considerable Length Why He Left Home`),
  starts: Array.from({ length: 60 }, (_, i) => i * 6001),
});
const single = makeBook({ id: 'one', title: 'Nieprzewidywalnedługiesłowobezspacjiwtytule i inne opowiadania', author: null, duration: 359999, titles: ['Konstantynopolitańczykowianeczka i jej niezwykłe przygody'] });

const GOLDEN = { books: [at(orbit, 2460, 1.25)], bookId: 'orbit', playing: true, timeScale: 0 };
export const FIXTURES = {
  golden: GOLDEN,
  'golden-chapters': { books: [at(orbit32, 26 * 228.75 + 12, 1.25)], bookId: 'orbit32', playing: true, timeScale: 0 },
  worst: { books: [at(worst, 359999, 1.75)], bookId: 'worst', timeScale: 0, playing: true, shake: true, skipBack: 60, skipForward: 60, bookmarks: [{ position: 0 }, { position: 359999, label: 'W'.repeat(20) + ' a very long bookmark name that uses all of the eighty charact' }, ...Array.from({ length: 12 }, (_, i) => ({ position: 1000 + i * 977 }))] },
  'worst-one': { books: [at(single, 0, 0.55)], bookId: 'one', timeScale: 0 },
  // The golden player with something going on: a timer of 30 minutes, one to the chapter's end, one of the bedtime schedule, the way back after a jump.
  timer: { ...GOLDEN, sleep: { minutes: 30, remaining: 1798 }, sleepPoint: 2400, shake: true },
  'timer-chapter': { ...GOLDEN, sleep: { endOfChapter: true }, sleepPoint: 2460 },
  bedtime: { ...GOLDEN, clock: '23:15', schedule: { enabled: true, start: 1320, end: 360, minutes: 20 }, sleep: { minutes: 20, remaining: 1130, automatic: true }, sleepPoint: 2100 },
  return: { ...GOLDEN, seekUndo: true, seekReturn: 720 },
  end: { books: [{ ...orbit, start: { position: 7320, speed: 1.25, completed: true } }], bookId: 'orbit' },
};

/** Loads ?fixture=name if the address asks for one. Returns its name or null. */
export function loadFixtureFromUrl() {
  const name = new URLSearchParams(location.search).get('fixture');
  if (!name || !FIXTURES[name]) return null;
  engine.loadFixture(FIXTURES[name]);
  return name;
}
