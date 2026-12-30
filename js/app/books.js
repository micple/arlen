/**
 * The English demo library; the Polish one is made from it by books.pl.js, with recordings of its own. Which of them the page has: edition.js.
 *
 * 116 titles on eight shelves: 96 public-domain classics, an invented publisher's Italian courses and ten invented podcasts.
 * Twelve of the classics have a real recording each: their chapters are its sections, with its lengths and names (recordings.data.js,
 * written by tools/audio/data.mjs). Everything else has none (recording: null): it is there to be seen, and its lengths
 * are invented. The other 84 classics are in books.silent.js.
 *
 * format (all three are real app behaviours, see docs/facts.md 2.4)
 *   'm4b'    one file with chapter names inside
 *   'files'  a folder of MP3 files: each file is a chapter, named after the file, also when the recording has a name for it
 *   'single' one long file without chapters: split into 15-minute parts called "Chapter N"
 */
import { prefs } from '../site/prefs.js';
import { POLISH_FIRST, polishBooks } from './books.pl.js';
import { SILENT } from './books.silent.js';
import { EDITION, inEdition } from './edition.js';
import { RECORDINGS as ENGLISH_RECORDINGS } from './recordings.data.js';
import { RECORDINGS as POLISH_RECORDINGS } from './recordings.pl.data.js';

const RECORDINGS = inEdition({ en: ENGLISH_RECORDINGS, pl: POLISH_RECORDINGS });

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

/** A section's name as the phone shows it: "Chapter 11: The Voyage" → "The Voyage", "Rozdział X. Podróż" → "Podróż", "I. Duch Marleya" → "Duch Marleya"; one that is only a number stays. The rows are numbered. */
const NUMBER = inEdition({ en: /^Chapter \d+: /, pl: /^(?:Rozdział )?(?:[IVXLC]+|\d+)\. (?=.)/ });
const bare = (title) => title.replace(NUMBER, '');

/**
 * Turns a short description into a book the engine can play.
 * A book with a recording has its sections. Otherwise give `titles` (lengths are generated) or `starts` (exact chapter
 * starts, seconds) with `titles`. `audio`: the name of the recording and of its folder, where it is not the book's id.
 */
