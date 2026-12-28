/**
 * The demo library: twelve public-domain classics, an invented language course and two invented podcasts.
 * The classics have a real recording each: their chapters are its sections, with its lengths and names (recordings.data.js,
 * written by tools/audio/data.mjs). The course and the podcasts have none, and their lengths are invented.
 *
 * format (all three are real app behaviours, see docs/facts.md 2.4)
 *   'm4b'    one file with chapter names inside
 *   'files'  a folder of MP3 files: each file is a chapter, named after the file, also when the recording has a name for it
 *   'single' one long file without chapters: split into 15-minute parts called "Chapter N"
 */
import { prefs } from '../site/prefs.js';
import { RECORDINGS } from './recordings.data.js';

export { paintBackdrop, paintCover } from './covers/paint.js';

const hms = (text) => text.split(':').reduce((total, part) => total * 60 + Number(part), 0);
const numbered = (count, name) => Array.from({ length: count }, (_, i) => name(i + 1, String(i + 1).padStart(2, '0')));

/** Splits a duration into uneven but repeatable chapter lengths, in whole seconds. */
function split(titles, duration, seed) {
  let h = seed;
  const weights = titles.map(() => {
    h = (Math.imul(h, 1103515245) + 12345) >>> 0;
    return 0.65 + ((h >>> 8) % 1000) / 1400;
  });
  const sum = weights.reduce((a, b) => a + b, 0);
  let acc = 0;
  const starts = weights.map((w) => {
    const start = Math.round((acc / sum) * duration);
    acc += w;
    return start;
  });
  return titles.map((title, i) => ({ title, start: starts[i], end: starts[i + 1] ?? duration }));
}

/** A section's name as the phone shows it: "Chapter 11: The Voyage" → "The Voyage"; one that is only a number stays. The rows are numbered. */
const bare = (title) => title.replace(/^Chapter \d+: /, '');

/**
 * Turns a short description into a book the engine can play.
 * A book with a recording has its sections. Otherwise give `titles` (lengths are generated) or `starts` (exact chapter
 * starts, seconds) with `titles`.
 */
export function makeBook(def) {
  const recorded = RECORDINGS[def.id];
  let duration = typeof def.duration === 'string' ? hms(def.duration) : def.duration;
  let chapters;
  if (recorded) {
    duration = 0;
    const files = def.format === 'files' && numbered(recorded.sections.length, (n, nn) => `${def.fileName ?? def.title} - ${nn}`);
    chapters = recorded.sections.map(([title, seconds], i) => ({ title: files ? files[i] : bare(title), start: duration, end: duration += seconds }));
  } else if (def.format === 'single') {
    const part = 15 * 60;
    chapters = numbered(Math.max(1, Math.ceil(duration / part)), (n) => `Chapter ${n}`)
      .map((title, i) => ({ title, start: i * part, end: Math.min((i + 1) * part, duration) }));
  } else if (def.starts) {
    chapters = def.titles.map((title, i) => ({ title, start: def.starts[i], end: def.starts[i + 1] ?? duration }));
  } else {
    chapters = split(def.titles, duration, [...def.id].reduce((a, c) => a * 31 + c.charCodeAt(0), 7) >>> 0);
  }
  return Object.freeze({
    id: def.id,
    title: def.title,
    author: def.author ?? null,
    lang: def.lang ?? 'en',
    format: def.format ?? 'm4b',
    kind: def.kind ?? 'books',
    duration,
    chapters: Object.freeze(chapters.map((c) => Object.freeze(c))),
    favorite: Boolean(def.favorite),
    tags: Object.freeze(def.tags ?? []),
    fileCount: def.format === 'files' ? chapters.length : 1,
    // The names in the folder, without their ending.
    fileNames: Object.freeze(def.format === 'files' ? chapters.map((c) => c.title) : [def.title]),
    // What can be heard: one file for each chapter, see audioFile.
    recording: recorded ? Object.freeze({ reader: recorded.reader, files: Object.freeze(chapters.map((_, i) => `${def.id}/${String(i + 1).padStart(3, '0')}.mp3`)) }) : null,
    start: def.start ?? null,
  });
}

