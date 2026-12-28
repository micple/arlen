/**
 * The import window's choices (CollectionImportSheet.kt, suggestShelves in CollectionImport.kt), without anything that is drawn.
 * lib.startImport(folder, others) gives one; keep it in the window's options, so a change of language draws the same choices again.
 */
import { cleanName, nameKey, ORGANIZER_NAME_MAX } from './names.js';

export function createImport({ folder, plan, organize, shelves, nameOf, foldersOn, isEmpty, confirm, waiting, open }) {
  const { whole, folders, split, canCombine } = plan;
  const together = canCombine ? { ...whole, blocked: false } : whole;
  const available = folders.filter((x) => !x.blocked);
  const destinations = shelves();
  const known = available.filter((x) => x.known);
  // The parts are in the library already and share a shelf: the rest belongs there too.
  const common = canCombine ? destinations.find((shelf) => known.length && known.every((x) => foldersOn(shelf).includes(x.name))
    && (known.length > 1 || known.length === available.length || nameKey(nameOf(shelf)) === nameKey(whole.name))) ?? null : null;
  let separate = available.length > 0 && ((!whole.known && available.length > 1 && !common) || together.blocked || (split && organize));
  let picked = new Set(available.map((x) => x.name));
  const names = new Map(); // folder → the name the listener typed
  const into = new Map(); // folder → the shelf the listener pointed at

  const rows = () => (separate ? folders : [together]);
  const picks = () => rows().filter((x) => !x.blocked && (!separate || picked.has(x.name)));
  /** A new shelf is called like its folder. A taken name gets " (2)"; a shelf left empty under that name is used again, once. */
  function suggestions() {
    const byName = new Map(shelves().map((x) => [nameKey(nameOf(x)), x]));
    const taken = new Set(byName.keys());
    const reused = new Set();
    return new Map(rows().map((row) => {
      const base = cleanName(row.name);
      const same = byName.get(nameKey(base));
      if (same && !row.blocked && !row.known && isEmpty(same) && !reused.has(same.id)) { reused.add(same.id); return [row.name, { name: nameOf(same), shelfId: same.id }]; }
      let name = base;
      for (let n = 2; taken.has(nameKey(name)); n++) { const end = ` (${n})`; name = base.slice(0, ORGANIZER_NAME_MAX - end.length).trimEnd() + end; }
      taken.add(nameKey(name));
      return [row.name, { name, shelfId: null }];
    }));
  }
  function targetOf(row, suggested = suggestions()) {
    const own = names.get(row.name);
    const shelf = shelves().find((x) => x.id === into.get(row.name)) ?? (own ? null
      : (row.known && shelves().find((x) => foldersOn(x).includes(row.name))) || (row.name === whole.name && common) || null);
    return shelf ? { name: nameOf(shelf), shelfId: shelf.id } : own ? { name: own, shelfId: null } : suggested.get(row.name);
  }

  const api = {
    folder, plan,
    /** The folder holds no audiobook at all: "We found no audiobooks here". */
    get empty() { return !whole.known && !whole.bookIds.length; },
    /** A folder is on its way out: { name, until } or null. Nothing can be imported until it is gone or back. */
    get waiting() { return waiting(); },
    /** Two cards, or no choice: a folder without subfolders. */
    hasChoice: folders.length > 1 || (whole.known && folders.length > 0),
    /** The folder is in the library whole and is being divided. */
    splitting: split,
    canSeparate: available.length > 0,
    canCombine: !together.blocked,
    get separate() { return separate; },
    setSeparate(on) { if (on ? api.canSeparate : api.canCombine) separate = Boolean(on); },
    /** What is listed: { name, subfolders, known, blocked, picked, editable, target: { name, shelfId }, renamed }. renamed: the line with the shelf's name is shown. */
    rows() {
      const suggested = suggestions();
      return rows().map((row) => {
        const target = targetOf(row, suggested);
        const on = !row.blocked && (!separate || picked.has(row.name));
        return { name: row.name, subfolders: row.subfolders, known: row.known, blocked: row.blocked, picked: on, editable: on, target, renamed: target.shelfId !== null || target.name !== row.name };
      });
    },
    get count() { return picks().length; },
    get all() { return picks().length === available.length; },
    toggle(name) { if (available.some((x) => x.name === name)) { picked = new Set(picked); if (!picked.delete(name)) picked.add(name); } },
    toggleAll() { picked = new Set(api.all ? [] : available.map((x) => x.name)); },
    /** The shelves a folder can be put on; the one called like `name` first. */
    destinations(name = '') { return [...shelves()].sort((a, b) => Number(nameKey(nameOf(b)) === nameKey(name)) - Number(nameKey(nameOf(a)) === nameKey(name))); },
    nameTaken(name, value) {
      const key = nameKey(value);
      const suggested = suggestions();
      return shelves().some((x) => nameKey(nameOf(x)) === key) || picks().some((x) => x.name !== name && nameKey(targetOf(x, suggested).name) === key);
    },
    /** Null, or why not as [string key, ...arguments]. */
    rename(name, raw) {
      const value = cleanName(raw);
      if (!value) return ['message_shelf_name_empty'];
      if (api.nameTaken(name, value)) return ['message_shelf_exists', value];
      names.set(name, value);
      into.delete(name);
      return null;
    },
    pointAt(name, shelfId) { if (shelves().some((x) => x.id === shelfId)) into.set(name, shelfId); },
    get title() { return !api.hasChoice ? 'shelves_choose' : split ? 'import_split' : 'import_layout'; },
    /** The sentence under the cards, or null while some folders are left out. */
    get hint() {
      if (separate && !split && !api.all) return null;
      if (!available.length && together.blocked) return 'import_overlap';
      return !api.hasChoice ? 'start_flat' : separate ? (split ? 'ux_split_keeps' : 'import_separate') : 'ux_import_hint';
    },
    /** "The book count will appear after import." stands under it. */
    get countLater() { return rows().some((x) => !x.blocked && !x.known); },
    /** The folder is in the library already: the shelf "Open shelf" leads to, else null. */
    get knownShelf() { return separate || !(whole.known || common) ? null : common ?? shelves().find((x) => foldersOn(x).includes(whole.name)) ?? null; },
    openKnown() { const shelf = api.knownShelf; if (shelf) open(shelf.id); },
    /** The button's words, as arguments of t(). It is off when count is 0. */
    get button() {
      const chosen = picks();
      const suggested = suggestions();
      return !chosen.length || chosen.some((x) => targetOf(x, suggested).shelfId) ? ['start_add'] : chosen.length === 1 ? ['shelves_create'] : ['start_create', chosen.length];
    },
    /** All or nothing. Null when it is done, or why not as [string key, ...arguments]. */
    confirm() {
      const suggested = suggestions();
      return confirm(plan, picks().map((row) => ({ folder: row.name, ...targetOf(row, suggested) })));
    },
  };
  return api;
}
