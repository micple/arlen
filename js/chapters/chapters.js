/** Chapter 5: the chapter list and bookmarks, with the visitor's own bookmarks kept beside the phone. */
import { EDITION } from '../app/edition.js';
import { createPhone, engine, setText, timeLabel } from '../app/index.js';
import { animate, spring } from '../../vendor/motion.js';
import { isRestoring } from '../app/rehearsal.js';
import { phoneReset } from './place.js';

/** A moment worth keeping in each demo book: chapter number and a name. Others get MOMENT. */
const MOMENTS = {
  'treasure-island': [15, 'Ben Gunn appears', 'Pojawia się Ben Gunn'],
  'pride-and-prejudice': [34, 'Darcy proposes', 'Oświadczyny Darcy’ego'],
  'hound-of-the-baskervilles': [14, 'The hound in the fog', 'Pies we mgle'],
  frankenstein: [9, 'The creature wakes', 'Stwór się budzi'],
  'alice-in-wonderland': [7, 'The Mad Hatter’s tea', 'Herbatka u Kapelusznika'],
  'the-wind-in-the-willows': [5, 'Mole finds his old home', 'Kret odnajduje swój dom'],
  'around-the-world-in-eighty-days': [11, 'Fogg buys an elephant', 'Fogg kupuje słonia'],
  'the-war-of-the-worlds': [4, 'The cylinder opens', 'Cylinder się otwiera'],
  'the-time-machine': [6, 'The Morlocks', 'Morlokowie'],
  'dr-jekyll-and-mr-hyde': [2, 'Mr. Utterson meets Mr. Hyde', 'Utterson spotyka pana Hyde’a'],
  'a-christmas-carol': [1, 'Marley’s ghost comes', 'Przychodzi duch Marleya'],
  'the-call-of-the-wild': [1, 'Buck is taken north', 'Buck trafia na Północ'],
  'italiano-1': [3, 'How to order a coffee', 'Jak zamówić kawę'],
  'italiano-2': [3, 'Booking a table', 'Rezerwacja stolika'],
  'kettle-and-compass': [3, 'The recipe for the tea', 'Przepis na herbatę'],
  'the-lantern-hour': [4, 'The knock at the door', 'Pukanie do drzwi'],
};
/** The same for the Polish books, by the place each has (books.pl.js). Znachor is not here: its chapters have only numbers. */
const POLISH = {
  'treasure-island': [15, 'Pojawia się Ben Gunn'], 'hound-of-the-baskervilles': [15, 'Pies we mgle'], frankenstein: [2, 'Życzenie Doriana'],
  'alice-in-wonderland': [7, 'Herbatka u Kapelusznika'], 'the-wind-in-the-willows': [6, 'Kret odnajduje swój dom'], 'around-the-world-in-eighty-days': [11, 'Zwiedzanie Nautilusa'],
  'the-war-of-the-worlds': [2, 'Pokaz karburatora'], 'the-time-machine': [6, 'Morlokowie'], 'dr-jekyll-and-mr-hyde': [2, 'Utterson spotyka pana Hyde’a'],
  'a-christmas-carol': [1, 'Przychodzi duch Marleya'], 'the-call-of-the-wild': [2, 'Watson poznaje Holmesa'], 'pride-and-prejudice': null,
};
const MOMENT = [0, 'Listen to this again', 'Posłuchać jeszcze raz'];

function pickMoment({ bookId, chapterIndex, chapterCount }) {
  const own = EDITION === 'pl' && POLISH[bookId] !== undefined ? POLISH[bookId] && [POLISH[bookId][0], POLISH[bookId][1], POLISH[bookId][1]] : MOMENTS[bookId];
  const [chapter, en, pl] = own ?? MOMENT;
  if (chapter && chapter !== chapterIndex + 1) return { chapter, name: { en, pl } };
  const at = chapterIndex + 1;
  return { chapter: at + 3 <= chapterCount ? at + 3 : Math.max(1, at - 3), name: { en: MOMENT[1], pl: MOMENT[2] } };
}

export default function mount(ctx) {
  const { t, stage, root } = ctx;

  const holder = document.createElement('div');
  holder.className = 'stage-phone';
  stage.append(holder);
  const phone = createPhone(holder, { fit: 'height', fitMargin: 112 });

  const marks = createMarks(ctx);
  // Under the words where they stand beside the phone, otherwise under the phone.
  const wide = matchMedia('(min-width: 700px)');
  const placeMarks = () => (wide.matches ? root.querySelector('.chapter__text') : stage).append(marks);
  placeMarks();
  wide.addEventListener('change', placeMarks);

  const tidy = phoneReset(phone);
  ctx.showcase({
    watch: [marks],
    async run(signal, { caption }) {
      const s = phone.script(signal);
      try {
        tidy.begin();
        engine.setTimeScale(1);
        engine.pause();
        const { chapter, name } = pickMoment(engine.state);
        await s.wait(300);
        await s.tap('chapters');
        caption({ en: 'You pick a chapter from the list.', pl: 'Wybierasz rozdział ze spisu.' });
        await s.wait(900);
        await s.tap(`[data-chapter="${chapter}"]`);
        await s.wait(1100);
        await s.tap('done');
        caption({ en: 'You are there.', pl: 'Jesteś na miejscu.' });
        await s.wait(700);
        // Never on top of a bookmark the visitor already has at this second.
        const taken = () => engine.state.bookmarks.some((b) => Math.floor(b.position) === Math.floor(engine.state.position));
        for (let i = 0; i < 20 && taken(); i++) await s.tap('skip-forward');
        const before = new Set(engine.state.bookmarks.map((b) => b.id));
        await s.tap('bookmark');
        caption({ en: 'One tap saves the moment.', pl: 'Jedno dotknięcie i jest zakładka.' });
        const mine = engine.state.bookmarks.find((b) => !before.has(b.id));
        await s.wait(2000);
        await s.tap('more');
        await s.tap('menu-bookmarks');
        await s.wait(700);
        if (mine) {
          await s.tap(`[data-bookmark="${mine.id}"] [data-act="bookmark-rename"]`);
          caption({ en: 'You can give it a name.', pl: 'Możesz ją nazwać.' });
          await s.type('bookmark-name', t(name).replaceAll('\u00a0', ' '));
          await s.tap('bookmark-save');
          await s.wait(1100);
        }
        await s.tap('close');
        await s.wait(1800);
      } finally {
        s.done();
      }
    },
    reset: tidy.reset,
  });

  root.classList.add('is-ready');
}