export const FEATURED = 'treasure-island';

/** The demo's tags are the owner's own words, so they follow the site's language. A tag a visitor types is a plain string. */
const TAGS = {
  adventure: { en: 'adventure', pl: 'przygoda' },
  sea: { en: 'sea', pl: 'morze' },
  romance: { en: 'romance', pl: 'romans' },
  mystery: { en: 'mystery', pl: 'kryminał' },
  gothic: { en: 'gothic', pl: 'gotyk' },
  'science fiction': { en: 'science fiction', pl: 'fantastyka naukowa' },
  children: { en: 'children', pl: 'dla dzieci' },
};
const DEMO_TAG = 'demo:'; // marks a tag from the table: 'demo:sea'
/** The words to show and to search for. Compare and store the tag itself. */
export function tagLabel(tag, lang = prefs.get().siteLang) {
  const words = tag.startsWith(DEMO_TAG) ? TAGS[tag.slice(DEMO_TAG.length)] : null;
  return words ? words[lang] ?? words.en : tag.replace(DEMO_TAG, ''); // a tag no longer in the table keeps its word
}

/** `start`: where a first-time visitor finds the book: [chapter number, seconds into it, speed]. */
export const BOOKS = Object.freeze([
  { id: 'treasure-island', title: 'Treasure Island', author: 'Robert Louis Stevenson', start: [11, 252, 1.25], favorite: true, tags: ['adventure', 'sea'] },
  { id: 'pride-and-prejudice', title: 'Pride and Prejudice', author: 'Jane Austen', start: [18, 340, 1.1], tags: ['romance'] },
  { id: 'the-war-of-the-worlds', title: 'The War of the Worlds', author: 'H. G. Wells', format: 'files', tags: ['science fiction'] },
  { id: 'hound-of-the-baskervilles', title: 'The Hound of the Baskervilles', author: 'Arthur Conan Doyle', start: 'finished', favorite: true, tags: ['mystery'] },
  { id: 'frankenstein', title: 'Frankenstein', author: 'Mary Shelley', start: 'finished', tags: ['gothic'] },
  { id: 'the-time-machine', title: 'The Time Machine', author: 'H. G. Wells', favorite: true, tags: ['science fiction'] },
  { id: 'dr-jekyll-and-mr-hyde', title: 'Strange Case of Dr Jekyll and Mr Hyde', author: 'Robert Louis Stevenson', format: 'files', fileName: 'Jekyll and Hyde', start: 'finished', tags: ['gothic'] },
  { id: 'alice-in-wonderland', title: 'Alice’s Adventures in Wonderland', author: 'Lewis Carroll', start: 'finished', favorite: true, tags: ['children'] },
  { id: 'the-wind-in-the-willows', title: 'The Wind in the Willows', author: 'Kenneth Grahame', tags: ['children'] },
  { id: 'a-christmas-carol', title: 'A Christmas Carol', author: 'Charles Dickens', format: 'files', start: [2, 640, 1.2], favorite: true },
  { id: 'around-the-world-in-eighty-days', title: 'Around the World in Eighty Days', author: 'Jules Verne', tags: ['adventure'] },
  { id: 'the-call-of-the-wild', title: 'The Call of the Wild', author: 'Jack London', tags: ['adventure'] },
  // An invented course: invented title, invented publisher, invented lessons.
  { id: 'italiano-1', lang: 'it', kind: 'courses', title: 'Italiano 1', author: 'Casa Arancio', duration: '3:40:00', format: 'files', titles: ['Buongiorno', 'Mi chiamo…', 'Un caffè, per favore', 'Quanto costa?', 'La famiglia', 'Che ore sono?', 'Al mercato', 'In treno', 'Il tempo', 'Ripasso'].map((t, i) => `Lezione ${String(i + 1).padStart(2, '0')} - ${t}`), start: [4, 505, 0.85] },
  { id: 'italiano-2', lang: 'it', kind: 'courses', title: 'Italiano 2', author: 'Casa Arancio', duration: '4:05:30', format: 'files', titles: ['Ieri', 'Domani', 'Al ristorante', 'Una telefonata', 'Dal medico', 'In vacanza', 'Cerco casa', 'Ripasso'].map((t, i) => `Lezione ${String(i + 11).padStart(2, '0')} - ${t}`) },
  // Two invented shows, their episodes as files on the phone. 'shows' is the app's own name for this kind; it prints "Podcasts".
  { id: 'kettle-and-compass', kind: 'shows', title: 'Kettle & Compass', author: 'Mara Lind', duration: '6:52:10', format: 'files', titles: ['The Night Ferry', 'A Map with No North', 'Tea at the Border', 'The Slow Train', 'Lost Luggage', 'One Street, Four Seasons', 'The Lighthouse Keeper’s Bus', 'Rain in the Forecast', 'Postcards Never Sent', 'The Long Way Home'].map((t, i) => `Episode ${String(i + 1).padStart(2, '0')} - ${t}`) },
  { id: 'the-lantern-hour', kind: 'shows', title: 'The Lantern Hour', author: 'Radio Lantern', duration: '5:36:40', format: 'files', titles: ['The Clockmaker’s Window', 'Footsteps on the Pier', 'The Borrowed Coat', 'Nobody at Number Nine', 'Snow on the Line', 'The Last Tram', 'A Voice in the Orchard', 'The Glass Garden'].map((t, i) => `Episode ${String(i + 1).padStart(2, '0')} - ${t}`) },
].map((def) => {
  const book = makeBook({ ...def, tags: def.tags?.map((tag) => DEMO_TAG + tag), start: null });
  let start = null;
  if (def.start === 'finished') start = { position: book.duration, speed: 1, completed: true };
  else if (def.start) {
    const [chapter, offset, speed] = def.start;
    start = { position: book.chapters[chapter - 1].start + offset, speed, completed: false };
  }
  return Object.freeze({ ...book, start }); // its cover: js/app/covers/store.js
}));

