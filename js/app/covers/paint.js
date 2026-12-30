/**
 * Draws a book's cover the way BookJacket (BookCoverArt.kt) does: whole, in its own proportions, in the middle of the slot.
 * Which cover: covers.of(book) in store.js. How it looks: "covers" in css/app/app.css. API: docs/spec2/api-skin.md.
 */
import { design, designUrl } from './designs.js';
import { fontsFor, lettering, prime } from './lettering.js';
import { jacketTitle, sceneOf, sceneUrl } from './scenes.js';
import { covers } from './store.js';
import { icon } from '../icons.js';

/** A design carries no lettering of its own, so a slight stretch does not show. */
const FILES = [['s', 150 * 1.15], ['m', 300 * 1.15], ['l', Infinity]];
const PAGE = 300 / 422;

const pictures = new Map(); // address → { ratio } | 'missing' | a promise of one of them
const slots = new WeakMap(); // element → { book, opts, look, key, jacket, ref }
const painted = new Set(); // WeakRefs of every element painted
const backdrops = new Set(); // the same for backdrops

function fetchPicture(url) {
  if (!pictures.has(url)) {
    const image = new Image();
    image.src = url;
    pictures.set(url, image.decode().then(() => ({ ratio: image.naturalWidth / image.naturalHeight || PAGE }), () => 'missing')
      .then((outcome) => { pictures.set(url, outcome); return outcome; }));
  }
  return pictures.get(url);
}
const here = (url) => { const known = pictures.get(url); return known && known !== 'missing' && !(known instanceof Promise) ? known : null; };

/** Pictures are asked for, and titles lettered, only when their element comes near the window, also inside a phone's own scrolling list: a library of a hundred books draws the dozen in sight. */
const near = new IntersectionObserver((entries) => {
  const due = [];
  for (const { target, isIntersecting, boundingClientRect: box } of entries) {
    if (!isIntersecting) continue;
    near.unobserve(target);
    const mine = slots.get(target);
    if (mine?.unlettered) due.push([target, mine]);
    putPicture(target, Math.min(box.width, box.height * PAGE));
  }
  if (due.length) letter(due);
}, { rootMargin: '300px', scrollMargin: '300px' });

const addressOf = (mine, size) => mine.look.picture ?? designUrl(mine.look.design, size);

async function putPicture(el, width) {
  const mine = slots.get(el);
  if (!mine?.look) return;
  const url = addressOf(mine, mine.opts.size ?? FILES.find(([, most]) => width * devicePixelRatio <= most)[0]);
  const known = fetchPicture(url);
  const outcome = known instanceof Promise ? await known : known;
  if (slots.get(el) !== mine) return; // another book has come meanwhile
  if (outcome !== 'missing') show(el, mine, url, outcome);
  else if (mine.look.picture) { // the book's own picture is gone: one of the designs, as in the app
    const { picture, ...bare } = mine.book;
    paint(el, bare, { ...mine.opts, look: covers.automatic(bare) }, mine);
  }
}

function show(el, { jacket, look }, url, { ratio }) {
  jacket.firstElementChild.style.backgroundImage = `url("${url}")`;
  if (look.picture) { jacket.style.setProperty('--cv-ratio', ratio.toFixed(4)); jacket.hidden = false; }
  // For js/chapters/cover.js, whose flying covers copy this; app.css never draws it here. In a phone it is only the colour: from an address
  // there that script would make the address of another book's picture, by the old rule <book id>-<size>.webp.
  const tint = design(look.design)?.tint ?? 'var(--app-soft)';
  el.style.background = el.closest('.ap-root') ? `linear-gradient(${tint} 0 0)` : `center / contain no-repeat url("${url}")`;
  el.dataset.art = '';
}

/** The words of covers that came into sight together, [element, its slot] each: measured in one go, once their fonts are here. */
function letter(due) {
  for (const [, mine] of due) mine.unlettered = false;
  const write = () => {
    const still = due.filter(([el, mine]) => slots.get(el) === mine).map(([, mine]) => [mine.jacket, design(mine.look.design), mine.book]);
    prime(still.map(([, { style }, { title, author }]) => ({ style, title, author })));
    for (const one of still) words(...one);
  };
  const wait = fontsFor(due.map(([, { book }]) => `${book.title} ${book.author ?? ''}`).join(' '));
  if (wait) wait.then(write); else write();
}
function words(jacket, look, book) {
  const { title = '', author = '' } = book;
  const svg = (small) => `<svg class="cv-words${small ? ' is-small' : ''}" viewBox="0 0 300 422" fill="${look.ink}" focusable="false">${lettering(look, title, small ? '' : author)}</svg>`;
  jacket.insertAdjacentHTML('beforeend', author ? svg(false) + svg(true) : svg(false));
  jacket.toggleAttribute('data-two', Boolean(author)); // small slots leave the author out
}

function drawJacket(jacket, { title = '', author = '' }) {
  const scene = sceneOf(title, author);
  jacket.classList.add('is-drawn');
  jacket.style.cssText = `--cv-paper:${scene.paper};--cv-ink:${scene.ink};--cv-base:${scene.base};--cv-title:${jacketTitle(title)};--cv-lines:${title.length > 22 ? 3 : 2}`;
  jacket.innerHTML = `<i class="cv-names"><b></b><b class="ap-serif"></b></i><i class="cv-scene${scene.mirrored ? ' is-mirrored' : ''}" style="background-image:url(&quot;${sceneUrl(scene.name)}&quot;)"></i><i class="cv-strip"></i><i class="cv-mark">${icon('rhythm', 24)}</i>`;
  const [by, name] = jacket.querySelectorAll('b');
  by.textContent = (author ?? '').toUpperCase();
  by.hidden = !author;
  name.textContent = title;
}

