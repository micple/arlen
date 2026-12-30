/**
 * The cover: a live phone standing on a shelf of twelve books.
 *
 * The books stand in one of two ways, prefs.covers: 'art' shows them face out, as in a bookshop window; 'plain' shows
 * their spines. The buttons, their springs and their order are the same; only the inside of a button and the widths differ.
 *
 * The shelf and the phone are one library: the book on the phone is not on the shelf. Pressing a book sends its cover to the
 * phone, the row closes behind it, and the book that was there rises in its own place.
 * Shelf layout has two modes, decided by measured room:
 *   fitted   all twelve spines share the window's width, with a gap where the phone stands among them;
 *   scroll   the row scrolls sideways and ends at the phone, where at rest a whole book always meets it. Books that
 *            face out always do this; on a wide window the last of them stand past the phone (see faces()).
 * Every book has motion values for its height, its place and its size. The opening, a pick and an interruption all
 * just give those values a new target, from wherever they are, so nothing can jump.
 */
import {
  announce, covers, createPhone, designUrl, engine, paintCover, BOOKS, CLASSICS, setAttr, togglePlay,
} from '../app/index.js';
import { inEdition, keyOf } from '../app/edition.js';
import { prefs } from '../site/prefs.js';
import { turned } from '../site/turn.js';
import { animate, motionValue, spring } from '../../vendor/motion.js';

/** The names on the spines of the Polish books, by the English book whose place each has (books.pl.js). The bindings belong to the place. */
const POLISH = {
  'the-war-of-the-worlds': 'Čapek', 'the-time-machine': 'Wells', 'a-christmas-carol': 'Dickens', 'pride-and-prejudice': 'Dołęga-Mostowicz', 'the-call-of-the-wild': 'Conan Doyle',
  'the-wind-in-the-willows': 'Grahame', 'hound-of-the-baskervilles': 'Conan Doyle', 'treasure-island': 'Stevenson', frankenstein: 'Wilde',
  'around-the-world-in-eighty-days': 'Verne', 'dr-jekyll-and-mr-hyde': 'Stevenson', 'alice-in-wonderland': 'Carroll',
};
/* The order on the shelf, with each binding. */
const SHELF = [
  { id: 'the-war-of-the-worlds', tone: 'soot', bind: 'rules', height: 1, by: 'Wells' },
  { id: 'the-time-machine', tone: 'vellum', bind: 'plain', height: 0.86, by: 'Wells' },
  { id: 'a-christmas-carol', tone: 'bone', bind: 'band', height: 0.93, by: 'Dickens' },
  { id: 'pride-and-prejudice', tone: 'maroon', bind: 'rules', height: 1, by: 'Austen' },
  { id: 'the-call-of-the-wild', tone: 'slate', bind: 'plain', height: 0.93, by: 'London' },
  { id: 'the-wind-in-the-willows', tone: 'vellum', bind: 'band', height: 1, by: 'Grahame' },
  { id: 'hound-of-the-baskervilles', tone: 'soot', bind: 'plain', height: 0.93, by: 'Conan Doyle' },
  { id: 'treasure-island', tone: 'amber', bind: 'rules', height: 1, by: 'Stevenson' },
  { id: 'frankenstein', tone: 'slate', bind: 'band', height: 1, by: 'Shelley' },
  { id: 'around-the-world-in-eighty-days', tone: 'maroon', bind: 'plain', height: 0.93, by: 'Verne' },
  { id: 'dr-jekyll-and-mr-hyde', tone: 'vellum', bind: 'rules', height: 1, by: 'Stevenson' },
  { id: 'alice-in-wonderland', tone: 'bone', bind: 'plain', height: 0.86, by: 'Carroll' },
].filter(({ id }) => CLASSICS.includes(id)).map((entry) => ({ ...entry, by: inEdition({ en: entry.by, pl: POLISH[entry.id] }) }));

const TEXT = {
  shelf: { en: 'Books on the shelf', pl: 'Książki na półce' },
  // Spoken: “Open Treasure Island by Robert Louis Stevenson”.
  open: { en: 'Open', pl: 'Otwórz książkę' },
  by: { en: ' by ', pl: ', ' },
  onPhone: { en: ' is on the phone.', pl: ' jest na telefonie.' },
  play: { en: 'Play the book', pl: 'Włącz książkę' },
  pause: { en: 'Pause the book', pl: 'Wstrzymaj książkę' },
};

const LENGTHS = 'arlen-site:spines:v1'; // sessionStorage
const PRINTED = 48; // characters of a title on a spine; the button's name has all of it
const GAP = 3; // between spines
const TOUCH = 44; // the narrowest a spine may be
const PEEK = 12; // how much of a hidden spine shows at the edge of a small window
const APART = 12; // between books that face out
const AIR = 10; // between the phone and its neighbours
const FIT_FROM = 72; // average spine width below which the row scrolls instead
const SLIDE = { type: spring, visualDuration: 0.35, bounce: 0 }; // the row closes and opens
const HURRY = { type: spring, visualDuration: 0.3, bounce: 0 };
const LEAD = { type: spring, visualDuration: 0.4, bounce: 0 }; // the opening's first book, from below the edge
const RISE = { type: spring, visualDuration: 0.5, bounce: 0 }; // the wave, and a book that comes back
const FLIGHT = 560; // ms, from the shelf to the phone
const WAVE = [0, 60, 110, 150, 185, 215, 240, 260, 276, 290, 302, 312]; // ms, by distance from the lead: a wave that gathers
const NARROW = '(max-width: 699.98px), (max-height: 499.98px)'; // here the phone stands at about half size, as in cover.css
const FLY_AT = 480; // ms: the opening's book leaves as soon as it stands
const STANDS = 800; // ms: the wave has risen (the spines, where nothing flies)
const TURN = 180; // ms, the shortest flight: what is left of one that was turned round
/* The curves of tokens.css; keyframes cannot read a custom property. */
const EASE_OUT = 'cubic-bezier(0.23, 1, 0.32, 1)'; // --ease-out
const COURSE = 'cubic-bezier(0.32, 0.55, 0.15, 1)'; // the flight, there and back

/* A visitor who comes back finds the player as they left it, paused: the engine sees to that. Only a visit with nothing
   stored has the opening. Nothing here starts a book: that is the visitor's own press. */
const stored = (key) => { try { return localStorage.getItem(key); } catch { return null; } };
const returning = stored(keyOf('arlen-site:engine:v1')) !== null; // read before this visit saves anything

/* A press before this module arrived counts too. */
let touched = navigator.userActivation?.hasBeenActive ?? false;
let keyed = false; // the last press was a key: only then does the shelf move to show the focused book
const PRESSES = ['pointerdown', 'keydown', 'touchstart', 'wheel'];
const noteTouch = (event) => {
  if (!event.isTrusted) return;
  touched = true;
  if (event.type !== 'wheel') keyed = event.type === 'keydown';
};
for (const type of PRESSES) addEventListener(type, noteTouch, { capture: true, passive: true });

const node = (tag, className, text) => {
  const el = document.createElement(tag);
  el.className = className;
  if (text) el.textContent = text;
  return el;
};

/** Lets the browser paint and answer the visitor. Every room on the cover is reserved, so nothing shifts meanwhile. */
const breath = () => new Promise((resolve) => {
  requestAnimationFrame(() => setTimeout(resolve, 0)); // after the frame, so its layout is not ours to force
  setTimeout(resolve, 120); // a hidden tab has no frames
});

