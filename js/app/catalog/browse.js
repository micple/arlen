/** What the catalogue lists for a search, languages and genres: WorkIndex.kt, on the works of data/catalog/. */
import { appTIn, langTag } from '../index.js';
import { find, index } from './data.js';

const FEW = 4;

export const plain = (text) => text.toLowerCase().normalize('NFKD').replace(/\p{M}+/gu, '').replaceAll('ł', 'l').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
/** A leading article says nothing when more words follow. */
const phraseOf = (text) => plain(text).replace(/^(?:an?|the) (?=.)/, '');

const texts = new WeakMap(); // work → { names, author, text }
function wordsOf(work) {
  if (!texts.has(work)) {
    const titles = [work.fixedTitle, work.title, ...(work.also ?? [])].filter(Boolean);
    const about = work.recordings.flatMap((x) => [x.reader === '*' ? '' : x.reader, x.genre, index().libraries[x.id.slice(0, 2)].name]);
    texts.set(work, { names: titles.map(phraseOf), author: plain(work.author ?? ''), text: plain([...titles, work.author, ...about].filter(Boolean).join(' ')) });
  }
  return texts.get(work);
}
const titleRank = (name, phrase) => (name === phrase ? 0 : name.startsWith(phrase) ? 1 : name.includes(` ${phrase}`) ? 2 : name.includes(phrase) ? 3 : 9);
function rank(work, phrase) {
  const { names, author } = wordsOf(work);
  const best = Math.min(...names.map((name) => titleRank(name, phrase)));
  return best < 9 ? best : author.includes(phrase) ? 4 : 5;
}
/** A stable sort by several numbers or yes and no, the first one first. */
function sortedBy(list, ...keys) {
  return list.map((x) => ({ x, by: keys.map((key) => Number(key(x))) }))
    .sort((a, b) => a.by.map((n, i) => n - b.by[i]).find(Boolean) ?? 0).map(({ x }) => x);
}

/** → { sections: [{ kind: 'top' | 'all' | 'results' | 'english', works, language }], genres: [{ id, name, count }], hidden, count } */
export function view(works, { query = '', languages = [], genres = [], preferred = 'en', others = false }) {
  const all = index();
  const phrase = phraseOf(query);
  const words = phrase ? phrase.split(' ') : [];
  const everything = !languages.length || (others && words.length > 0);
  const own = (work) => everything || languages.includes(work.lang);
  const fits = (work) => !genres.length || work.genres.some((x) => genres.includes(x));
  const about = languages.map((code) => all.languages.find((x) => x.code === code));
  const scarce = !everything && !languages.includes('en') && (languages.length === 1 ? about[0]?.few ?? !about[0] : about.reduce((sum, x) => sum + (x?.works ?? 0), 0) < FEW);

  const main = [];
  const english = [];
  const counts = {};
  let hidden = 0;
  for (const work of works) {
    if (words.length && !words.every((x) => wordsOf(work).text.includes(x))) continue;
    const section = own(work) ? main : scarce && work.lang === 'en' ? english : null;
    if (section) for (const id of work.genres) counts[id] = (counts[id] ?? 0) + 1;
    if (!fits(work)) continue;
    if (section) section.push(work); else hidden += 1;
  }

  const sections = [];
  const add = (kind, list, language = null) => { if (list.length) sections.push({ kind, works: list, language }); };
  const hundred = (code) => (all.hundreds[code] ?? []).map((id) => find(id)?.work).filter(Boolean);
  if (words.length) {
    const listed = new Set(Object.values(all.hundreds).flat());
    const ranked = (list, first) => sortedBy(list, (x) => x.lang !== first, (x) => rank(x, phrase), (x) => !listed.has(x.id));
    add('results', ranked(main, preferred));
    add('english', ranked(english, 'en'), 'en');
  } else {
    const shown = new Set();
    for (const code of Object.keys(all.hundreds).filter((x) => everything || languages.includes(x)).sort((a, b) => (a !== preferred) - (b !== preferred) || (a < b ? -1 : 1))) {
      add('top', hundred(code).filter((x) => fits(x) && !shown.has(x) && shown.add(x)), code);
    }
    add('all', sortedBy(main.filter((x) => !shown.has(x)), (x) => x.lang !== preferred));
    if (scarce) add('english', [...new Set([...hundred('en').filter(fits), ...english])], 'en');
  }
  return {
    sections, hidden: words.length ? hidden : 0, count: sections.reduce((sum, x) => sum + x.works.length, 0),
    genres: all.genres.filter((x) => counts[x.id] || genres.includes(x.id)).map((x) => ({ ...x, count: counts[x.id] ?? 0 })),
  };
}

/** The interface's language as a language of recordings. */
export const ownLanguage = (lang) => langTag(lang).split('-')[0];
let names = null;
/** "English": from the data in the site's two languages, otherwise as the browser knows it. */
export function languageName(lang, code) {
  const known = index()?.languages.find((x) => x.code === code);
  if (known?.[lang]) return known[lang];
  try {
    if (names?.lang !== lang) names = { lang, of: new Intl.DisplayNames([langTag(lang)], { type: 'language' }) };
    const name = names.of.of(code);
    return name.charAt(0).toLocaleUpperCase(langTag(lang)) + name.slice(1);
  } catch { return known?.en ?? code; }
}
/** Every language with recordings, that of the app first, then by name. */
export function languageChoices(lang) {
  const own = ownLanguage(lang);
  return [...new Set([own, ...index().languages.map((x) => x.code)])].map((code) => ({ code, name: languageName(lang, code) }))
    .sort((a, b) => (a.code !== own) - (b.code !== own) || a.name.localeCompare(b.name, langTag(lang)));
}
export const genreName = (lang, id) => appTIn(lang, index().genres.find((x) => x.id === id).name);
