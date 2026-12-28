/**
 * A book from the catalogue as the library keeps it. What is stored is short (`def`); the book the player gets is made from it.
 * Its id is 'dl-' and the catalogue's: 'lv:4751' → 'dl-lv-4751', so the listener's own copy of the same recording is another book.
 *
 * def: { catalogId, title, author, reader, lang, genre, picture, design, section, and either
 *        of: 'the-call-of-the-wild'      the recording of one of the site's books: its chapters, lengths and files, or
 *        chapters: [{ title, seconds }], files: ['x/001.mp3', …] }     files are relative to the audio base, one for a chapter, or absent
 */
import { BOOKS } from '../books.js';

const SITE = new URL('../../../', import.meta.url);
export const isDownloadId = (id) => typeof id === 'string' && /^dl-[\w-]+$/.test(id);
export const downloadId = (catalogId) => `dl-${String(catalogId).replace(/\W+/g, '-')}`;

const text = (value, most = 300) => (typeof value === 'string' && value.trim() ? value.trim().slice(0, most) : null);
/** From anywhere, also from the visitor's storage: the same in a safe shape, or null when no book can be made of it. */
export function cleanDownload(raw) {
  const catalogId = text(raw?.catalogId, 80);
  const own = BOOKS.find((b) => b.id === raw?.of);
  const chapters = own ? null : (Array.isArray(raw?.chapters) ? raw.chapters : []).filter((c) => text(c?.title) && Number.isFinite(c.seconds) && c.seconds > 0)
    .slice(0, 500).map((c) => ({ title: text(c.title), seconds: c.seconds }));
  const title = text(raw?.title) ?? own?.title;
  if (!catalogId || !/\w/.test(catalogId) || !title || !(own || chapters.length)) return null;
  const files = !own && Array.isArray(raw.files) && raw.files.length === chapters.length && raw.files.every((x) => text(x)) ? [...raw.files] : null;
  return Object.freeze({
    catalogId, title, author: text(raw.author), reader: text(raw.reader), lang: text(raw.lang, 12) ?? own?.lang ?? 'en', genre: text(raw.genre, 80),
    picture: text(raw.picture), design: text(raw.design, 8), section: text(raw.section, 8), ...(own ? { of: own.id } : { chapters, files }),
    at: Number.isFinite(raw.at) ? raw.at : 0,
  });
}

/** The book for engine.addBook(), in the shape of makeBook()'s. */
export function downloadedBook(def) {
  const own = BOOKS.find((b) => b.id === def.of);
  let end = 0;
  const chapters = own?.chapters ?? Object.freeze(def.chapters.map(({ title, seconds }) => Object.freeze({ title, start: end, end: end += seconds })));
  const files = own ? own.recording?.files : def.files;
  const narrator = def.reader ?? own?.recording?.reader ?? null;
  return Object.freeze({
    id: downloadId(def.catalogId), catalogId: def.catalogId, downloaded: true, title: def.title, author: def.author, narrator, lang: def.lang, genre: def.genre,
    picture: def.picture && new URL(def.picture, SITE).href, design: def.design, section: def.section,
    format: 'files', kind: 'books', duration: chapters.at(-1).end, chapters, favorite: false, tags: Object.freeze([]),
    fileCount: chapters.length, fileNames: Object.freeze(chapters.map((c) => c.title)),
    recording: files ? Object.freeze({ reader: narrator, files: Object.freeze([...files]) }) : null, start: null,
  });
}