const faceOut = () => prefs.get().covers === 'art';
/* The files as they came: ids, lengths, pictures. Titles and authors that are read or spoken come from the engine, */
/* where the visitor may have changed them (Edit book). */
const BY_ID = new Map(BOOKS.map((b) => [b.id, b]));
/** A book as its cover shows it: with the title and the author the visitor may have given it. */
const dressed = ({ book, own }) => ({ ...book, ...own });

export default async function mount(ctx) {
  await breath(); // each step in its own task: a slow phone can answer a touch, and paint, in between
  const opening = mayOpen(ctx);
  const player = mountPlayer(ctx);
  const invite = mountInvitation(ctx);
  const flights = createFlights(ctx, player);
  // Its place on the phone is free until the book arrives from the shelf. In a window that does not show the place, nothing will fly there.
  const flies = opening && faceOut() && flights.canLand();
  if (flies) player.receive(true);
  // The spines are fitted to their type, so the type has to be here first; a slow font does not hold the shelf back for long.
  if (!faceOut()) await Promise.race([
    document.fonts.load('900 40px Fraunces', 'Aż').catch(() => {}),
    new Promise((resolve) => { setTimeout(resolve, 1200); }),
  ]);
  await breath();
  const shelf = createShelf(ctx, player, flights, { opening: flies });
  await breath();
  ctx.stages.shelf.append(shelf.el);
  await breath();
  if (!faceOut()) { shelf.measure(); await breath(); }
  shelf.layout();
  shelf.el.style.visibility = '';
  document.fonts.ready.then(shelf.layout);
  if (opening && mayOpen(ctx)) open(ctx, { player, shelf }).then(invite); // not awaited: the next chapter need not wait for it
  else { shelf.settleIn({ animated: false }); player.receive(false); invite(); }
}

/**
 * "Press play to listen.", under the phone, once the book is in it: only while that is true. The book has a recording,
 * nothing plays, and in this page view nothing has been heard and no recording has failed. Otherwise the caption stands
 * in the same place (cover.css). Returns the function to call when the book is in the phone.
 */
function mountInvitation({ root }) {
  const board = root.querySelector('.cover__board');
  let ready = false;
  let over = false;
  function update({ sound, playing }) {
    over ||= sound === 'on' || sound === 'failed';
    const says = over || playing || sound === 'none' ? 'caption' : 'invitation';
    if ((ready || over) && board.dataset.says !== says) board.dataset.says = says;
  }
  engine.subscribe(update);
  return () => { ready = true; update(engine.state); };
}

/* ---------- the phone ---------- */

/**
 * From 700 px up: the whole player, every control live. Below that (and on a phone on its side) it stands at about
 * half size, where its controls would be too small to press: the whole phone is then one button, play or pause.
 */
function mountPlayer({ stages, t, onLang, reducedMotion }) {
  const narrow = matchMedia(NARROW);
  const press = node('button', 'cover__press');
  press.type = 'button';
  const holder = node('div', 'cover__device');
  let phone;

  function build() {
    phone?.destroy();
    const small = narrow.matches;
    press.hidden = !small;
    // The holder's width (cover.css) decides the size, so the room reserved before mounting is exactly the room used.
    phone = createPhone(holder, { theme: 'dark', fit: 'height', fitMargin: 0, frame: small ? 'device' : 'auto', interactive: !small });
  }
  const label = () => setAttr(press, 'aria-label', t(engine.state.playing ? TEXT.pause : TEXT.play));

  stages.phone.append(press, holder);
  build();
  label();
  onLang(label);
  engine.subscribe((state, prev) => { if (state.playing !== prev.playing) label(); });
  press.addEventListener('click', () => togglePlay(phone));
  const changed = new Set();
  narrow.addEventListener('change', () => { for (const fn of changed) fn(); build(); });

  return {
    get small() { return narrow.matches; },
    onChange(fn) { changed.add(fn); return () => changed.delete(fn); },
    /** The cover in the player, or nothing while the phone shows something else. */
    get picture() { return phone.screen === 'player' && !phone.sheet ? phone.el.querySelector('.ap-player .ap-cover') : null; },
    get receiving() { return holder.classList.contains('is-receiving'); },
    /**
     * A cover is on the way. Until it lands its place shows `held`, a copy of the cover that was there, or is empty (the opening).
     * `soft`: nothing lands after all, so the cover fades into the empty place.
     */
    receive(on, { held = null, soft = false } = {}) {
      const empty = !on && this.receiving && !holder.classList.contains('is-holding');
      holder.classList.toggle('is-receiving', on);
      holder.classList.toggle('is-holding', on && Boolean(held));
      for (const old of holder.querySelectorAll('.cover__held')) old.remove();
      if (on && held) this.picture?.append(held);
      if (soft && empty && !reducedMotion()) this.picture?.animate([{ opacity: 0 }, { opacity: 1 }], { duration: TURN, easing: EASE_OUT });
    },
    toPlayer() {
      if (phone.sheet) phone.closeSheet();
      if (phone.screen !== 'player') phone.show('player');
    },
  };
}

/* ---------- the shelf ---------- */

/** All ways to set a title on one, two or three lines, broken between words (and after a hyphen). */
function settings(title) {
  const words = title.split(/ |(?<=-)/);
  const glue = (parts) => parts.reduce((line, word) => (line.endsWith('-') || !line ? line + word : `${line} ${word}`), '');
  const all = [];
  const cut = (from, lines) => {
    if (from === words.length) { all.push(lines); return; }
    if (lines.length === 3) return;
    for (let to = from + 1; to <= words.length; to++) cut(to, [...lines, glue(words.slice(from, to))]);
  };
  cut(0, []);
  const good = all.filter((lines) => !lines.includes('The')); // an article alone on a line reads as a mistake
  return good.length ? good : all;
}

