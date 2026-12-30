/**
 * Chapter 2, "Choose a folder, Arlen does the rest". Left: what is in the folder. Right: the app on its first day, without any books.
 * Importing the folder, by hand or in the showcase, turns the files into books: copies of the file names travel into the
 * covers and land on the app's own tiles. The files themselves stay listed.
 */
import { EDITION, inEdition } from '../app/edition.js';
import { BOOKS, createPhone, engine } from '../app/index.js';
import { AUDIOBOOKS, SHELF_FOLDER } from '../app/library/folders.js';
import { cover } from '../app/library/parts.js';
import { emptyLibrary } from '../app/library/store.js';
import '../app/screens/welcome.js';
import '../app/screens/library.js';

const STORY = 600; // --dur-story
const EASE = 'cubic-bezier(0.77, 0, 0.175, 1)'; // --ease-in-out
const LAND = 200; // an interrupted cover's way home
const EASE_OUT = 'cubic-bezier(0.23, 1, 0.32, 1)'; // --ease-out
const SPREAD = 260; // the last of the many files leaves this much after the first; most of them travel with the cover

/** The files keep the names they came with; what the app shows is read from the engine. */
const book = (id) => BOOKS.find((b) => b.id === id);
const parts = book('the-war-of-the-worlds'); // in Polish Fabryka Absolutu
const AFTER = [170, 260, 330, 380]; // ms: when each cover sets off, in the order in which they stand in the app

const FOLDER = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" aria-hidden="true"><path d="M3 7a2 2 0 0 1 2-2h5l2 2h7a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/></svg>';
const file = (id, ext) => `<li class="files__line" data-found="${id}"><span class="files__name" data-file="${id}" lang="${book(id).lang}">${book(id).title}<i>.${ext}</i></span><span class="files__is" data-one></span></li>`;

const own = ` lang="${EDITION}"`; // folder names are the owner's own words
/** The two folders inside, by the id of their shelves, with the books they hold besides the one of many files. */
const [ONE, TWO] = inEdition({
  en: [['adventure', 'around-the-world-in-eighty-days', 'the-call-of-the-wild'], ['scifi', 'frankenstein']],
  pl: [['adventure', 'around-the-world-in-eighty-days', 'treasure-island'], ['scifi', 'the-time-machine']],
});

