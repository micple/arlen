/**
 * The picture of a moving example: a drawing of 324 × 350 units made of ordinary elements, whose every property is a
 * function of the time (LessonLibrary.kt and the shared parts of LessonOrganization.kt). The same second always gives the
 * same picture, so playing, dragging the slider and a still are one thing: draw(t).
 *
 * A demonstration is build(d) → element. It makes everything once and says what moves with d.on, d.move, d.show …
 */
import { icon, langTag, speedNumber } from '../index.js';
import { isRtl } from '../i18n.js';
import { jacketTitle, sceneUrl } from '../covers/scenes.js';

export const WIDE = 324;
export const HIGH = 350;

/** Smoothstep between two moments, 0…1. */
export function ease(t, from, to) {
  const x = Math.min(1, Math.max(0, (t - from) / (to - from)));
  return x * x * (3 - 2 * x);
}

/* ---------- the made-up library ---------- */

const SCENES = { // CoverScene.kt: paper, ink, base
  river: ['#8ED8CC', '#0C3640', '#12344D'], hills: ['#F5C2AE', '#4C223D', '#362749'], orbit: ['#E2DFB6', '#252933', '#252933'],
  dunes: ['#FFD981', '#68231B', '#5B2A34'], lake: ['#96C7DD', '#0F2C46', '#112C46'], meadow: ['#FFB973', '#47201B', '#273C39'],
  city: ['#39335B', '#FFDFB4', '#1B1B38'], beacon: ['#FFDFA8', '#143040', '#133949'], moon: ['#423978', '#FFEAC6', '#261D45'],
  valley: ['#F9D697', '#163831', '#10362E'],
};
const book = (title, author, scene, mirrored = false) => ({ title, author, scene, mirrored });
function library(t) {
  const fantasy = [
    book(t('demo_orbit'), 'Adam Kozak', 'meadow'), book(t('demo_north'), 'Lena Wolska', 'beacon'), book('Luna', 'Kira Mar', 'moon'),
    book('Orion', 'Jan Lis', 'orbit'), book('Arca', 'Ivo Miles', 'city'), book('Atlantis', 'Mia Noor', 'river'),
    book('Eden', 'Ania Wolna', 'hills'), book('Aster', 'Tomas Bell', 'valley'), book('Eris', 'Lena Wolska', 'dunes'),
    book('Thule', 'Ewa Kahn', 'lake'), book('Cassia', 'Eli Nox', 'meadow', true), book('Helios', 'Leo Joss', 'city', true),
    book('Vega', 'Ina Rios', 'moon', true), book('Arcadia', 'Tom Ren', 'valley', true), book('Oberon', 'Kira Mar', 'orbit', true),
    book('Eos', 'Jan Lis', 'river', true),
  ];
  const reports = [
    book(t('demo_coffee'), 'Marta Moka', 'orbit'), book(t('demo_city'), 'Lila Czarnecka', 'city'), book('Amazonia', 'Leon Mar', 'river', true),
    book('Sahara', 'Maja Lis', 'dunes'), book('Kyoto', 'Sora Mori', 'hills'), book('Baltic', 'Lena Wolska', 'lake'),
    book('Havana', 'Rita Rey', 'meadow', true), book('Nepal', 'Kai Jan', 'valley'), book('Oslo', 'Ola Nord', 'moon'),
    book('Toscana', 'Mila Santi', 'river'), book('Tokyo', 'Lila Czarnecka', 'city', true), book('Azores', 'Ines Sol', 'beacon', true),
    book('Kenya', 'Alan Rivers', 'meadow'), book('Andes', 'Leon Mar', 'hills', true), book('Bali', 'Ida Day', 'valley', true),
    book('Cairo', 'Eli Stern', 'dunes', true),
  ];
  return { fantasy, reports, north: fantasy[1], coffee: reports[0], orbit: fantasy[0] };
}

/* ---------- elements ---------- */

/** el('css text or .class', …children). A child may be an element, a list of them, or nothing. */
export function el(look, ...kids) {
  const node = document.createElement('div');
  if (look.startsWith('.')) {
    const [names, ...rest] = look.split(' | ');
    node.className = names.slice(1).replaceAll('.', ' ');
    if (rest.length) node.style.cssText = rest.join(';');
  } else node.style.cssText = look;
  node.append(...kids.flat(3).filter((kid) => kid !== null && kid !== undefined && kid !== false));
  return node;
}
export const row = (css, ...kids) => el(`.ld-row | ${css}`, ...kids);
export const col = (css, ...kids) => el(`.ld-col | ${css}`, ...kids);
/** Fills its parent, on top of what is there. */
export const layer = (css, ...kids) => el(`.ld-layer | ${css}`, ...kids);

export function glyph(name, size, css = '') {
  const node = el(`.ld-glyph | width:${size}px;height:${size}px;${css}`);
  node.innerHTML = icon(name, size);
  return node;
}