function createShelf(ctx, player, flights, { opening }) {
  const { stages, t, reducedMotion } = ctx;
  const row = node('div', 'shelf');
  const beyond = node('div', 'shelf shelf--beyond'); // face out, on a wide window: the books past the phone
  const all = node('div', 'shelves');
  all.setAttribute('role', 'group');
  all.append(row, beyond);
  const length = node('span', 'shelf__length'); // the books are placed by transforms alone, so this gives the row its length
  const farLength = node('span', 'shelf__length'); // the same past the phone: without it a sliding book changes how far that row can scroll
  row.append(length);
  beyond.append(farLength);
  all.style.visibility = 'hidden'; // until its titles are fitted
  let mode = 'scroll';
  let waiting = []; // timers of the opening
  let picking = false; // the change of book that is under way was asked for on the shelf

  const spines = SHELF.map((entry, index) => {
    const book = BY_ID.get(entry.id);
    const button = node('button', 'spine');
    button.type = 'button';
    button.dataset.book = book.id;
    button.dataset.tone = entry.tone;
    button.dataset.bind = entry.bind;
    const lift = node('span', 'spine__lift'); // moved by the spring
    const body = node('span', 'spine__body'); // moved by hover and press
    const title = node('span', 'spine__title display');
    title.lang = book.lang;
    const author = node('span', 'spine__author');
    author.lang = book.lang;
    // The button's name is one line of its own. Put together from the printed pieces, each a box, it would get spaces between them.
    const name = node('span', 'visually-hidden');
    title.setAttribute('aria-hidden', 'true');
    author.setAttribute('aria-hidden', 'true');
    const cloth = node('span', 'spine__cloth');
    cloth.append(name, title, author);
    // Face out. paintCover prints the title and the author; the words here are the name of the button.
    const cover = node('span', 'spine__cover');
    const coverName = node('span', 'visually-hidden');
    const coverTitle = node('span', 'spine__cover-title');
    const coverAuthor = node('span', 'spine__cover-author');
    coverTitle.lang = coverAuthor.lang = book.lang;
    coverTitle.setAttribute('aria-hidden', 'true');
    coverAuthor.setAttribute('aria-hidden', 'true');
    cover.append(coverName, coverTitle, coverAuthor);
    body.append(cloth, cover);
    lift.append(body);
    button.append(lift);

    const spine = {
      ...entry, index, book, button, lift, body, title, author, name, cover, coverName, coverTitle, coverAuthor,
      own: { title: book.title, author: book.author }, by: entry.by, // as the visitor knows it
      y: motionValue(0), rising: null, // up from below the edge
      x: motionValue(0), k: motionValue(1), sliding: null, // from its last place on the shelf to this one, and its size
      side: 'row', home: 0, width: 0, high: 0, pass: null,
      idle: false, // past the phone, in less room than it needs: drawn, and nothing more
      options: null, lines: null, reach: 0, // options: the ways to set its title, worked out only for spines
    };
    spine.y.on('change', (v) => { lift.style.transform = v ? `translateY(${v.toFixed(2)}px)` : ''; });
    // Placed by a transform and by nothing else: a row that closes is then no layout shift, and costs no layout.
    const draw = () => {
      const x = spine.x.get();
      const k = spine.k.get();
      const size = k === 1 ? '' : ` scale(${k.toFixed(4)})`;
      button.style.transform = `translateX(${x ? (spine.home + x).toFixed(2) : spine.home}px)${size}`;
      if (spine.pass) spine.pass.firstChild.style.transform = `translateX(${x.toFixed(2)}px)${size}`;
    };
    spine.draw = draw;
    spine.x.on('change', draw);
    spine.k.on('change', draw);
    // A book that slides away under the pointer is still the one that was pressed.
    button.addEventListener('pointerdown', (event) => { if (event.pointerType === 'mouse' && moving.size) button.setPointerCapture(event.pointerId); });
    button.addEventListener('click', (event) => {
      if (event.detail === 2) return; // a double click means one book, not also the one that slid under the pointer
      if (event.detail === 0) keyed = true; // by key, or by a screen reader
      pick(spine);
    });
    return spine;
  });

  /* ---- one library: the book on the phone is not on the shelf ---- */

  const onShelf = (bookId) => spines.find((s) => s.id === bookId) ?? null;
  let away = opening ? null : onShelf(engine.state.bookId); // the book on the phone; null when all twelve stand here
  const standing = () => spines.filter((s) => s !== away);
  const seen = () => !all.style.visibility && !document.hidden && all.getBoundingClientRect().bottom > 0 && all.getBoundingClientRect().top < innerHeight;

  /* The phone goes on showing the book it had until the next one lands. Until then that book is owed to the shelf: its
     place is open and it waits below the edge. */
  let owed = null;
  const off = (s) => s.idle || s === owed; // not to be chosen now

  /**
   * The shelf without `next`. Animated: the others slide together, and the book that comes back rises in its own place.
   * `focus`: the pressed button is about to leave, so its neighbour takes over.
   * `flown`: `next` is about to fly to the phone. A book that was still on its way there turns round.
   */
  function rearrange(next, { animated = true, focus = false, flown = false } = {}) {
    if (next === away) return;
    const moves = animated && !reducedMotion() && seen();
    const before = away;
    const turns = flights.carries(before);
    away = next;
    if (owed === next) owed = null;
    if (flown && before && !turns) owed = before;
    layout({ moves, after: focus ? next : null });
    if (turns) flights.back(before);
    if (flown) return;
    if (before && !turns && moves) { before.y.jump(before.reach); rise(before, RISE); }
    giveBack(moves);
    player.receive(false, { soft: moves });
  }

  /** The next book is on the phone: the one that was there rises in its place. */
  function giveBack(moves = !reducedMotion() && seen()) {
    const spine = owed;
    if (!spine) return;
    owed = null;
    offer(spine);
    rise(spine, moves ? RISE : null);
  }
  flights.onLand(() => giveBack());

  /** A book that cannot be chosen now is no stop, no button, and not in the accessibility tree. */
  function offer(spine) {
    spine.button.inert = off(spine);
    setAttr(spine.button, 'aria-hidden', off(spine) ? 'true' : null);
  }

  /** The books that can be chosen. */
  const open = () => standing().filter((s) => !off(s));
  /** The nearest of them. */
  const near = (spine) => open().reduce((a, b) => (Math.abs(b.index - (spine?.index ?? 0)) < Math.abs(a.index - (spine?.index ?? 0)) ? b : a));

  function pick(spine) {
    if (spine === away || off(spine)) return;
    const start = flights.start(spine);
    const flown = flights.hold(start);
    picking = true;
    engine.selectBook(spine.id);
    picking = false;
    player.toPlayer();
    rearrange(spine, { focus: true, flown });
    if (flown) flights.go(spine, start); else flights.vanish(spine, start);
    announce({ text: spine.own.title, lang: spine.book.lang }, t(TEXT.onPhone));
  }

  function rise(spine, how) {
    spine.rising?.stop();
    if (!how || reducedMotion()) { spine.y.jump(0); spine.rising = null; return; }
    const run = animate(spine.y, 0, { ...how, velocity: spine.y.getVelocity() });
    spine.rising = run;
    run.then(() => { if (spine.rising === run) spine.rising = null; });
  }

  /* ---- sliding: every book goes from where it was seen to its new place ---- */

  const moving = new Set();
  let beyondLeft = 0;
  let hidden = 0; // how far the row is scrolled, read once per arrangement
  let shifted = 0; // how far the books past the phone are scrolled, for a focused one that the window cuts off
  const homeSeen = (s) => (s.side === 'row' ? s.home - hidden : beyondLeft + s.home - shifted);

  function still(spine) {
    spine.sliding?.stop();
    spine.sliding = null;
    spine.pass?.remove();
    spine.pass = null;
    moving.delete(spine);
    if (!moving.size) row.style.scrollSnapType = '';
  }

  /** `was`: where it was seen, how wide, on which side of the phone, and how fast it was going. */
  function slide(spine, was) {
    const dx = was.at - homeSeen(spine);
    const k = faceOut() ? was.width / spine.width : 1;
    const width = stages.shelf.clientWidth;
    const outside = (at) => at + spine.width < 0 || at > width;
    if ((Math.abs(dx) < 0.5 && Math.abs(k - 1) < 0.002) || (outside(was.at) && outside(homeSeen(spine)))) return;
    // It changes sides behind the phone. Each side has its own window, so the part still on the old side is drawn there.
    if (was.side !== spine.side && faceOut()) passBehind(spine, was.side);
    moving.add(spine);
    row.style.scrollSnapType = 'none';
    spine.x.jump(dx);
    spine.k.jump(k);
    const run = animate(spine.x, 0, { ...SLIDE, velocity: was.speed });
    const size = animate(spine.k, 1, SLIDE);
    spine.sliding = { stop() { run.stop(); size.stop(); } };
    const mine = spine.sliding;
    Promise.all([run, size]).then(() => { if (spine.sliding === mine) { spine.x.jump(0); spine.k.jump(1); still(spine); } });
  }

  function passBehind(spine, side) {
    const pane = node('div', 'shelf__pane');
    const copy = node('div', 'shelf__pass');
    pane.setAttribute('aria-hidden', 'true');
    const left = side === 'row' ? 0 : beyondLeft;
    pane.style.cssText = side === 'row' ? `left:0;width:${row.style.width}` : `left:${left}px;right:0`;
    copy.style.cssText = `left:${homeSeen(spine) - left}px;width:${spine.width}px;height:${spine.high}px`;
    paintCover(copy, dressed(spine));
    pane.append(copy);
    all.append(pane);
    spine.pass = pane;
  }

  /* ---- type: every title as large as its spine allows ---- */

  const fontReady = () => document.fonts.check('900 40px Fraunces');
  // Lengths in em belong to the typeface alone, not to a width or a language: measured once per session.
  let lengths = null;
  function measure(ready) {
    if (lengths?.ready) return lengths.map;
    for (const s of spines) s.options ??= settings(s.own.title.length > PRINTED ? `${s.own.title.slice(0, PRINTED - 1).trimEnd()}…` : s.own.title);
    if (ready) {
      try {
        const kept = new Map(JSON.parse(sessionStorage.getItem(LENGTHS)));
        if (spines.every((s) => s.options.flat().every((line) => kept.get(line) > 0))) {
          lengths = { ready, map: kept };
          return kept;
        }
      } catch { /* nothing kept, or storage is blocked: measure */ }
    }
    // All probes in, one reading, all out.
    const probe = node('span', 'spine__title display shelf__probe');
    const lines = [...new Set(spines.flatMap((s) => s.options.flat()))];
    const samples = lines.map((line) => node('span', 'spine__line', line));
    probe.append(...samples);
    row.append(probe);
    const heights = samples.map((sample) => sample.offsetHeight); // vertical text: its length is a height
    probe.remove();
    const map = new Map(lines.map((line, i) => [line, heights[i] / 100]));
    lengths = { ready, map };
    if (ready) try { sessionStorage.setItem(LENGTHS, JSON.stringify([...map])); } catch { /* only a cache */ }
    return map;
  }

  function fitTitle(spine, width, length, widths) {
    let best = { size: 0 };
    for (const lines of spine.options) {
      const longest = Math.max(...lines.map((line) => widths.get(line)));
      const size = Math.min(length / longest, width / (lines.length * 0.94), 76);
      if (size > best.size + 0.5) best = { size, lines };
    }
    if (best.lines !== spine.lines) {
      spine.lines = best.lines;
      // The space between lines is only heard, never seen.
      spine.title.replaceChildren(...best.lines.flatMap((line) => [node('span', 'spine__line', line), line.endsWith('-') ? '' : ' ']));
    }
    spine.title.style.fontSize = `${best.size.toFixed(1)}px`;
  }

  /* ---- widths ---- */

  const thickness = spines.map((s) => Math.sqrt(s.book.duration / 3600) - 1.3); // a longer book is a thicker book
  /** Whole-pixel widths that add up to exactly `space`, none thinner than `min`. */
  function widthsFor(list, space, min) {
    const thick = list.map((s) => thickness[s.index]);
    const spare = space - GAP * (list.length - 1) - min * list.length;
    const total = thick.reduce((a, b) => a + b, 0);
    const out = thick.map((x) => Math.round(min + (spare * x) / total));
    out[thick.indexOf(Math.max(...thick))] += space - GAP * (list.length - 1) - out.reduce((a, b) => a + b, 0);
    return out;
  }

  let room = 0; // scroll mode: from the window's edge to the phone's neighbour
  let cut = spines.length; // of the books that stand here, the first one past the phone
  /** One { width, before, height? } for every book in `list`. */
  function measureRow(list, width, p, small, tall) {
    const left = p.left - AIR;
    const right = width - p.right - AIR;
    cut = list.length;
    if (faceOut()) return faces(list, Math.round(left), Math.round(right), tall);
    if (small || (left + right) / list.length < FIT_FROM) {
      mode = 'scroll';
      room = Math.round(left);
      return room < 240 ? slim(list) : wide(list);
    }
    mode = 'fitted';
    const min = Math.max(56, ((left + right) / list.length) * 0.58);
    // How many spines stand to the right of the phone: the split whose two sides look alike.
    let split = 0;
    let off = Infinity;
    const natural = widthsFor(list, left + right, min);
    for (let k = 1; k < list.length; k++) {
      const need = natural.slice(-k).reduce((a, b) => a + b + GAP, -GAP);
      const difference = Math.abs(Math.log(need / right));
      if (difference < off) { off = difference; split = k; }
    }
    const at = list.length - split;
    const sides = [
      ...widthsFor(list.slice(0, at), Math.round(left), min),
      ...widthsFor(list.slice(at), Math.round(right), Math.min(min, (right / split) * 0.8)),
    ];
    const jump = width - Math.round(left) - Math.round(right);
    return sides.map((w, i) => ({ width: w, before: i === at ? jump : i ? GAP : 0 }));
  }

  /**
   * Face out. The one gap in the row is the phone's own place. In this order:
   *   1. more books than room (up to about 2400 px): whole books between the window's edge and the phone, a little smaller
   *      where that makes the number whole; the rest is reached sideways. Past the phone the last books run off the edge.
   *   2. just enough: every book is in sight, whole from the left edge, and the last one runs off the right edge;
   *      where a little is missing, the books stand a little wider apart.
   *   3. more room than books: the row stands close around the phone and ends at the same distance from both edges.
   */
  function faces(list, left, right, tall) {
    mode = 'scroll';
    room = left;
    const most = left < 240 ? Math.min(tall, (left * 0.62) / 0.72) : tall;
    const natural = list.map((s) => most * s.height * 0.72);
    const sum = (from, to, k, gap = APART) => natural.slice(from, to).reduce((a, w) => a + w * k + gap, -gap);
    const past = right >= 40 && left > 600;
    const fill = (count) => (left - APART * (count - 1)) / (sum(0, count, 1) - APART * (count - 1)); // the size at which so many fill the left
    let k = 1;
    let gap = APART;
    let whole = 0; // so many books fill the left exactly
    let first = 0;

    let count = 1;
    while (count < list.length && sum(0, count, 1) < left) count++;
    if (fill(count) >= 0.86) { whole = count; k = Math.min(1, fill(count)); }
    if (past) while (cut > 1 && sum(cut, list.length, k) < right) cut--;
    if (cut < whole || sum(0, cut, k) < left - 1) {
      // The left side is filled exactly by size and distance together; of all the ways, the one nearest to the usual look.
      const ways = [];
      for (let at = 1; at < list.length; at++) {
        for (let apart = APART; apart <= Math.max(30, tall * 0.1); apart++) {
          const size = (left - apart * (at - 1)) / sum(0, at, 1, 0);
          if (size >= 0.86 && size <= 1 && sum(at, list.length, size, apart) >= right) ways.push({ at, k: size, gap: apart });
        }
      }
      if (ways.length) {
        const cost = (x) => (x.gap - APART) / 30 + (1 - x.k) * 3;
        const best = ways.reduce((a, b) => (cost(b) < cost(a) ? b : a));
        ({ k, gap } = best);
        cut = whole = best.at;
      } else {
        k = 1;
        whole = 0;
        const ends = (at) => [left - sum(0, at, 1), right - sum(at, list.length, 1)]; // bare board at both ends
        cut = 1;
        for (let at = 2; at < list.length; at++) {
          const off = ([a, b]) => Math.abs(a - b) + (a < 0 ? 1e5 : 0) + (b < 0 ? 1e3 : 0);
          if (off(ends(at)) < off(ends(cut))) cut = at;
        }
      }
    }
    const widths = natural.map((w) => Math.round(w * k));
    const wide = (n) => widths.slice(0, n).reduce((a, w) => a + w + gap, -gap);
    if (whole) widths[0] += left - wide(whole);
    else if (wide(cut) < left) first = left - wide(cut);
    else {
      let n = 0;
      while (n < cut && wide(n + 1) <= left) n++;
      first = left - wide(n); // too few to share the difference: the first book stands in from the edge
    }
    return widths.map((w, i) => ({ width: w, before: i === cut ? AIR : i ? gap : first, height: Math.round(w / 0.72) }));
  }

  /** Beside a half-size phone: three equal spines, whole at every stop, and a sliver of the next at the window's edge. */
  function slim(list) {
    const count = Math.max(2, Math.floor((room - PEEK + GAP) / (TOUCH + GAP)));
    const w = Math.floor((room - PEEK + GAP) / count) - GAP;
    const before = room - count * (w + GAP) + GAP;
    return list.map((s, i) => ({ width: w, before: i ? GAP : before }));
  }

  /** Room for more: thickness follows length again, and the first spines are stretched so that a whole one meets the phone. */
  function wide(list) {
    const widths = list.map((s) => Math.round(66 + 17 * (thickness[s.index] - 0.35)));
    let count = 0;
    let sum = -GAP;
    while (count < widths.length && sum + GAP + widths[count] <= room) sum += GAP + widths[count++];
    for (let i = 0, spare = room - sum; i < count; i++) {
      const share = Math.round(spare / (count - i));
      widths[i] += share;
      spare -= share;
    }
    return widths.map((w, i) => ({ width: w, before: i ? GAP : 0 }));
  }

  /* ---- putting them there ---- */

  let last = '';
  let placing = false;
  /** `after`: the pressed book is about to leave, so its neighbour takes the focus over. */
  function layout({ moves = false, after = null } = {}) {
    const height = all.clientHeight;
    if (!height) return;
    const style = getComputedStyle(row);
    const ready = fontReady();
    const width = stages.shelf.clientWidth;
    const p = stages.phone.getBoundingClientRect();
    const { small } = player;
    const face = faceOut();
    const key = [width, height, p.left, p.width, small, ready, face, away?.id].join();
    if (key === last) return;
    const fresh = last === '';
    last = key;
    // Everything is read before anything is written.
    hidden = row.scrollLeft;
    const was = new Map(fresh ? [] : spines.filter((s) => s.button.isConnected && s.width)
      .map((s) => [s, { at: homeSeen(s) + s.x.get(), width: s.width * s.k.get(), side: s.side, speed: s.x.getVelocity() }]));
    const list = standing();
    const tall = height - parseFloat(style.getPropertyValue('--rise')) - 8;
    const plan = measureRow(list, width, p, small, tall);
    const widths = face ? null : measure(ready);
    halt();
    for (const s of spines) { still(s); s.x.jump(0); s.k.jump(1); }
    row.style.scrollSnapType = 'none'; // the browser must not answer the change with a jump of its own

    const held = spines.find((s) => s.button === document.activeElement); // moving a button in the page would drop its focus
    list.forEach((s, i) => {
      const place = i < cut ? row : beyond;
      const at = place.children[i < cut ? i + 1 : i - cut + 1]; // the first child of each row is its length
      if (at !== s.button) place.insertBefore(s.button, at ?? null);
    });
    placing = true;
    // A book that has no room to be seen whole, with its focus ring, is decoration there: not a stop, not a button.
    list.forEach((s, i) => {
      s.idle = i >= cut && plan[i].width > width - Math.round(p.right) + 0.5;
      if (!off(s)) offer(s);
    });
    const chosen = open();
    const stop = tabbed();
    const heir = after ? chosen.find((s) => s.index > after.index) ?? chosen.at(-1) : held && (chosen.includes(held) ? held : near(held));
    if (heir) heir.button.focus({ preventScroll: true }); // before the pressed one goes, so the focus is never nowhere
    for (const s of list) if (off(s)) offer(s);
    if (heir ?? !chosen.includes(stop)) tabStop(heir ?? near(stop ?? away));
    if (away) { away.button.remove(); away.button.classList.remove('is-out'); away.rising?.stop(); away.rising = null; away.y.jump(0); }
    beyond.hidden = cut === list.length;
    beyondLeft = Math.round(p.right);
    beyond.style.left = `${beyondLeft}px`;
    row.dataset.mode = mode;
    row.style.width = mode === 'scroll' ? `${room + AIR}px` : ''; // it ends where the phone begins
    const short = small || height < 185; // slim or low spines: all the room goes to the titles
    setAttr(row, 'data-short', short);
    let x = 0;
    list.forEach((s, i) => {
      const { width: w, before } = plan[i];
      const h = plan[i].height ?? Math.round(tall * s.height);
      if (i === cut) x = 0;
      s.side = i < cut ? 'row' : 'beyond';
      s.home = x + before;
      x = s.home + w;
      Object.assign(s, { width: w, high: h, reach: h + 90 });
      s.button.style.width = `${w}px`;
      s.draw();
      s.lift.style.height = `calc(${h}px + var(--tail))`;
      if (s === owed) { s.rising?.stop(); s.rising = null; s.y.jump(s.reach); }
      if (face) { paintCover(s.cover, dressed(s)); return; } // now that it has its size, which decides the file
      const head = { plain: 14, rules: 26, band: 30 }[s.bind];
      s.button.style.setProperty('--head', `${head}px`);
      const two = s.by.includes(' ') && w < 88;
      s.author.classList.toggle('is-two', two);
      const name = short ? 16 : two ? 44 : 30;
      fitTitle(s, w - Math.max(14, w * 0.16), h - head - name - 10, widths);
    });
    const ends = inRow().at(-1);
    length.style.width = mode === 'scroll' ? `${ends.home + ends.width + AIR}px` : '';
    farLength.style.width = cut < list.length ? `${list.at(-1).home + list.at(-1).width}px` : '';
    // The row goes after the focus only for someone on the keyboard. Under a pointer the books stay as near as they can to where they were.
    const shown = keyed ? heir : null;
    if (mode === 'scroll') {
      hidden = stopNear(list, was, shown);
      row.scrollLeft = hidden;
    } else hidden = 0;
    row.style.scrollSnapType = '';
    shift(shown?.side === 'beyond' ? shown : null);
    placing = false;
    // A cover in the air knows its place already, so its place does not slide.
    if (moves) for (const s of list) if (was.has(s) && !flights.carries(s)) slide(s, was.get(s));
    fades();
  }

  /* ---- sideways ---- */

  const inRow = () => standing().slice(0, cut);
  /** Where the row can rest: a whole book meets the phone. */
  const stops = () => { const x = inRow().map((s) => s.home + s.width - room).filter((v) => v >= 0); return x.length ? x : [0]; };
  const whole = (s, x) => s.side !== 'row' || (s.home - x >= -0.5 && s.home + s.width - x <= room + 0.5);

  /** Where the row rests after a change: what the visitor was looking at moves as little as it can. */
  function stopNear(list, was, heir) {
    const width = stages.shelf.clientWidth;
    const lines = list.filter((s) => s.side === 'row');
    const from = lines.find((s) => s.index >= (away?.index ?? 7)) ?? lines.at(-1); // at first: around the phone's own book
    const cost = (x) => {
      let sum = heir && !whole(heir, x) ? 1e6 : 0;
      if (!was.size) return Math.abs(from.home + from.width / 2 - x - room / 2) + (whole(from, x) ? 0 : 1e5);
      for (const s of lines) {
        const old = was.get(s);
        if (old && old.at + old.width > 0 && old.at < width) sum += Math.abs(s.home - x - old.at);
      }
      return sum;
    };
    return stops().reduce((best, x) => (cost(x) < cost(best) ? x : best));
  }

  /** Of the resting places, the one that shows this book whole and nearest the middle. */
  function stopFor(spine) { // only for the books before the phone
    const { home, width } = spine;
    const clear = (x) => home - x >= (x && room >= 240 ? 40 : 0) && home + width - x <= room;
    const off = (x) => Math.abs(home + width / 2 - x - room / 2) + (clear(x) ? 0 : 1e4);
    return stops().reduce((best, x) => (off(x) < off(best) ? x : best));
  }
  let glide = null;
  function halt() {
    glide?.stop();
    glide = null;
    if (!moving.size) row.style.scrollSnapType = '';
  }
  for (const type of ['pointerdown', 'wheel', 'touchstart']) row.addEventListener(type, halt, { passive: true });

  /** Past the phone nothing scrolls by hand: the focused book is brought in whole. */
  function shift(spine) {
    const need = spine ? spine.home + spine.width - (stages.shelf.clientWidth - beyondLeft) : 0;
    if (Math.max(0, need) === shifted) return;
    shifted = Math.max(0, need);
    beyond.scrollLeft = shifted;
  }
  function show(spine) {
    shift(spine.side === 'beyond' ? spine : null);
    if (mode !== 'scroll' || spine.side !== 'row') return;
    halt();
    row.scrollLeft = stopFor(spine);
  }

  // The browser does not always snap after a short slow swipe, nor always say that a scroll has ended.
  let held = false;
  let restTimer = 0;
  const restSoon = () => { clearTimeout(restTimer); restTimer = setTimeout(rest, 160); };
  row.addEventListener('scroll', restSoon, { passive: true });
  row.addEventListener('touchstart', () => { held = true; }, { passive: true });
  for (const type of ['touchend', 'touchcancel']) row.addEventListener(type, (event) => { held = event.touches.length > 0; restSoon(); }, { passive: true });
  function rest() {
    if (mode !== 'scroll' || held || moving.size || glide) return;
    const from = row.scrollLeft;
    const to = stops().reduce((best, x) => (Math.abs(x - from) < Math.abs(best - from) ? x : best));
    if (Math.abs(to - from) < 1.5) return;
    if (reducedMotion()) { row.scrollLeft = to; return; }
    row.style.scrollSnapType = 'none';
    const run = animate(from, to, { duration: 0.2, ease: [0.23, 1, 0.32, 1], onUpdate: (v) => { row.scrollLeft = v; } });
    glide = run;
    run.then(() => { if (glide === run) halt(); });
  }

  /* The first screen fetches only the pictures it shows. The first hand on the shelf fetches the others, just before they slide in. */
  const ahead = [];
  function fetchRest() {
    const size = spines.map((s) => sizeOf(s.cover)).find(Boolean);
    if (!size || ahead.length) return;
    for (const s of spines) if (!('art' in s.cover.dataset)) ahead.push(fetchCover(s.book, size));
  }
  for (const type of ['pointerenter', 'touchstart', 'focusin']) all.addEventListener(type, fetchRest, { passive: true });
  // And the hand on one book fetches the larger picture that the phone will show.
  for (const type of ['pointerover', 'pointerdown', 'focusin']) {
    all.addEventListener(type, (event) => { const id = event.target.closest?.('.spine')?.dataset.book; if (id) flights.warm(id); }, { passive: true });
  }

  let fadeFrame = 0;
  function fades() {
    fadeFrame = 0;
    if (mode !== 'scroll') return;
    const x = row.scrollLeft;
    const start = faceOut() ? 0 : Math.min(room < 240 ? PEEK : 40, x); // a picture is simply cut by the window's edge
    // At rest a whole book meets the phone. On the way, whatever the phone would slice fades out before it.
    const adrift = Math.min(...stops().map((stop) => Math.abs(stop - x)));
    const end = Math.min(room < 240 ? 20 : 40, adrift < 1 ? 0 : adrift * 3);
    row.style.setProperty('--fade-start', `${Math.max(0, start).toFixed(0)}px`);
    row.style.setProperty('--fade-end', `${end.toFixed(0)}px`);
  }
  row.addEventListener('scroll', () => { fadeFrame ||= requestAnimationFrame(fades); }, { passive: true });

  /* ---- one tab stop, arrows inside ---- */

  const tabbed = () => spines.find((s) => s.button.tabIndex === 0) ?? null;
  function tabStop(spine) { for (const s of spines) s.button.tabIndex = s === spine ? 0 : -1; }
  function focusOn(spine) {
    tabStop(spine);
    spine.button.focus({ preventScroll: true });
    show(spine); // keys repeat: no animation behind them
  }
  // Tab arrives here too, and the row may rest where the book is cut by the window's edge. While the row is being set, that decides.
  all.addEventListener('focusin', ({ target }) => {
    const spine = standing().find((s) => s.button === target);
    if (spine && !placing && keyed && target.matches(':focus-visible') && (spine.side === 'beyond' || !whole(spine, row.scrollLeft))) show(spine);
  });
  all.addEventListener('focusout', ({ relatedTarget }) => { if (!placing && !beyond.contains(relatedTarget)) shift(null); });
  all.addEventListener('keydown', (event) => {
    const list = open();
    const at = list.findIndex((s) => s.button === event.target);
    if (at < 0 || event.altKey || event.ctrlKey || event.metaKey) return;
    // The focus moves on to the next book, so a held Enter would send the whole shelf to the phone.
    if (event.key === 'Enter' && event.repeat) { event.preventDefault(); return; }
    const to = { ArrowRight: at + 1, ArrowLeft: at - 1, Home: 0, End: list.length - 1 }[event.key];
    if (to === undefined) {
      // The first key after a pointer: the focused book may stand where the window or the phone cuts it.
      const spine = list[at];
      if (!['Tab', 'Enter', ' '].includes(event.key) && (spine.side === 'beyond' || !whole(spine, row.scrollLeft))) show(spine);
      return;
    }
    event.preventDefault();
    if (list[to]) focusOn(list[to]);
  });

  /* ---- words, state, size ---- */

  function label() {
    all.setAttribute('aria-label', t(TEXT.shelf));
    for (const s of spines) {
      const { title, author } = s.own;
      const own = (text) => Object.assign(node('span', '', text), { lang: s.book.lang });
      for (const box of [s.name, s.coverName]) box.replaceChildren(`${t(TEXT.open)} `, own(title), ...(author ? [t(TEXT.by), own(author)] : []));
      s.author.textContent = s.by;
      s.coverTitle.textContent = title;
      s.coverAuthor.textContent = author ?? '';
    }
  }
  /** Takes the names the visitor gave. True when one of them is new. */
  function readNames() {
    let changed = false;
    for (const s of spines) {
      const { title, author } = engine.book(s.id) ?? s.book;
      if (title === s.own.title && author === s.own.author) continue;
      s.own = { title, author };
      s.by = author === s.book.author ? SHELF[s.index].by : (author ?? '').split(' ').at(-1);
      s.options = s.lines = null;
      changed = true;
    }
    return changed;
  }
  readNames();
  label();
  ctx.onLang(label);
  tabStop(near(away ?? onShelf(engine.state.bookId)));
  const settleIn = (options) => rearrange(onShelf(engine.state.bookId), options);
  engine.subscribe((state, prev) => {
    if (state.books === prev.books || !readNames()) return;
    label();
    lengths = last = null; // the spines are set again, and so are the words on the covers
    if (!all.style.visibility) layout();
  });
  // Changed on the phone, in another chapter or in the dock.
  engine.subscribe((state, prev) => {
    if (state.bookId === prev.bookId || picking) return;
    const next = onShelf(state.bookId);
    const start = flights.carries(next) ? flights.start(next) : null; // on its way back to the shelf: it is on the phone now
    settleIn();
    if (start) flights.vanish(next, start);
  });
  const observer = new ResizeObserver(() => { if (!all.style.visibility) layout(); });
  observer.observe(all);
  observer.observe(stages.phone);
  prefs.subscribe((now, before) => { if (now.covers !== before.covers && !all.style.visibility) { flights.clear(); layout(); } });

  return {
    el: all,
    layout,
    measure: () => measure(fontReady()),
    settleIn,
    /** Below the edge, before the wave. */
    hide() { for (const s of standing()) s.y.jump(s.reach); },
    wave() {
      const lead = onShelf(engine.state.bookId) ?? spines[7];
      for (const s of standing()) {
        const go = () => rise(s, s === lead ? LEAD : RISE);
        const delay = WAVE[Math.abs(s.index - lead.index)];
        if (delay) waiting.push(setTimeout(go, delay)); else go();
      }
    },
    /** The visitor is here: whatever has not started yet starts now. */
    hurry() {
      for (const id of waiting) clearTimeout(id);
      waiting = [];
      for (const s of standing()) if (!s.rising && s.y.get() > 0.5) rise(s, HURRY);
    },
    /** The opening's flight: the book the phone holds goes there by itself. One that has not shown itself yet is simply on the phone. */
    send() {
      const spine = onShelf(engine.state.bookId);
      if (!spine || spine === away) return;
      const start = flights.start(spine);
      const below = !start || start.clip.bottom > 0.9;
      const flown = !below && flights.hold(start);
      rearrange(spine, { flown });
      if (flown) flights.go(spine, start); else if (!below) flights.vanish(spine, start);
    },
  };
}