export function makeBook(def) {
  const audio = def.audio ?? def.id;
  const recorded = RECORDINGS[audio];
  let duration = typeof def.duration === 'string' ? hms(def.duration) : def.duration;
  let chapters;
  if (recorded) {
    duration = 0;
    const files = def.format === 'files' && numbered(recorded.sections.length, (n, nn) => `${def.fileName ?? def.title} - ${nn}`);
    chapters = recorded.sections.map(([title, seconds], i) => ({ title: files ? files[i] : bare(title), start: duration, end: duration += seconds }));
  } else if (def.format === 'single') {
    const part = 15 * 60;
    chapters = numbered(Math.max(1, Math.ceil(duration / part)), (n) => `${inEdition({ en: 'Chapter', pl: 'Rozdział' })} ${n}`)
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
    recording: recorded ? Object.freeze({ reader: recorded.reader, files: Object.freeze(chapters.map((_, i) => `${audio}/${String(i + 1).padStart(3, '0')}.mp3`)) }) : null,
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
const ENGLISH = [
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
  ...SILENT,
  // Invented courses: invented titles, one invented publisher, invented lessons.
  { id: 'italiano-1', lang: 'it', kind: 'courses', title: 'Italiano 1', author: 'Casa Arancio', duration: '3:40:00', format: 'files', titles: ['Buongiorno', 'Mi chiamo…', 'Un caffè, per favore', 'Quanto costa?', 'La famiglia', 'Che ore sono?', 'Al mercato', 'In treno', 'Il tempo', 'Ripasso'].map((t, i) => `Lezione ${String(i + 1).padStart(2, '0')} - ${t}`), start: [4, 505, 0.85] },
  { id: 'italiano-2', lang: 'it', kind: 'courses', title: 'Italiano 2', author: 'Casa Arancio', duration: '4:05:30', format: 'files', titles: ['Ieri', 'Domani', 'Al ristorante', 'Una telefonata', 'Dal medico', 'In vacanza', 'Cerco casa', 'Ripasso'].map((t, i) => `Lezione ${String(i + 11).padStart(2, '0')} - ${t}`) },
  { id: 'italiano-3', lang: 'it', kind: 'courses', title: 'Italiano 3', author: 'Casa Arancio', duration: '4:22:15', format: 'files', genre: 'Language', design: 'PR05', titles: ['Da bambino', 'Che tempo farà?', 'In ufficio', 'Un invito a cena', 'La ricetta della nonna', 'Al cinema', 'In banca', 'Ripasso'].map((t, i) => `Lezione ${String(i + 19).padStart(2, '0')} - ${t}`) },
  { id: 'italiano-4', lang: 'it', kind: 'courses', title: 'Italiano 4', author: 'Casa Arancio', duration: '4:38:50', format: 'files', genre: 'Language', design: 'UN09', titles: ['Se avessi tempo', 'Una lettera', 'Alla radio', 'Il giornale', 'Modi di dire', 'Una gita in montagna', 'Arrivederci', 'Ripasso generale'].map((t, i) => `Lezione ${String(i + 27).padStart(2, '0')} - ${t}`) },
  { id: 'italiano-5', lang: 'it', kind: 'courses', title: 'Italiano 5', author: 'Casa Arancio', duration: '4:51:05', format: 'files', genre: 'Language', design: 'UN13', titles: ['Una casa in campagna', 'Dal parrucchiere', 'Lettere e pacchi', 'La squadra del cuore', 'Un malinteso', 'In biblioteca', 'Le stagioni', 'Ripasso'].map((t, i) => `Lezione ${String(i + 35).padStart(2, '0')} - ${t}`) },
  { id: 'italiano-6', lang: 'it', kind: 'courses', title: 'Italiano 6', author: 'Casa Arancio', duration: '5:03:40', format: 'files', genre: 'Language', design: 'UN22', titles: ['Il colloquio', 'Una cena tra amici', 'Vecchie fotografie', 'La strada sbagliata', 'Promesse', 'Un giorno di sciopero', 'Il mio quartiere', 'Ripasso finale'].map((t, i) => `Lezione ${String(i + 43).padStart(2, '0')} - ${t}`) },
  { id: 'parole-in-viaggio-1', lang: 'it', kind: 'courses', title: 'Parole in viaggio 1', author: 'Casa Arancio', duration: '2:18:30', format: 'files', genre: 'Language', design: 'SE06', titles: ['Alla stazione', 'In aeroporto', 'La camera', 'Dov’è il museo?', 'Il conto, per favore', 'Al mare'].map((t, i) => `Lezione ${String(i + 1).padStart(2, '0')} - ${t}`) },
  { id: 'parole-in-viaggio-2', lang: 'it', kind: 'courses', title: 'Parole in viaggio 2', author: 'Casa Arancio', duration: '2:26:15', format: 'files', genre: 'Language', design: 'PR08', titles: ['Noleggiare un’auto', 'In montagna', 'Al mercato coperto', 'Ho perso la valigia', 'In farmacia', 'Il viaggio di ritorno'].map((t, i) => `Lezione ${String(i + 7).padStart(2, '0')} - ${t}`) },
  { id: 'storie-lente-1', lang: 'it', kind: 'courses', title: 'Storie lente 1', author: 'Casa Arancio', duration: '3:12:20', format: 'files', genre: 'Language', design: 'LP01', titles: ['Il gatto del faro', 'La bicicletta rossa', 'Nevica a luglio', 'La signora del terzo piano', 'Il pane di Marta'].map((t, i) => `Lezione ${String(i + 1).padStart(2, '0')} - ${t}`) },
  { id: 'storie-lente-2', lang: 'it', kind: 'courses', title: 'Storie lente 2', author: 'Casa Arancio', duration: '3:20:45', format: 'files', genre: 'Language', design: 'LP03', titles: ['L’ultima corriera', 'Una chiave per due', 'Il giardino di notte', 'Il pittore distratto', 'Domani si parte'].map((t, i) => `Lezione ${String(i + 6).padStart(2, '0')} - ${t}`) },
  // Ten invented shows by invented makers, their episodes as files on the phone. 'shows' is the app's own name for this kind; it prints "Podcasts".
  { id: 'kettle-and-compass', kind: 'shows', title: 'Kettle & Compass', author: 'Mara Lind', duration: '6:52:10', format: 'files', titles: ['The Night Ferry', 'A Map with No North', 'Tea at the Border', 'The Slow Train', 'Lost Luggage', 'One Street, Four Seasons', 'The Lighthouse Keeper’s Bus', 'Rain in the Forecast', 'Postcards Never Sent', 'The Long Way Home'].map((t, i) => `Episode ${String(i + 1).padStart(2, '0')} - ${t}`) },
  { id: 'the-lantern-hour', kind: 'shows', title: 'The Lantern Hour', author: 'Radio Lantern', duration: '5:36:40', format: 'files', titles: ['The Clockmaker’s Window', 'Footsteps on the Pier', 'The Borrowed Coat', 'Nobody at Number Nine', 'Snow on the Line', 'The Last Tram', 'A Voice in the Orchard', 'The Glass Garden'].map((t, i) => `Episode ${String(i + 1).padStart(2, '0')} - ${t}`) },
  { id: 'a-shed-full-of-clocks', kind: 'shows', title: 'A Shed Full of Clocks', author: 'Otto Brandell', duration: '4:48:25', format: 'files', genre: 'Podcast', design: 'UN07', titles: ['The One That Runs Backwards', 'Grandmother’s Mantelpiece', 'Oil and Patience', 'A Cuckoo Without a Voice', 'The Station Clock', 'Sundials for Cloudy Days', 'The Missing Hand', 'Winding Day', 'Twelve at Once'].map((t, i) => `Episode ${String(i + 1).padStart(2, '0')} - ${t}`) },
  { id: 'harbour-street-after-rain', kind: 'shows', title: 'Harbour Street After Rain', author: 'Studio Fernlight', duration: '3:57:30', format: 'files', genre: 'Podcast', design: 'LP05', titles: ['Puddles', 'The Baker Opens Early', 'Upstairs at the Net Loft', 'A Borrowed Umbrella', 'The Ferry Is Late', 'Lights on the Water', 'Closing Time'].map((t, i) => `Episode ${String(i + 1).padStart(2, '0')} - ${t}`) },
  { id: 'the-unsent-telegram', kind: 'shows', title: 'The Unsent Telegram', author: 'Ines Harrow', duration: '4:12:35', format: 'files', genre: 'Podcast', design: 'SE04', titles: ['Stop', 'Forty Words or Fewer', 'The Clerk Who Kept Copies', 'Wrong Address', 'Reply Paid', 'Delivered by Bicycle', 'The Last Line'].map((t, i) => `Episode ${String(i + 1).padStart(2, '0')} - ${t}`) },
  { id: 'moss-on-the-signpost', kind: 'shows', title: 'Moss on the Signpost', author: 'Theo Quillfeather', duration: '5:26:10', format: 'files', genre: 'Podcast', design: 'PR07', titles: ['Seven Miles to Nowhere', 'The Drovers’ Road', 'A Bench with a View', 'Mud', 'The Inn That Moved', 'Counting Bridges', 'The Short Cut', 'Home by Lantern'].map((t, i) => `Episode ${String(i + 1).padStart(2, '0')} - ${t}`) },
  { id: 'nine-kinds-of-fog', kind: 'shows', title: 'Nine Kinds of Fog', author: 'Radio Lantern', duration: '4:39:50', format: 'files', genre: 'Podcast', design: 'TH08', titles: ['Sea Fret', 'Valley Fog', 'The Kind That Listens', 'Steam', 'Freezing Fog', 'Smoke', 'The Yellow Kind', 'Breath on Glass', 'Clearing by Noon'].map((t, i) => `Episode ${String(i + 1).padStart(2, '0')} - ${t}`) },
  { id: 'the-second-hand-atlas', kind: 'shows', title: 'The Second-Hand Atlas', author: 'Mara Lind', duration: '6:08:15', format: 'files', genre: 'Podcast', design: 'UN23', titles: ['Someone Else’s Pencil Marks', 'The Missing Page', 'Countries That Were', 'A Coffee Ring in the Pacific', 'Folded Wrong', 'The Index', 'Not to Scale', 'Here Be Gardens'].map((t, i) => `Episode ${String(i + 1).padStart(2, '0')} - ${t}`) },
  { id: 'supper-with-a-quiet-ghost', kind: 'shows', title: 'Supper with a Quiet Ghost', author: 'Studio Fernlight', duration: '3:44:05', format: 'files', genre: 'Podcast', design: 'HO03', titles: ['An Extra Plate', 'Cold Soup', 'The Chair by the Window', 'Second Helpings', 'Washing Up', 'Good Night, Whoever You Are'].map((t, i) => `Episode ${String(i + 1).padStart(2, '0')} - ${t}`) },
  { id: 'notes-from-the-night-allotment', kind: 'shows', title: 'Notes from the Night Allotment', author: 'Wilf Amberley', duration: '4:55:20', format: 'files', genre: 'Podcast', design: 'FA03', titles: ['Seeds in the Dark', 'The Fox’s Path', 'Slugs, an Apology', 'Rain on the Shed', 'Moonlit Beans', 'The Neighbour’s Radio', 'First Frost', 'Digging Over'].map((t, i) => `Episode ${String(i + 1).padStart(2, '0')} - ${t}`) },
];
const DEFINED = EDITION === 'pl' ? polishBooks(ENGLISH) : ENGLISH;
export const BOOKS = Object.freeze(DEFINED.map(({ shelf, pl, genre, design, ...def }) => { // shelf: for SHELVES below; pl: see books.silent.js
  const book = makeBook({ ...def, tags: def.tags?.map((tag) => DEMO_TAG + tag), start: null });
  let start = null;
  if (def.start === 'finished') start = { position: book.duration, speed: 1, completed: true };
  else if (def.start) {
    const [chapter, offset, speed] = def.start;
    start = { position: book.chapters[chapter - 1].start + offset, speed, completed: false };
  }
  return Object.freeze({ ...book, start, ...(genre && { genre }), ...(design && { design }) }); // the others: js/app/library/facts.js, js/app/covers/store.js
}));

/** Two moments the example's owner has kept and named: [chapter number, seconds into it, name]. Short enough for the page's list at 390 px. */
const KEPT = [
  [3, 137, inEdition({ en: 'The black spot', pl: 'Czarna plama' })],
  [11, 74, inEdition({ en: 'Silver’s plan', pl: 'Plan Silvera' })],
].map(([chapter, offset, label], i) => Object.freeze({
  id: `example-${i + 1}`, bookId: FEATURED, position: BOOKS.find((b) => b.id === FEATURED).chapters[chapter - 1].start + offset, label, createdAt: i + 1,
}));
/** The book a first-time visitor finds on the player, and its bookmarks: the same places in both libraries. `start` can override its place. */
export const featuredFor = () => ({ id: FEATURED, start: {}, bookmarks: KEPT });

/** The recording of a chapter (from 0), relative to the audio base, or null when there is none. */
export const audioFile = (bookId, chapterIndex) => BOOKS.find((b) => b.id === bookId)?.recording?.files[chapterIndex] ?? null;

/** The twelve classics that can be heard. The other books, the course and the podcasts are not among them. */
export const CLASSICS = Object.freeze(BOOKS.filter((b) => b.recording).map((b) => b.id));

const silentOn = (shelf) => DEFINED.filter((def) => def.shelf === shelf).map((def) => def.id);
/** The books of a shelf: `first`, the ones that can be heard in English, or those of the Polish library, and then the silent ones. */
const standing = (shelf, first = []) => [...(EDITION === 'pl' ? POLISH_FIRST[shelf] ?? [] : first), ...silentOn(shelf)];
/**
 * Demo shelves, each of one folder (library/folders.js). `picks`: a book its owner has put on the shelf by hand, so A Christmas Carol stands on two
 * (as after "Book shelves" in the app). `color` indexes --app-shelf-0…5. The built-in "All books" is not listed here.
 * The books that can be heard stand first on their shelves.
 */
export const SHELVES = Object.freeze([
  { id: 'adventure', name: { en: 'Adventure', pl: 'Przygoda' }, color: 0, kind: 'books', bookIds: standing('adventure', ['treasure-island', 'around-the-world-in-eighty-days', 'the-call-of-the-wild']) },
  { id: 'scifi', name: { en: 'Science fiction', pl: 'Fantastyka' }, color: 5, kind: 'books', bookIds: standing('scifi', ['the-war-of-the-worlds', 'the-time-machine', 'frankenstein']) },
  { id: 'mystery', name: { en: 'Mystery and horror', pl: 'Kryminał i groza' }, color: 3, kind: 'books', bookIds: standing('mystery', ['hound-of-the-baskervilles', 'dr-jekyll-and-mr-hyde']) },
  { id: 'novels', name: { en: 'Novels', pl: 'Powieści' }, color: 1, kind: 'books', bookIds: standing('novels', ['pride-and-prejudice', 'a-christmas-carol']) },
  { id: 'bedtime', name: { en: 'Bedtime', pl: 'Na dobranoc' }, color: 5, kind: 'books', bookIds: standing('bedtime', ['alice-in-wonderland', 'the-wind-in-the-willows']), picks: { 'a-christmas-carol': true } },
  { id: 'psychology', name: { en: 'Psychology', pl: 'Psychologia' }, color: 4, kind: 'books', bookIds: standing('psychology') },
  { id: 'italian', name: { en: 'Italian course', pl: 'Kurs włoskiego' }, color: 2, kind: 'courses', bookIds: ['italiano-1', 'italiano-2', 'italiano-3', 'italiano-4', 'italiano-5', 'italiano-6', 'parole-in-viaggio-1', 'parole-in-viaggio-2', 'storie-lente-1', 'storie-lente-2'] },
  { id: 'podcasts', name: { en: 'Podcasts', pl: 'Podcasty' }, color: 3, kind: 'shows', bookIds: ['kettle-and-compass', 'the-lantern-hour', 'a-shed-full-of-clocks', 'harbour-street-after-rain', 'the-unsent-telegram', 'moss-on-the-signpost', 'nine-kinds-of-fog', 'the-second-hand-atlas', 'supper-with-a-quiet-ghost', 'notes-from-the-night-allotment'] },
]);
