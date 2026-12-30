/** The catalogue's files (docs/spec2/api-data.md). Asked for when the catalogue opens, each once. */
import { POLISH_HOSTED } from '../books.pl.js';
import { EDITION } from '../edition.js';

const files = new Map();
const here = new Map(); // what has arrived, for drawing without waiting

export function load(name) {
  if (!files.has(name)) {
    files.set(name, fetch(new URL(`../../../data/catalog/${name}.json`, import.meta.url))
      .then((r) => { if (!r.ok) throw new Error(`${name}: ${r.status}`); return r.json(); })
      .then((json) => { here.set(name, json); return json; })
      .catch((error) => { files.delete(name); throw error; })); // the next call tries again
  }
  return files.get(name);
}
export const coverUrl = (file) => new URL(`../../../assets/catalog-covers/${file}`, import.meta.url).href;
export const index = () => here.get('index') ?? null;
export const FILES = ['en', 'pl', 'other'];
export const loadAll = (names) => Promise.all(['index', ...names].map(load));
export const arrived = (names) => ['index', ...names].every((name) => here.has(name));

/** The works of the files that have arrived, in the app's order. */
let joined = { count: 0, works: [] };
let owners = new Map(); // id of a recording → { work, recording }
export function works() {
  const lists = FILES.map((name) => here.get(name)).filter(Boolean);
  if (lists.length !== joined.count) {
    joined = { count: lists.length, works: lists.flat().sort((a, b) => a.n - b.n) };
    owners = new Map(joined.works.flatMap((work) => work.recordings.map((recording) => [recording.id, { work, recording }])));
  }
  return joined.works;
}
/** { work, recording } by the id of a recording, or null while its file is not here. */
export const find = (id) => { works(); return owners.get(id) ?? null; };
/** The site's book that is this recording, or null: only those can be sampled and downloaded here. Each library has its own. */
export const hostedAs = (id) => (EDITION === 'pl' ? POLISH_HOSTED : index()?.hosted ?? {})[id] ?? null;
/** Files with every work of these languages; none chosen: all of them. A language with few titles also shows the English ones. */
export function filesFor(languages) {
  if (!languages.length) return FILES;
  const known = languages.map((code) => index().languages.find((x) => x.code === code));
  return [...new Set([...known.filter(Boolean).map((x) => x.file), ...(known.some((x) => !x || x.few || x.works < 4) ? ['en'] : [])])];
}
/** Loads until the recording is found. */
export async function seek(id) {
  await load('index');
  for (const name of [id.startsWith('wl:') ? 'pl' : 'en', ...FILES]) { await load(name); if (find(id)) return find(id); }
  return null;
}
export const titleOf = (work) => work.fixedTitle ?? work.title;