/* ---------- from the shelf to the phone ---------- */

/** Which of a design's three files a painted cover shows: 's', 'm', 'l', or null while there is none. */
const sizeOf = (el) => /-([sml])\.webp/.exec(el?.querySelector('.cv-art')?.style.backgroundImage ?? '')?.[1] ?? null;
/** The picture a book will need in that size, asked for early. */
function fetchCover(book, size) {
  const look = covers.of(book);
  return Object.assign(new Image(), { src: look.picture ?? designUrl(look.design, size) });
}

/**
 * A copy of the pressed cover travels to the place of the picture on the phone. The state has changed already: the copy
 * only shows it. It lives in a layer of the cover section, which scrolls with the page and cuts off what leaves it.
 *
 * A book has at most one copy, and a copy has a goal: the phone or its own place on the shelf. A new goal, or a place that
 * moves (a resize, longer words on the phone), is a new course from exactly where the copy is, so nothing can jump.
 */
function createFlights({ root, reducedMotion, onReducedMotion }, player) {
  let layer = null;
  const air = new Map(); // spine → its copy
  let landed = () => {};
  let frame = 0;

  function add(el) {
    if (!layer) {
      layer = node('div', 'cover__air');
      layer.setAttribute('aria-hidden', 'true');
      root.append(layer);
    }
    layer.append(el);
  }
  function drop(el) {
    el.remove();
    if (layer && !layer.childElementCount) { layer.remove(); layer = null; }
  }
  const inRoot = (r) => { const o = root.getBoundingClientRect(); return { x: r.left - o.left, y: r.top - o.top, w: r.width, h: r.height }; };
  const put = (el, b) => { Object.assign(el.style, { left: `${b.x}px`, top: `${b.y}px`, width: `${b.w}px`, height: `${b.h}px` }); };
  function dissolve(el, duration = TURN) {
    const run = el.animate([{ opacity: getComputedStyle(el).opacity }, { opacity: 0 }], { duration, easing: EASE_OUT, fill: 'forwards' });
    run.finished.then(() => drop(el), () => drop(el));
  }

  /** Is the picture on the phone in sight, and nothing but the phone there? */
  function target() {
    const el = player.picture;
    const r = el?.getBoundingClientRect();
    if (!r || r.width < 20) return null;
    const y = Math.min(r.bottom, innerHeight) - Math.max(r.top, 0);
    if (y < r.height * 0.6) return null;
    const over = document.elementFromPoint(r.left + r.width / 2, Math.max(r.top, 0) + y / 2);
    return over?.closest('.cover__phone') ? el : null;
  }
  const radius = (el, r) => (parseFloat(getComputedStyle(el).borderTopLeftRadius) * r.width) / (el.offsetWidth || r.width);

  const warmed = new Map();
  /** The file the phone will ask for, fetched while the finger is still on the book. */
  function warm(id) {
    const size = sizeOf(player.picture);
    if (size && !warmed.has(id)) warmed.set(id, fetchCover(BY_ID.get(id), size));
  }

  /** Where a copy is going, or null while there is no such place: the phone shows something else, say. It then keeps its course. */
  function place({ goal, spine }) {
    if (goal === 'phone') {
      const r = player.picture?.getBoundingClientRect();
      return r?.width >= 1 && r.height >= 1 ? inRoot(r) : null;
    }
    if (!spine.button.isConnected || !spine.width || !spine.high) return null;
    const r = spine.button.getBoundingClientRect(); // the column stands still; the book fills the foot of it
    return inRoot({ left: r.left, top: r.bottom - spine.high, width: spine.width, height: spine.high });
  }

  /** Where it is seen now. */
  function here({ el, box }) {
    const m = new DOMMatrixReadOnly(getComputedStyle(el).transform);
    return { x: box.x + m.e, y: box.y + m.f, w: box.w * m.a, h: box.h * m.d };
  }
  const between = (a, b) => Math.hypot(a.x + a.w / 2 - b.x - b.w / 2, a.y + a.h / 2 - b.y - b.h / 2);
  const same = (a, b) => ['x', 'y', 'w', 'h'].every((k) => Math.abs(a[k] - b[k]) < 0.5);

  /** A new course from where the copy is. It is laid out at its goal, so that the last frame is the picture itself; the start is a transform. */
  function aim(flight, to, duration = Math.max(TURN, FLIGHT * Math.min(1, between(here(flight), to) / flight.whole))) {
    const { el, box } = flight;
    const from = here(flight);
    const { picture } = player;
    const corner = flight.goal === 'phone' && picture ? radius(picture, picture.getBoundingClientRect()) : (flight.corner * to.w) / box.w;
    flight.travel?.cancel();
    flight.box = to;
    flight.corner = corner;
    put(el, to);
    el.style.setProperty('--radius', `${corner}px`);
    const travel = el.animate([
      { transform: `translate(${from.x - to.x}px, ${from.y - to.y}px) scale(${from.w / to.w}, ${from.h / to.h})` }, { transform: 'none' },
    ], { duration, easing: COURSE, fill: 'both' });
    flight.travel = travel;
    travel.finished.then(() => { if (flight.travel === travel) arrive(flight); }, () => {});
    return duration;
  }

  /** The arc and the shadow, as they are now, come down with the rest. */
  function descend({ lift, shade }, duration) {
    const was = [getComputedStyle(lift).transform, getComputedStyle(shade).opacity];
    for (const run of [...lift.getAnimations(), ...shade.getAnimations()]) run.cancel();
    lift.animate([{ transform: was[0] }, { transform: 'none' }], { duration, easing: EASE_OUT, fill: 'both' });
    shade.animate([{ opacity: was[1] }, { opacity: 0 }], { duration, easing: EASE_OUT, fill: 'both' });
  }

  function follow() {
    frame = 0;
    for (const flight of air.values()) {
      const to = place(flight);
      if (to && !same(to, flight.box)) aim(flight, to);
    }
    if (air.size) frame = requestAnimationFrame(follow);
  }

  function leave(flight, duration) {
    air.delete(flight.spine);
    dissolve(flight.el, duration);
  }

  async function arrive(flight) {
    const { spine, travel } = flight;
    if (air.get(spine) !== flight) return;
    if (flight.goal === 'shelf') {
      spine.button.classList.remove('is-out'); // the book itself, under its copy
      leave(flight);
      return;
    }
    // The phone's own picture may still be on its way; the copy, which has one, waits for it on the spot.
    const until = performance.now() + 1500;
    while (flight.pictured && player.picture && !('art' in player.picture.dataset) && performance.now() < until) {
      await new Promise((resolve) => { setTimeout(resolve, 30); });
      if (flight.travel !== travel || air.get(spine) !== flight) return; // it has another goal, or is gone
    }
    player.receive(false);
    leave(flight);
    landed();
  }

  function make(spine, { box, clip }) {
    const el = node('div', 'flyer');
    const lift = node('div', 'flyer__lift');
    const shade = node('div', 'flyer__shadow');
    const cover = node('div', 'flyer__cover');
    lift.append(shade, cover);
    el.append(lift);
    el.dataset.book = spine.id;
    put(el, box);
    paintCover(cover, dressed(spine)); // the picture with its title and author, all the way
    // What the board, the phone or another side of the shelf hides now is not seen on the copy either.
    const cut = `inset(${[0, clip.right, clip.bottom, clip.left].map((part) => `${(part * 100).toFixed(1)}%`).join(' ')})`;
    if (clip.right + clip.bottom + clip.left > 0.005) cover.style.clipPath = cut;
    add(el);
    return { spine, el, lift, shade, cover, box, corner: 3, goal: null, travel: null, whole: 1, pictured: false };
  }

  function clear() {
    for (const { spine, el } of air.values()) { spine.button.classList.remove('is-out'); drop(el); }
    air.clear();
    player.receive(false);
    landed();
  }
  onReducedMotion((reduced) => { if (reduced) clear(); });

  return {
    warm,
    /** fn() when a cover has landed on the phone. */
    onLand(fn) { landed = fn; },
    canLand: () => Boolean(target()),
    carries: (spine) => air.has(spine),

    /** Before anything changes: where the book is seen, and how much of it. */
    start(spine) {
      const flight = air.get(spine);
      if (flight) return { flight };
      const r = spine.cover.getBoundingClientRect();
      if (!r.width || !r.height) return null; // a spine: nothing flies
      const pane = spine.button.parentElement.getBoundingClientRect();
      const part = (px, of) => Math.min(1, Math.max(0, px / of));
      return {
        box: inRoot(r),
        clip: { left: part(pane.left - r.left, r.width), right: part(r.right - pane.right, r.width), bottom: part(r.bottom - pane.bottom, r.height) },
      };
    },

    /**
     * Also before: is there somewhere to land? Then the phone goes on showing the picture it has.
     * The book itself may be below the window (the opening on a very low phone): it then comes up from there.
     */
    hold(start) {
      if (!start || !faceOut() || reducedMotion() || document.hidden) return false;
      const el = target();
      if (!el) return false;
      if (!player.receiving) {
        const held = node('div', 'cover__held');
        held.append(el.querySelector('.cv').cloneNode(true));
        player.receive(true, { held });
      }
      return true;
    },

    /** After hold() and the change of book: to the phone. */
    go(spine, start) {
      let { flight } = start;
      const fresh = !flight;
      if (fresh) {
        flight = make(spine, start);
        air.set(spine, flight);
        flight.pictured = 'art' in spine.cover.dataset;
      }
      flight.goal = 'phone';
      flight.el.style.zIndex = 1;
      const to = place(flight) ?? flight.box;
      if (!fresh) descend(flight, aim(flight, to));
      else {
        flight.whole = Math.max(1, between(flight.box, to));
        aim(flight, to, FLIGHT);
        flight.lift.animate([
          { transform: 'none', easing: EASE_OUT },
          { transform: 'translateY(-9%)', offset: 0.3, easing: 'cubic-bezier(0.45, 0, 0.2, 1)' },
          { transform: 'none' },
        ], { duration: FLIGHT, fill: 'both' });
        flight.shade.animate([{ opacity: 0 }, { opacity: 1, offset: 0.25 }, { opacity: 0 }], { duration: FLIGHT, fill: 'both' });
        const { clipPath } = flight.cover.style;
        if (clipPath) {
          flight.cover.style.clipPath = '';
          flight.cover.animate([{ clipPath }, { clipPath: 'inset(0% 0% 0% 0%)' }], { duration: 240, easing: EASE_OUT });
        }
      }
      frame ||= requestAnimationFrame(follow);
    },

    /** Another book was pressed, or chosen elsewhere: this one turns round and goes to its place on the shelf. */
    back(spine) {
      const flight = air.get(spine);
      flight.goal = 'shelf';
      flight.el.style.zIndex = '';
      const to = place(flight);
      if (!to) { leave(flight); return; }
      spine.button.classList.add('is-out'); // its place is open until it is there
      descend(flight, aim(flight, to));
    },

    /** Nowhere to land: the book fades where it is seen. */
    vanish(spine, start) {
      if (!start || reducedMotion() || !faceOut()) return;
      if (start.flight) leave(start.flight); else dissolve(make(spine, start).el);
    },

    /** All of it done at once. */
    clear,
  };
}