function paint(el, book, opts, old) {
  near.unobserve(el);
  const drawn = opts.drawn || book.drawn;
  const look = drawn ? null : opts.look ?? covers.of(book);
  const box = document.createElement('i');
  box.className = 'cv';
  box.setAttribute('aria-hidden', 'true');
  const jacket = document.createElement('i');
  jacket.className = 'cv-jacket';
  box.append(jacket);
  const mine = { book, opts, look, key: keyOf(book, opts), jacket, box };
  slots.set(el, mine);
  if (!old) painted.add(new WeakRef(el));
  delete el.dataset.art;
  el.style.background = '';
  el.dataset.cover = drawn ? 'drawn' : look.picture ? 'picture' : look.design;
  if (drawn) {
    drawJacket(jacket, book);
    el.dataset.art = '';
  } else {
    jacket.append(Object.assign(document.createElement('i'), { className: 'cv-art' }));
    if (look.picture) jacket.hidden = true; // its shape is not known yet
    else {
      const chosen = design(look.design);
      if (chosen.tint) jacket.style.setProperty('--cv-tint', chosen.tint);
      if (opts.words !== false) {
        if (old && !old.unlettered) letter([[el, mine]]); else mine.unlettered = true; // one that is in sight changes at once
      }
    }
    const ready = (look.picture ? [null] : ['l', 'm', 's']).map((size) => addressOf(mine, size)).find(here);
    if (ready) show(el, mine, ready, here(ready));
    near.observe(el); // and the size that this slot needs
  }
  if (old?.box.parentNode === el) old.box.replaceWith(box); else el.append(box);
}

const keyOf = (book, { size, drawn, look, words: withWords }) => JSON.stringify([book.id, book.title, book.author, book.picture, book.design, size, drawn || book.drawn, look, withWords]);

/**
 * Draws the cover of a book in `el`, which is the slot: any size and shape, the cover stands whole in its middle.
 * Paints again by itself when another cover is chosen; calling it again for the same book does nothing.
 *   size    's' | 'm' | 'l' forces a file (150, 300, 600 px wide); without it the drawn width and the screen decide
 *   drawn   true: the jacket with a landscape, for lessons and the import note
 *   look    { design: 'PR04' } or { picture: url }: this one, whatever the book has (gallery, "Preview")
 *   words   false: the design without the title and the author
 */
export function paintCover(el, book, opts = {}) {
  const old = slots.get(el);
  if (old && old.key === keyOf(book, opts) && old.box.parentNode === el) return;
  paint(el, book, opts, old);
}

/* ---------- what stands behind a cover ---------- */

const behind = new WeakMap(); // element → { book, opts }

function lay(el) {
  const mine = behind.get(el);
  const { book, opts: { place, stacked, drawn } } = mine;
  el.dataset.backdrop = place;
  el.toggleAttribute('data-stacked', Boolean(stacked));
  const scene = drawn || book.drawn ? sceneOf(book.title, book.author).name : null;
  el.toggleAttribute('data-scene', Boolean(scene));
  for (const name of ['--cv-day', '--cv-dark', '--cv-tint']) el.style.removeProperty(name);
  if (scene) {
    const card = place === 'card';
    const [day, dark] = scene !== 'beacon' ? [scene, scene] : card ? ['beacon', 'beacon-night'] : ['coast', 'coast-night'];
    el.style.setProperty('--cv-day', `url("${sceneUrl(day)}")`);
    el.style.setProperty('--cv-dark', `url("${sceneUrl(dark)}")`);
    el.toggleAttribute('data-lit', dark === 'beacon-night'); // painted as night already: no veil over it
    return;
  }
  const look = covers.of(book);
  if (look.design) {
    const { tint } = design(look.design);
    if (tint) el.style.setProperty('--cv-tint', tint);
  } else {
    import('./tint.js').then(({ tintOf }) => tintOf(look.picture)).then((tint) => {
      if (tint && behind.get(el) === mine) el.style.setProperty('--cv-tint', tint);
    }, () => {});
  }
}

/**
 * The colour wash of the book's cover, or the landscape of a drawn jacket, as the background of `el`; it follows the theme by itself.
 *   place    'card' (Continue listening) | 'player' | 'page' (book page)
 *   stacked  card only: the title stands over the whole width
 *   drawn    true: with the landscape, as for a drawn jacket
 */
export function paintBackdrop(el, book, { place = 'player', stacked = false, drawn = false } = {}) {
  if (!behind.has(el)) backdrops.add(new WeakRef(el));
  behind.set(el, { book, opts: { place, stacked, drawn } });
  lay(el);
}

function again(refs, repaint) {
  for (const ref of refs) { const el = ref.deref(); if (el) repaint(el); else refs.delete(ref); }
}
covers.subscribe(() => {
  again(painted, (el) => {
    const { book, opts, look } = slots.get(el);
    if (!look || opts.look) return;
    const now = covers.of(book);
    if (now.design !== look.design || now.picture !== look.picture) paint(el, book, opts, slots.get(el));
  });
  again(backdrops, lay);
});