const INK = 'var(--app-ink)';
export const MUTED = 'var(--app-muted)';
export const ACCENT = 'var(--app-accent)';
export const ACCENT_TEXT = 'var(--app-accent-text)';
export const ON_ACCENT = 'var(--app-on-accent)';
/** The accent as a tint of what is behind it. */
export const tint = (share) => `rgb(from var(--app-accent) r g b / ${share})`;

export function createStage(phone) {
  const { t } = phone;
  const rtl = isRtl(phone.lang);
  const side = rtl ? -1 : 1;
  const tag = langTag(phone.lang);
  const watching = [];
  const measuring = [];
  const unfitted = new Set(); // labels whose size has to be found again
  const shown = new Map(); // jackets: drawn once, copied after that
  let now = 0;

  const d = {
    t, rtl, books: library(t),
    count: (n) => t('shelves_book_count', n, n),
    speed: (x) => `${speedNumber(x, tag)}×`,

    /** fn(t) on every change of time. */
    on(fn) { watching.push(fn); },
    /** Only when what `read(t)` says changes: write(value). */
    when(read, write) {
      let last;
      watching.push((time) => { const value = read(time); if (value !== last) { last = value; write(value); } });
    },
    /** fn(t) → { x, y, o, s, sx, sy, r }: shift in units (x goes to the end of the line), opacity, scale, turn. */
    move(node, fn) {
      node.classList.add('ld-moves');
      let was = '', seen = '';
      watching.push((time) => {
        const { x = 0, y = 0, o, s = 1, sx = s, sy = s, r = 0 } = fn(time);
        const next = `translate(${(x * side).toFixed(2)}px,${y.toFixed(2)}px)${sx !== 1 || sy !== 1 ? ` scale(${sx.toFixed(4)},${sy.toFixed(4)})` : ''}${r ? ` rotate(${r.toFixed(1)}deg)` : ''}`;
        if (next !== was) { was = next; node.style.transform = next; }
        if (o === undefined) return;
        const alpha = o.toFixed(3);
        if (alpha !== seen) { seen = alpha; node.style.opacity = alpha; }
      });
      return node;
    },
    /** Keeps its room when it is off. */
    show(node, test) { d.when((time) => Boolean(test(time)), (on) => node.classList.toggle('is-off', !on)); return node; },
    /** Gives its room away when it is off. */
    flow(node, test) {
      d.when((time) => Boolean(test(time)), (on) => {
        node.hidden = !on;
        for (const label of node.closest('.ld-row, .ld-col')?.querySelectorAll('.ld-label') ?? []) unfitted.add(label);
      });
      return node;
    },
    toggle(node, name, test) { d.when((time) => Boolean(test(time)), (on) => node.classList.toggle(name, on)); return node; },

    /** One line that shrinks to 10 before it is cut. `text` is a text or fn(t). `grow`: takes the free room. */
    label(text, size = 14, { color = INK, heading = false, grow = false, css = '' } = {}) {
      const node = document.createElement('span');
      node.className = `ld-label${heading ? ' is-heading' : ''}${grow ? ' is-grow' : ''}`;
      node.style.cssText = `color:${color};font-size:${size}px;${css}`;
      node.ldSize = size;
      if (typeof text === 'function') d.when(text, (value) => { node.textContent = value; unfitted.add(node); });
      else { node.textContent = text; unfitted.add(node); }
      return node;
    },

    /** The drawn cover of one of these books, standing whole in a slot of w × h (h may be '100%'). */
    jacket(item, w, h, css = '') {
      const slot = el(`width:${w}px;height:${typeof h === 'number' ? `${h}px` : h};${css}`);
      if (!shown.has(item)) {
        const [paper, ink, base] = SCENES[item.scene];
        const cv = document.createElement('i');
        cv.className = 'cv';
        cv.innerHTML = `<i class="cv-jacket is-drawn"><i class="cv-names"><b></b><b class="ap-serif"></b></i><i class="cv-scene${item.mirrored ? ' is-mirrored' : ''}"></i><i class="cv-strip"></i><i class="cv-mark">${icon('rhythm', 24)}</i></i>`;
        const face = cv.firstElementChild;
        face.style.cssText = `--cv-paper:${paper};--cv-ink:${ink};--cv-base:${base};--cv-title:${jacketTitle(item.title)};--cv-lines:${item.title.length > 22 ? 3 : 2}`;
        face.querySelector('.cv-scene').style.backgroundImage = `url("${sceneUrl(item.scene)}")`;
        const [by, name] = face.querySelectorAll('b');
        by.textContent = item.author.toUpperCase();
        name.textContent = item.title;
        shown.set(item, cv);
      }
      slot.append(shown.get(item).cloneNode(true));
      return slot;
    },
    /** The landscape of a book as a background (BookLandscape). behind: it stands behind its cover. */
    landscape(item, css, { behind = false } = {}) {
      const lighthouse = item.scene === 'beacon';
      const [day, night] = !lighthouse ? [item.scene, item.scene] : behind ? ['coast', 'coast-night'] : ['beacon', 'beacon-night'];
      return el(`.ld-scene${night === 'beacon-night' ? '.is-lit' : ''} | --day:url("${sceneUrl(day)}");--night:url("${sceneUrl(night)}");${css}`);
    },
    /** A row of covers that slides sideways: progress(t) 0…1. */
    strip(items, width, css, progress) {
      const inner = row('height:100%;gap:6px;align-items:stretch;width:max-content', items.map((item) => d.jacket(item, width, '100%')));
      const box = el(`overflow:hidden;${css}`, inner);
      let room = 0;
      measuring.push(() => { room = box.clientWidth - (items.length * (width + 6) - 6); });
      return d.move(inner, (time) => ({ x: room * progress(time) })), box;
    },
    /** Four covers in a row, scrolled down by progress(t). */
    grid(items, height, progress) {
      const inner = el('display:grid;grid-template-columns:repeat(4,67px);gap:5px 10px', items.map((item) => d.jacket(item, 67, 90)));
      const overflow = Math.max(0, 95 * Math.ceil(items.length / 4) - 5 - height);
      d.move(inner, (time) => ({ y: -overflow * progress(time) }));
      return el(`height:${height}px;overflow:hidden;border-radius:5px`, inner);
    },
    bookRow: (item, second, css = '') => row(`height:64px;width:100%;${css}`, d.jacket(item, 39, 55),
      col('flex:1;min-width:0;padding-inline-start:11px', d.label(item.title, 16, { heading: true }), d.label(second, 12, { color: MUTED }))),
    /** A filled pill with an icon. */
    action: (text, name, css) => row(`justify-content:center;padding:0 11px;border-radius:99px;background:${ACCENT};color:${ON_ACCENT};${css}`,
      name && glyph(name, 16, 'margin-inline-end:6px'), d.label(text, 14, { color: ON_ACCENT })),

    /**
     * A press at the second `at`, drawn over `node` from its real size: the ring, and a finger that comes from the side.
     * x: where it lands, a share of the width. pill: a round ring. only: the ring without the finger.
     */
    tap(node, at, x = 0.74, { pill = false, only = false } = {}) {
      const ring = el(`.ld-ring | border-radius:${pill ? 99 : 11}px`);
      const dot = el('.ld-dot');
      const wave = el('.ld-wave');
      const finger = el(`.ld-finger | inset-inline-start:${x * 100}%`, wave, dot);
      const press = el('.ld-tap.is-off', ring, only ? null : finger);
      node.classList.add('ld-pressed');
      node.append(press);
      let on = false;
      watching.push((time) => {
        const dt = time - at;
        const near = dt >= -1.35 && dt <= 0.55;
        if (near !== on) { on = near; press.classList.toggle('is-off', !on); }
        if (!on) return;
        ring.style.opacity = (ease(dt, -1.35, -0.8) * (1 - ease(dt, 0.12, 0.52))).toFixed(3);
        if (only) return;
        const reach = 1 - ease(dt, -0.9, -0.1);
        const alpha = ease(dt, -0.72, -0.42) * (1 - ease(dt, 0.08, 0.4));
        const spread = ease(dt, -0.05, 0.53);
        finger.style.transform = `translate(${(36 * reach * side).toFixed(2)}px,${(23 * reach * reach).toFixed(2)}px)`;
        finger.style.opacity = alpha.toFixed(3);
        dot.style.transform = `scale(${((11 - 2 * ease(dt, -0.2, 0)) / 11).toFixed(3)})`;
        wave.style.transform = `scale(${((14 + 17 * spread) / 31).toFixed(3)})`;
        wave.style.opacity = (1 - spread).toFixed(3);
      });
      return node;
    },
  };

  /** Finds the sizes of new texts: all read, then all written, so the page is laid out a few times and not once for each text. */
  function fit() {
    if (!unfitted.size) return;
    let list = [...unfitted];
    unfitted.clear();
    for (const node of list) node.style.fontSize = `${node.ldSize}px`;
    for (let round = 0; round < 5 && list.length; round++) {
      const tight = list.map((node) => [node, node.scrollWidth, node.clientWidth]).filter(([, need, have]) => have > 0 && need > have);
      for (const [node, need, have] of tight) {
        const size = parseFloat(node.style.fontSize);
        node.style.fontSize = `${Math.max(Math.min(10, node.ldSize), Math.min(size - 0.5, Math.floor((size * have * 2) / need) / 2))}px`;
      }
      list = tight.map(([node]) => node).filter((node) => parseFloat(node.style.fontSize) > Math.min(10, node.ldSize));
    }
  }

  return {
    d,
    draw(time) {
      now = time;
      for (const fn of watching) fn(time);
      fit();
    },
    /** When the picture is on the page, and again when its fonts have come. */
    measure() {
      for (const fn of watching) fn(now);
      fit();
      for (const fn of measuring) fn();
      for (const fn of watching) fn(now);
    },
    refit(root) { for (const node of root.querySelectorAll('.ld-label')) unfitted.add(node); this.measure(); },
  };
}