/* ---------- the opening ---------- */

/** The cover has mostly gone. In a tall window it ends well above the window's edge, so its own height counts there. */
const quiet = (ctx) => { const { bottom, height } = ctx.root.getBoundingClientRect(); return bottom <= Math.min(innerHeight, height) * 0.6; };
/** Only a first visit and not the same page in another language, and only for someone who is looking at the cover and has not touched anything yet. */
const mayOpen = (ctx) => !returning && !turned && !ctx.reducedMotion() && !touched && !document.hidden && location.hash.length <= 1 && !quiet(ctx);

/** The shelf rises and the book flies to the phone, where it waits, paused. Resolves when that is done or the visitor is quicker. */
async function open(ctx, { player, shelf }) {
  const control = new AbortController();
  const { signal } = control;
  function stop(event) {
    if (signal.aborted) return;
    control.abort();
    const done = () => shelf.send(); // a flight that has begun goes on; one that has not begins now
    shelf.hurry();
    // A finger on a book: the row closes after the press, so the book does not slide from under it. The press itself may do it.
    if (event?.target instanceof Element && event.type !== 'wheel' && event.type !== 'keydown' && shelf.el.contains(event.target)) {
      const later = () => { removeEventListener('pointerup', later, true); removeEventListener('pointercancel', later, true); setTimeout(done, 350); };
      addEventListener('pointerup', later, true);
      addEventListener('pointercancel', later, true);
    } else done();
  }
  const press = (event) => { if (event.isTrusted) stop(event); };
  const away = () => { if (document.hidden || quiet(ctx)) stop(); };
  for (const type of PRESSES) addEventListener(type, press, { capture: true, passive: true, signal });
  addEventListener('scroll', away, { passive: true, signal });
  document.addEventListener('visibilitychange', away, { signal });
  ctx.onReducedMotion((reduced) => { if (reduced) stop(); });

  const off = player.onChange(() => stop()); // another size, another phone

  shelf.hide();
  requestAnimationFrame(() => { if (!signal.aborted) shelf.wave(); });
  const pause = (ms) => new Promise((resolve) => {
    setTimeout(resolve, ms);
    signal.addEventListener('abort', resolve, { once: true });
  });
  if (faceOut()) {
    await pause(FLY_AT);
    if (!signal.aborted) { shelf.send(); await pause(FLIGHT); }
  } else await pause(STANDS);
  off();
  control.abort();
}