export default function mount(ctx) {
  const { stage, t } = ctx;
  stage.classList.add('folder');
  stage.innerHTML = `
<div class="files" data-state="idle">
  <ul data-label>
    <li><span class="files__folder is-root"${own}>${FOLDER}${AUDIOBOOKS}</span>
      <ul>
        <li><span class="files__folder"${own}>${FOLDER}${SHELF_FOLDER[ONE[0]]}</span>
          <ul>${file(ONE[1], 'm4a')}
            ${file(ONE[2], 'm4b')}</ul></li>
        <li><span class="files__folder"${own}>${FOLDER}${SHELF_FOLDER[TWO[0]]}</span>
          <ul>${file(TWO[1], 'm4b')}
            <li data-found="${parts.id}"><span class="files__line"><span class="files__folder"${own}>${FOLDER}${parts.title}</span><span class="files__is"><span class="files__many" data-many></span><span data-one></span></span></span>
            <p class="visually-hidden" data-range></p>
            <div class="files__parts" aria-hidden="true">${parts.fileNames.map((name) => `<span data-file="${parts.id}"><span class="files__stem">${name.slice(0, -2)}</span>${name.slice(-2)}<i>.mp3</i></span>`).join('')}</div>
            <p class="files__more" aria-hidden="true" data-more></p></li></ul></li>
      </ul></li>
  </ul>
</div>
<div class="stage-phone folder__phone"></div>
<div class="folder__again"><button type="button" class="button button--quiet" data-again></button></div>
<div class="folder__flight" aria-hidden="true"></div>`;
  const files = stage.querySelector('.files');
  const sky = stage.querySelector('.folder__flight');
  const again = stage.querySelector('[data-again]');

  const count = parts.fileCount; // 27 in English, 30 in Polish
  const write = () => {
    const each = (selector, text) => { for (const el of stage.querySelectorAll(selector)) el.textContent = t(text); };
    files.firstElementChild.setAttribute('aria-label', t({ en: 'What is in the folder', pl: 'Zawartość folderu' }));
    each('[data-one]', { en: 'one book', pl: 'jedna książka' });
    each('[data-many]', { en: `${count} files,\u00a0`, pl: `${count} plików,\u00a0` });
    const [first, last] = [parts.fileNames[0], parts.fileNames.at(-1)].map((name) => `<span${own}>${name}.mp3</span>`);
    stage.querySelector('[data-range]').innerHTML = t({ en: `${count} files, from ${first} to ${last}`, pl: `${count} plików, od ${first} do ${last}` });
    each('[data-more]', { en: `and ${count - 3} more files`, pl: `i jeszcze ${count - 3} ${new Intl.PluralRules('pl').select(count - 3) === 'few' ? 'pliki' : 'plików'}` });
    again.innerHTML = `<span>${t({ en: 'Start again<span class="folder__more"> with an empty library</span>', pl: 'Zacznij od nowa<span class="folder__more">, z pustą biblioteką</span>' })}</span>`; // one box: the button is a flex container
  };
  write();
  ctx.onLang(write);

  /* This phone has a library of its own, on its first day. A book found here is new here, wherever the visitor is in it elsewhere. */
  const lib = emptyLibrary();
  const phone = createPhone(stage.querySelector('.stage-phone'), { theme: 'follow', fit: 'height', fitMargin: 112, screen: 'welcome', library: lib });

  /* ---- the files become books ---- */

  /** Off the page for good. A paused animation would keep the element in memory, so every one is ended first. */
  function drop(el) {
    for (const run of el.getAnimations()) run.cancel();
    el.remove();
  }

  let air = []; // covers on their way: [{ el, slot }]; the app's own cover in `slot` waits for its copy
  let copies = []; // and the names that travel with them
  let landed = () => {};
  const flying = () => air.length > 0;
  /** What the listing says about each file: read by the app, on its way, or left where it is because it lies outside the chosen folder. */
  function mark() {
    const { pending } = lib.state;
    const here = [...lib.allShelves()[0].bookIds, ...pending];
    files.dataset.state = !here.length ? 'idle' : pending.length || flying() ? 'gathering' : 'found';
    for (const el of files.querySelectorAll('[data-found]')) el.toggleAttribute('data-left', here.length > 0 && !here.includes(el.dataset.found));
    again.toggleAttribute('data-on', lib.state.folders || phone.screen === 'empty');
  }
  function land(one) {
    if (!air.includes(one)) return;
    air = air.filter((other) => other !== one);
    one.slot.style.opacity = '';
    drop(one.el);
    if (!flying()) { mark(); landed(); }
  }
  /** Where the app's own cover stands, and how much of it the tab bar hides. */
  function placeOf(slot, origin) {
    const r = slot.getBoundingClientRect();
    const floor = slot.closest('[data-scroll]').getBoundingClientRect().bottom;
    const k = phone.scale;
    return { x: r.left - origin.left, y: r.top - origin.top, w: r.width, h: r.height, k, cut: Math.max(0, (r.bottom - floor) / k), seen: r.top < floor };
  }
  const standing = ({ x, y, k, cut }) => ({ transform: `translate(${x}px, ${y}px) scale(${k})`, opacity: 1, clipPath: `inset(0 0 ${cut}px 0)` });

  function gather(ids) {
    vanish();
    if (ctx.reducedMotion() || phone.screen !== 'library' || phone.sheet || !phone.visible) return;
    const origin = sky.getBoundingClientRect();
    // Read every position first, then write: one layout for the whole wave.
    const names = [...files.querySelectorAll('[data-file]')].filter((el) => el.offsetParent).map((el) => ({ el, r: el.getBoundingClientRect() }));
    const jobs = ids.map((id) => ({ id, slot: phone.el.querySelector(`.lib-tile[data-book="${id}"] .lib-cover`), from: names.filter((n) => n.el.dataset.file === id) }))
      .filter(({ slot, from }) => slot && from.length).map((job) => ({ ...job, place: placeOf(job.slot, origin) })).filter(({ place }) => place.seen);
    jobs.forEach(({ id, slot, from, place }, index) => {
      const after = AFTER[Math.min(index, AFTER.length - 1)];
      const cx = place.x + place.w / 2;
      const cy = place.y + place.h / 2;
      const box = {
        x: (Math.min(...from.map((n) => n.r.left)) + Math.max(...from.map((n) => n.r.right))) / 2 - origin.left,
        y: (Math.min(...from.map((n) => n.r.top)) + Math.max(...from.map((n) => n.r.bottom))) / 2 - origin.top,
      };
      const el = cover(engine.book(id));
      el.style.width = `${place.w / place.k}px`;
      el.style.height = `${place.h / place.k}px`;
      const small = from.length > 1 ? 0.6 : 0.3;
      const one = { el, slot };
      air.push(one);
      slot.style.opacity = '0';
      sky.append(el);
      el.animate([
        { transform: `translate(${box.x - (place.w * small) / 2}px, ${box.y - (place.h * small) / 2}px) scale(${place.k * small})`, opacity: 0, clipPath: 'inset(0 0 0 0)' },
        { opacity: 1, clipPath: 'inset(0 0 0 0)', offset: 0.5 },
        standing(place),
      ], { duration: STORY, delay: after, easing: EASE, fill: 'both' }).onfinish = () => land(one);

      from.forEach(({ el: name, r }, i) => {
        const copy = document.createElement('span');
        copy.className = 'folder__copy';
        copy.lang = name.closest('[lang]').lang;
        copy.append(...[...name.childNodes].map((node) => node.cloneNode(true)));
        copy.classList.toggle('is-part', from.length > 1);
        // Later files follow closer and closer together: a wave, not a metronome.
        const wait = from.length > 1 ? SPREAD * (1 - (1 - i / (from.length - 1)) ** 2) : after; // a single name turns into its cover on the way
        copies.push(copy);
        sky.insertBefore(copy, sky.firstChild);
        copy.animate([
          { transform: `translate(${r.left - origin.left}px, ${r.top - origin.top}px)`, opacity: 1 },
          { opacity: 1, offset: 0.55 },
          { transform: `translate(${cx - r.width * 0.25}px, ${cy - r.height * 0.25}px) scale(.5)`, opacity: 0 },
        ], { duration: STORY, delay: wait, easing: EASE, fill: 'both' }).onfinish = () => { copies = copies.filter((other) => other !== copy); drop(copy); };
      });
    });
  }

  /** The visitor uses the phone while covers are in the air: each goes the rest of its way at once, from where it is seen. */
  function settle() {
    if (!flying()) return;
    const origin = sky.getBoundingClientRect();
    // Where everything is at this moment, read before anything changes.
    const caught = air.map((one) => {
      const { transform, opacity, clipPath } = getComputedStyle(one.el);
      return { one, now: { transform, opacity, clipPath }, end: standing(placeOf(one.slot, origin)) };
    });
    const names = copies.map((el) => [el, getComputedStyle(el).opacity]);
    copies = [];
    for (const [el, opacity] of names) {
      for (const run of el.getAnimations()) run.pause();
      el.animate([{ opacity }, { opacity: 0 }], { duration: 150, easing: EASE_OUT, fill: 'forwards' }).onfinish = () => drop(el);
    }
    for (const { one, now, end } of caught) {
      // One that had hardly set out has no way to finish: it appears in its place.
      const start = Number(now.opacity) < 0.15 ? { ...end, opacity: now.opacity } : now;
      for (const run of one.el.getAnimations()) run.cancel();
      one.el.animate([start, end], { duration: LAND, easing: EASE_OUT, fill: 'both' }).onfinish = () => land(one);
    }
  }
  /** The books are gone from the screen, so what is still in the air fades where it is. */
  function vanish() {
    for (const { slot } of air) slot.style.opacity = '';
    air = [];
    copies = [];
    const left = [...sky.children].filter((el) => !el.classList.contains('folder__rest'));
    if (left.length) {
      const rest = document.createElement('div');
      rest.className = 'folder__rest';
      const looks = left.map((el) => { const { transform, opacity, clipPath } = getComputedStyle(el); return { transform, opacity, clipPath }; });
      left.forEach((el, i) => {
        for (const run of el.getAnimations()) run.cancel();
        Object.assign(el.style, looks[i]);
        rest.append(el);
      });
      sky.append(rest);
      rest.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 150, easing: EASE_OUT, fill: 'forwards' }).onfinish = () => drop(rest);
      mark();
      landed();
    }
  }

  let known = []; // the books this library had when it was last looked at
  let quiet = false; // it is put back, or begins again: nothing travels
  lib.subscribe(() => {
    const now = lib.allShelves()[0].bookIds;
    const fresh = quiet ? [] : now.filter((id) => !known.includes(id));
    known = now;
    mark();
    // The app has drawn its tiles by the end of this task, and nothing has been painted yet.
    queueMicrotask(() => {
      if (fresh.length) { gather(fresh); mark(); } else if (air.some(({ slot }) => !slot.isConnected)) vanish();
    });
  });

  /* ---- from the beginning ---- */

  function begin() {
    vanish();
    quiet = true;
    lib.startOver();
    quiet = false;
    phone.closeSheet();
    phone.show('welcome', { library: lib, force: true });
    mark();
  }
  again.addEventListener('click', () => {
    begin();
    phone.el.querySelector('[data-act="tour-primary"]')?.focus({ preventScroll: true }); // the button that had it is gone
  });

  // Touching, scrolling or resizing the phone while covers are in the air lands them at once.
  phone.on('userinput', settle);
  phone.on('screen', ({ name }) => { if (name !== 'library') vanish(); mark(); });
  phone.on('sheet', ({ open }) => { if (open) settle(); });
  phone.el.addEventListener('wheel', settle, { passive: true });
  addEventListener('resize', settle);
  ctx.onLang(vanish);
  mark();

  /* The phone as it was before a run. Its library belongs to this chapter alone, so no store puts it back. */
  let before = null;
  ctx.showcase({
    async run(signal, { caption }) {
      const s = phone.script(signal);
      before = { state: lib.snapshot(), screen: phone.screen };
      signal.addEventListener('abort', settle, { once: true });
      try {
        begin();
        caption({ en: 'Arlen starts with one question.', pl: 'Arlen zaczyna od jednego pytania.' });
        await s.wait(1300);
        await s.tap('tour-primary');
        caption({ en: 'It shows you how to pick a folder.', pl: 'Arlen pokazuje, jak wybrać folder.' });
        await s.wait(2800);
        await s.tap('choose-folder');
        caption({ en: 'Android asks which folder Arlen may read.', pl: 'Android pyta, do którego folderu Arlen może zaglądać.' });
        await s.wait(600);
        await s.tap(`folder-${AUDIOBOOKS.toLowerCase()}`);
        await s.wait(700);
        await s.tap('use-folder');
        await s.wait(700);
        await s.tap('picker-allow');
        await s.until(() => phone.el.querySelector('[data-act="import-confirm"]'), { timeout: 5000 });
        caption({ en: 'Subfolders inside. Each one gets its own shelf.', pl: 'W środku są podfoldery. Każdy dostanie własną półkę.' });
        await s.wait(2400);
        const down = new Promise((resolve) => { landed = resolve; });
        await s.tap('import-confirm');
        await s.until(() => known.length > 0, { timeout: 5000 });
        if (flying()) await Promise.race([down, s.wait(2000)]);
        caption({ en: `${count} files went in, one book came out.`, pl: `Było ${count} plików, jest jedna książka.` });
        await s.wait(2600);
        await s.tap('shelf');
        caption({ en: 'The shelves are up.', pl: 'Półki już stoją.' });
        await s.wait(2200);
        await s.tap('close-shelves');
        await s.wait(300);
        before = null; // seen to the end: the books stay, with the button that clears them
      } finally {
        landed = () => {};
        s.done();
      }
    },
    reset() {
      if (!before) return;
      const { state, screen } = before;
      before = null;
      vanish();
      quiet = true;
      lib.restore(state);
      quiet = false;
      phone.closeSheet();
      phone.show(state.folders ? 'library' : screen === 'welcome' ? 'welcome' : 'empty', { library: lib, force: true });
      mark();
    },
  });
}
