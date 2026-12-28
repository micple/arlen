/**
 * The author and the title on a design (CoverBitmaps.kt), as an SVG over the picture. Units: a page of 300 x 422.
 * Fraunces is the heaviest instance on Android whatever weight the code names, so it is here: .cv-words in app.css.
 */
const FACES = {
  literacki: { serif: true, spacing: -0.8, max: 42 },
  klasyczny: { serif: true, spacing: -0.35, max: 40 },
  prosty: { serif: false, spacing: -1.1, max: 41 },
  mocny: { serif: false, spacing: -0.9, max: 40, caps: true },
};
const BY = { by: true, serif: false, spacing: 1.65 };
const WIDE = 252;
const LEAST = 21;
const RTL = /^[^\p{L}]*[\u0590-\u08ff\ufb1d-\ufefc]/u;

const tidy = (text) => String(text ?? '').trim().slice(0, 512).replace(/\s+/g, ' ');
const kind = (face) => (face.by ? 'by' : face.serif ? 'serif' : 'sans');
const escape = (text) => text.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]);

/* Widths come from the page itself, at 100 px, once for each word: a canvas cannot set Fraunces' own axes. */
const known = new Map(); // "serif|word" → width at 1 px
/** `sets`: [face, words] each. Everything is written first and read afterwards, so the page is laid out once. */
function measure(...sets) {
  const rulers = [];
  for (const [face, words] of sets) {
    const missing = words.filter((word) => !known.has(`${kind(face)}|${word}`));
    if (!missing.length) continue;
    const ruler = document.createElement('div');
    ruler.className = 'cv-ruler';
    ruler.setAttribute('aria-hidden', 'true');
    ruler.inert = true;
    ruler.dataset.face = kind(face);
    ruler.append(...missing.map((word) => Object.assign(document.createElement('span'), { textContent: word })));
    rulers.push({ ruler, missing });
  }
  if (!rulers.length) return;
  document.body.append(...rulers.map((r) => r.ruler));
  for (const { ruler, missing } of rulers) missing.forEach((word, i) => known.set(`${ruler.dataset.face}|${word}`, ruler.children[i].getBoundingClientRect().width / 100));
  for (const { ruler } of rulers) ruler.remove();
}
const SPACE = 'n n'; // a lone space has no width of its own in a span
/**
 * Measures the words of many covers in one go: [{ style, title, author }]. Word by word, every cover of a shelf would make the
 * browser lay the page out twice, which on the first page took a fifth of a second on a slow phone.
 */
export function prime(list) {
  const faces = new Map();
  const note = (face, text) => { const k = kind(face); const seen = faces.get(k) ?? faces.set(k, { face, words: new Set([SPACE, 'nn']) }).get(k); for (const word of text.split(' ')) if (word) seen.words.add(word); };
  for (const { style, title, author } of list) {
    const face = FACES[style];
    if (face) note(face, face.caps ? tidy(title).toUpperCase() : tidy(title));
    note(BY, tidy(author).toUpperCase());
  }
  measure(...[...faces.values()].map(({ face, words }) => [face, [...words]]));
}
function widthOf(face, line, size) {
  const words = line.split(' ');
  measure([face, [...words, SPACE, 'nn']]);
  const k = kind(face);
  const gap = known.get(`${k}|${SPACE}`) - known.get(`${k}|nn`);
  return (words.reduce((sum, word) => sum + known.get(`${k}|${word}`), 0) + gap * (words.length - 1)) * size + [...line].length * face.spacing;
}
function shorten(face, line, size, room) {
  if (widthOf(face, line, size) <= room) return line;
  const chars = [...line];
  do chars.pop(); while (chars.length && widthOf(face, `${chars.join('').trimEnd()}…`, size) > room);
  return `${chars.join('').trimEnd()}…`;
}

/** Greedy, at most three lines; a one-letter word stays with the next one. */
function wrap(face, title, height) {
  const words = title.match(/(?:(?<![\p{L}\p{N}])[aiouwz] )*\S+/giu) ?? [title];
  for (let size = face.max; ; size--) {
    const lines = [];
    let line = '';
    for (const word of words) {
      const next = line ? `${line} ${word}` : word;
      if (line && lines.length < 2 && widthOf(face, next, size) > WIDE) { lines.push(line); line = word; } else line = next;
    }
    lines.push(line);
    if (size <= LEAST) return { size, lines: lines.map((text) => shorten(face, text, size, WIDE - 1)) };
    if (lines.length * size * 1.04 <= height && lines.every((text) => widthOf(face, text, size) <= WIDE)) return { size, lines };
  }
}

const done = new Map(); // the same words are drawn in several places
/** Markup of the words. Without `author`, as in small slots, the title has more room. */
export function lettering({ style, left, ink }, title, author) {
  const key = [style, left, ink, title, author].join('|');
  if (done.has(key)) return done.get(key);
  const row = (text, y, size, face) => {
    const rtl = RTL.test(text);
    const at = left ? `x="${rtl ? 276 : 24}" text-anchor="start"` : 'x="150" text-anchor="middle"';
    return `<text class="is-${kind(face)}" ${at}${rtl ? ' direction="rtl"' : ''} y="${y.toFixed(2)}" font-size="${size}" letter-spacing="${face.spacing}">${escape(text)}</text>`;
  };
  const by = tidy(author).toUpperCase();
  const label = tidy(title);
  let html = by ? row(shorten(BY, by, 12, 251), 31, 12, BY) : '';
  if (label) {
    const face = FACES[style];
    const { size, lines } = wrap(face, face.caps ? label.toUpperCase() : label, by ? 80 : 102);
    const first = (by ? 81 : 70) - (lines.length - 1) * size * 0.52 + size * 0.31;
    html += lines.map((text, i) => row(text, first + i * size * 1.04, size, face)).join('');
  }
  if (done.size > 1500) done.clear();
  done.set(key, html);
  return html;
}

/** Are the fonts for these words here? If not, a promise that they are. */
export function fontsFor(text) {
  const fonts = ['900 20px "Fraunces"', '700 20px "Inter"', '600 20px "Inter"'];
  if (fonts.every((font) => document.fonts.check(font, text))) return null;
  return Promise.all(fonts.map((font) => document.fonts.load(font, text))).catch(() => {});
}
