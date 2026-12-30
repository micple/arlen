/**
 * Which folders the demo library was read from, and what Android's chooser finds in them, with the app's words for a folder
 * that comes or goes. Used by store.js; the screen is js/app/screens/settings.folders.js.
 */
import { registerAppLanguage } from '../index.js';
import { BOOKS, SHELVES } from '../books.js';
import { EDITION, inEdition } from '../edition.js';

/** Each shelf of the demo library has one folder. Those of books lie side by side in Audiobooks, as after "a shelf for each subfolder". 'audiobooks' is the first shelf of a new installation. The owner of each library has named them in their own language. */
export const SHELF_FOLDER = inEdition({
  en: {
    adventure: 'Adventure', scifi: 'Science fiction', mystery: 'Mystery and horror', novels: 'Novels', bedtime: 'Bedtime', psychology: 'Psychology',
    italian: 'Italiano', podcasts: 'Podcasts', audiobooks: 'Audiobooks',
  },
  pl: {
    adventure: 'Przygoda', scifi: 'Fantastyka', mystery: 'Kryminał i groza', novels: 'Powieści', bedtime: 'Na dobranoc', psychology: 'Psychologia',
    italian: 'Italiano', podcasts: 'Podcasty', audiobooks: 'Audiobooki',
  },
});
/** The folder with those of books in it. */
export const AUDIOBOOKS = SHELF_FOLDER.audiobooks;
/** Folders any phone has, named by Android and not by the owner: in English on every phone. */
const ANDROID = new Set(['Documents', 'Download', 'Movies', 'Music', 'Pictures', 'Screenshots']);
/** The language a folder's name is written in, for the lang attribute. */
export const folderLang = (name) => (EDITION === 'en' || ANDROID.has(name) ? 'en' : name === SHELF_FOLDER.italian ? 'it' : EDITION);
const inAudiobooks = SHELVES.filter((shelf) => shelf.kind === 'books');
/** The visitor's own storage: the folders at its top, with all their books. */
export const LIBRARY_FOLDERS = {
  [AUDIOBOOKS]: inAudiobooks.flatMap((shelf) => shelf.bookIds),
  ...Object.fromEntries(SHELVES.filter((shelf) => !inAudiobooks.includes(shelf)).map((shelf) => [SHELF_FOLDER[shelf.id], shelf.bookIds])),
};
/** Folders of any phone, without audiobooks: Android's chooser (screens/picker.js) lets the visitor choose them too. */
export const OTHER_FOLDERS = ['Documents', 'Movies', 'Music', 'Pictures', 'Screenshots'];
/** The folders inside a folder that hold books, for "Import collections"; the chooser shows the same ones. */
export const SUBFOLDERS = { [AUDIOBOOKS]: Object.fromEntries(inAudiobooks.map((shelf) => [SHELF_FOLDER[shelf.id], shelf.bookIds])) };

/**
 * Everything on the phone's storage, below the folders given ({ folder: [book ids] }): name → { parent, folders, files, bookIds }.
 * A book of many files is a folder of its own, a book in one file lies where it is, so Android's chooser can go all the way down.
 * The file endings are the ones chapter 2 lists.
 */
export function treeOf(storage) {
  const tree = new Map();
  const add = (name, parent, bookIds, inside = {}) => {
    const here = { parent, folders: [], files: [], bookIds };
    tree.set(name, here);
    const apart = new Set();
    for (const [sub, ids] of Object.entries(inside)) {
      const own = ids.filter((id) => bookIds.includes(id));
      if (!own.length) continue;
      here.folders.push(sub);
      add(sub, name, own);
      for (const id of own) apart.add(id);
    }
    for (const book of BOOKS) {
      if (!bookIds.includes(book.id) || apart.has(book.id)) continue;
      if (book.format !== 'files') here.files.push([`${book.title}.${book.format === 'single' || book.id === 'around-the-world-in-eighty-days' ? 'm4a' : 'm4b'}`, book.lang]);
      else if (!tree.has(book.title)) {
        here.folders.push(book.title);
        tree.set(book.title, { parent: name, folders: [], files: book.fileNames.map((file) => [`${file}.mp3`, book.lang]), bookIds: [book.id] });
      }
    }
    here.folders.sort();
    here.files.sort(([a], [b]) => (a < b ? -1 : 1));
  };
  for (const [name, bookIds] of Object.entries(storage)) add(name, null, bookIds, SUBFOLDERS[name]);
  return tree;
}

registerAppLanguage('en', {
  history_disconnect_pending: 'Wait for the folder to disconnect or undo the change.',
  scan_add_folder_first: "Add a folder first.",
  message_source_added_shelf: 'Added ‘%1$s’ to the shelf.',
  import_overlap: 'This folder overlaps with another folder in your library.',
  history_disconnected: 'Disconnected “%1$s”.',
  scan_changes: 'Books: %1$d added, %2$d updated, %3$d removed.',
  source_removing: 'Removing %1$s…',
  source_undo_detail: 'Books stay intact during the Undo window.',
});
registerAppLanguage('pl', {
  history_disconnect_pending: 'Poczekaj na odłączenie folderu lub cofnij tę zmianę.',
  scan_add_folder_first: "Najpierw dodaj folder.",
  message_source_added_shelf: 'Dodano „%1$s” do półki.',
  import_overlap: 'Ten folder pokrywa się z innym folderem w bibliotece.',
  history_disconnected: 'Odłączono folder „%1$s”.',
  scan_changes: 'Książki: dodano %1$d, zaktualizowano %2$d, usunięto %3$d.',
  source_removing: 'Usuwanie: %1$s…',
  source_undo_detail: 'Książki pozostaną nienaruszone w czasie dostępnym na cofnięcie.',
});