/** Two moments the example's owner has kept: [chapter number, seconds into it]. Without names, so the app's own words stand for one. */
const KEPT = [[3, 137], [11, 74]].map(([chapter, offset], i) => Object.freeze({
  id: `example-${i + 1}`, bookId: FEATURED, position: BOOKS.find((b) => b.id === FEATURED).chapters[chapter - 1].start + offset, label: null, createdAt: i + 1,
}));
/** The book a first-time visitor finds on the player, and its bookmarks: the same in every site language. `start` can override its place. */
export const featuredFor = () => ({ id: FEATURED, start: {}, bookmarks: KEPT });

/** The recording of a chapter (from 0), relative to the audio base, or null when there is none. */
export const audioFile = (bookId, chapterIndex) => BOOKS.find((b) => b.id === bookId)?.recording?.files[chapterIndex] ?? null;

/** The twelve classics, without the course and the podcasts. */
export const CLASSICS = Object.freeze(BOOKS.filter((b) => b.kind === 'books').map((b) => b.id));

/** Demo shelves, each of one folder (library/folders.js), so no book stands on two. `color` indexes --app-shelf-0…5. The built-in "All books" is not listed here. */
export const SHELVES = Object.freeze([
  { id: 'novels', name: { en: 'Novels', pl: 'Powieści' }, color: 1, kind: 'books', bookIds: ['treasure-island', 'pride-and-prejudice', 'the-war-of-the-worlds', 'hound-of-the-baskervilles', 'frankenstein', 'the-time-machine', 'dr-jekyll-and-mr-hyde', 'a-christmas-carol', 'around-the-world-in-eighty-days', 'the-call-of-the-wild'] },
  { id: 'bedtime', name: { en: 'Bedtime', pl: 'Na dobranoc' }, color: 5, kind: 'books', bookIds: ['alice-in-wonderland', 'the-wind-in-the-willows'] },
  { id: 'italian', name: { en: 'Italian course', pl: 'Kurs włoskiego' }, color: 2, kind: 'courses', bookIds: ['italiano-1', 'italiano-2'] },
  { id: 'podcasts', name: { en: 'Podcasts', pl: 'Podcasty' }, color: 3, kind: 'shows', bookIds: ['kettle-and-compass', 'the-lantern-hour'] },
]);
