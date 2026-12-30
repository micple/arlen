/**
 * What the files of the example say besides the title and the author, and how the app compares it (LibraryFiles.kt, FileGenres.kt):
 * the genre written in the file, the reader, and the folder a book lies in. Used by store.js and by the search.
 */

/** The genre in the files' own tags, as their maker wrote it: a word of the file, so it is not translated. The carol has none. The books without a recording bring theirs along (books.js). */
const GENRES = {
  'treasure-island': 'Adventure', 'pride-and-prejudice': 'Romance', 'the-war-of-the-worlds': 'Science Fiction', 'hound-of-the-baskervilles': 'Crime',
  frankenstein: 'Horror', 'the-time-machine': 'Sci-Fi', 'dr-jekyll-and-mr-hyde': 'Horror', 'alice-in-wonderland': 'Fantasy', 'the-wind-in-the-willows': 'Fantasy',
  'around-the-world-in-eighty-days': 'Adventure', 'the-call-of-the-wild': 'Adventure', 'italiano-1': 'Language', 'italiano-2': 'Language', 'kettle-and-compass': 'Podcast', 'the-lantern-hour': 'Podcast',
};
export const genreOf = (book) => book.genre ?? GENRES[book.id] ?? null;
/** Who reads it, or null. */
export const narratorOf = (book) => book.narrator ?? book.recording?.reader ?? null;

/** Without case, accents and double spaces (searchSpelling). */
export const spelling = (text) => String(text ?? '').toLowerCase().replaceAll('ł', 'l').normalize('NFD').replace(/\p{M}/gu, '').replace(/[\s_-]+/g, ' ').trim();
const SAME = { 'sci fi': 'sf', scifi: 'sf', sf: 'sf', 'science fiction': 'sf', 'fantastyka naukowa': 'sf', crime: 'crime', kryminal: 'crime', kryminaly: 'crime', fantastyka: 'fantasy' };
const SAYS_NOTHING = new Set(['', 'audiobook', 'audiobooks', 'audio book', 'ksiazka mowiona', 'spoken word', 'speech', 'unknown', 'other']);
/** 'Sci-Fi' and 'Science Fiction' are one genre; null: the file says nothing. */
export function genreKey(label) {
  const key = spelling(label);
  return SAYS_NOTHING.has(key) ? null : SAME[key] ?? key;
}
/** The words a genre is found by. */
export const genreTerms = (label) => `${label} ${{ sf: 'SF sci-fi scifi science fiction fantastyka naukowa', fantasy: 'fantasy fantastyka', crime: 'crime kryminał kryminały' }[genreKey(label)] ?? ''}`.trim();

/* ---------- folders: 'source␟path', the source being a folder of the library and the path beginning with its name ---------- */

const MARK = '\u001f';
export const folderKey = (source, path) => source + MARK + path;
export const folderLabel = (key) => key.slice(key.indexOf(MARK) + 1).replace(/\/$/, '').replaceAll('/', ' › ');
/** 'Audiobooks/' at the end of a key: only what lies loose in that folder. */
export const isLoose = (key) => key.endsWith('/');
/** Every folder that a book at `place` = { source, path } is in. */
export function keysAt({ source, path }) {
  const steps = path.split('/');
  return [...steps.map((_, i) => folderKey(source, steps.slice(0, i + 1).join('/'))), ...(steps.length === 1 ? [folderKey(source, `${path}/`)] : [])];
}
/** The rows of the "Folder" list (folderOptions): places = one for each book, or null. */
export function folderOptions(places, chosen = null) {
  const counts = new Map();
  for (const place of places) if (place) for (const key of keysAt(place)) counts.set(key, (counts.get(key) ?? 0) + 1);
  if (chosen && !counts.has(chosen)) counts.set(chosen, 0);
  const shown = [...counts.keys()].filter((key) => !isLoose(key) || key === chosen || counts.get(key.slice(0, -1)) !== counts.get(key));
  return shown.map((id) => ({ id, count: counts.get(id), label: folderLabel(id), loose: isLoose(id) }))
    .sort((a, b) => { const [x, y] = [a.label.toLowerCase(), b.label.toLowerCase()]; return x < y ? -1 : x > y ? 1 : a.id < b.id ? -1 : 1; });
}