const RIBBON = '<span class="marks__ribbon" aria-hidden="true"><svg width="12" height="60" viewBox="0 0 12 60"><path d="M0 0h12v60l-6-5-6 5z" fill="currentColor"/></svg></span>';

/** The visitor's bookmarks of the current book, by position: a ribbon, a time, a name. */
function createMarks({ t, onLang, reducedMotion }) {
  const box = document.createElement('div');
  box.className = 'marks';
  box.innerHTML = '<h3 class="marks__title" tabindex="-1"></h3><ul class="marks__list"></ul><p class="marks__empty"></p>';
  const [title, list, empty] = box.children;
  const rows = new Map(); // id → { el, mark }
  let shown = null;
  let shownBook = null;

  function drawRow({ el, mark }) {
    const [, time, name] = el.firstElementChild.children;
    setText(time, timeLabel(mark.position));
    setText(name, mark.label ?? t({ en: 'no name yet', pl: 'jeszcze bez nazwy' }));
    name.toggleAttribute('data-unnamed', !mark.label);
    name.title = mark.label ?? ''; // a long name is cut to one line
  }
  function makeRow(mark) {
    const el = document.createElement('li');
    el.className = 'marks__row';
    el.innerHTML = `<button type="button">${RIBBON}<span class="marks__time clock"></span> <span class="marks__name"></span></button>`;
    el.firstElementChild.addEventListener('click', () => engine.gotoBookmark(mark.id));
    return { el, mark };
  }

  /** The row makes room at once; the others slide from where they are to where they belong. */
  function draw(state) {
    if (state.bookmarks === shown && state.bookId === shownBook) return;
    const sameBook = state.bookId === shownBook;
    const move = sameBook && !reducedMotion() && !isRestoring(); // after a showcase the list is simply as it was
    const old = move ? new Map([...rows].map(([id, row]) => [id, row.el.getBoundingClientRect().top + list.scrollTop])) : null;
    shown = state.bookmarks;
    shownBook = state.bookId;

    const keep = new Set(shown.map((b) => b.id));
    for (const [id, row] of rows) {
      if (keep.has(id)) continue;
      const hadFocus = row.el.contains(document.activeElement);
      const next = row.el.nextElementSibling ?? row.el.previousElementSibling;
      row.el.remove();
      rows.delete(id);
      if (hadFocus && next) next.querySelector('button').focus({ preventScroll: true });
      else if (hadFocus) title.focus(); // after the last one, the list's own name: it is beside it at every window size
    }
    const added = [];
    shown.forEach((mark, i) => {
      let row = rows.get(mark.id);
      if (!row) {
        row = makeRow(mark);
        rows.set(mark.id, row);
        added.push(row);
      }
      row.mark = mark;
      drawRow(row);
      if (list.children[i] !== row.el) list.insertBefore(row.el, list.children[i] ?? null);
    });
    empty.hidden = shown.length > 0;
    list.hidden = shown.length === 0;
    if (!sameBook) return;

    if (added.length === 1) {
      const { offsetTop, offsetHeight } = added[0].el;
      if (offsetTop < list.scrollTop || offsetTop + offsetHeight > list.scrollTop + list.clientHeight) list.scrollTop = offsetTop - offsetHeight;
    }
    if (!move) return;
    for (const [id, top] of old) {
      const row = rows.get(id);
      if (!row) continue;
      row.run?.stop();
      row.el.style.transform = '';
      const by = top - (row.el.getBoundingClientRect().top + list.scrollTop);
      if (Math.abs(by) > 0.5) row.run = animate(row.el, { y: [by, 0] }, { type: spring, visualDuration: 0.3, bounce: 0 });
    }
    // The site's second and last bounce: the ribbon drops out of the rule above it.
    for (const { el } of added) {
      const button = el.firstElementChild;
      animate(button.querySelector('svg'), { y: [-34, 0] }, { type: spring, visualDuration: 0.3, bounce: 0.2 });
      for (const word of [...button.children].slice(1)) animate(word, { opacity: [0, 1] }, { duration: 0.24, ease: [0.23, 1, 0.32, 1] });
    }
  }
  function drawTitle() {
    title.textContent = t({ en: 'Your bookmarks', pl: 'Twoje zakładki' });
    empty.textContent = t({ en: 'Your bookmarks will show here. Add the first one on the phone’s player.', pl: 'Tu zobaczysz swoje zakładki. Pierwszą dodasz w odtwarzaczu na telefonie.' });
  }

  drawTitle();
  draw(engine.state);
  engine.subscribe(draw);
  onLang(() => { drawTitle(); for (const row of rows.values()) drawRow(row); });
  return box;
}
