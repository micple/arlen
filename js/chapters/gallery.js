/**
 * Chapter 9, "A beautiful cover for every book": the page of one book on the phone, and beside it eight of the app's 104 designs,
 * each with that book's title and author on it. Pressing one is the same choice as "Change cover" in the app
 * (js/app/covers/store.js), so every phone, the dock and the library show it at once.
 */
import { covers, createPhone, design, engine, paintCover, setAttr, setText } from '../app/index.js';
import { inEdition } from '../app/edition.js';
import { library, NO_FILTERS } from '../app/library/store.js';

const BOOK = 'the-war-of-the-worlds'; // in Polish Fabryka Absolutu. It stands in the first row of its shelf, "Just added"
const PICKS = inEdition({ // the first is the one it gets by itself
  en: ['SF07', 'SF01', 'SE01', 'HO02', 'FA05', 'SF03', 'LP07', 'UN12'],
  pl: ['UN12', 'SF01', 'SE01', 'HO02', 'FA05', 'SF03', 'LP07', 'SF07'],
});
const ALONE = new Set(['player', 'library', 'whatnext', 'stats', 'profile']); // screens that open without being told a book

const TEXT = {
  group: { en: 'Covers for this book', pl: 'Okładki dla tej książki' },
  hint: { en: 'Pick a cover and see it on the phone.', pl: 'Wybierz okładkę i zobacz ją w telefonie.' },
  automatic: { en: ', chosen by Arlen', pl: ', wybór Arlena' },
  picture: { en: 'Your own picture', pl: 'Własne zdjęcie' },
};
const SAY = {
  start: { en: 'Arlen chose this cover.', pl: 'Tę okładkę dobrał Arlen.' },
  all: { en: 'All 104 designs are under “Gallery”.', pl: 'W „Galerii” są wszystkie 104 wzory.' },
  pick: { en: 'You pick another and try it on.', pl: 'Wybierasz inną i od razu ją przymierzasz.' },
  save: { en: 'Save, and the book wears it.', pl: 'Zapisujesz i książka ma nową okładkę.' },
  shelf: { en: 'In the library too. The files stay as they were.', pl: 'W bibliotece też. Pliki zostają bez zmian.' },
};

export default function mount(ctx) {
  const { root, stage, slot, t, lang } = ctx;
  const holder = document.createElement('div');
  holder.className = 'stage-phone';
  stage.replaceChildren(holder);
  const phone = createPhone(holder, { screen: 'book', screenOptions: { bookId: BOOK, from: 'library' }, fit: 'height', fitMargin: 112 });

  const view = (selector) => phone.el.querySelector(`.ap-view:not([inert]) ${selector}`);
  const calm = () => (ctx.reducedMotion() ? 'instant' : 'smooth');
  /** The page of this book, from its top. Another book's page has the same name, so the way there leads through the library. */
  function showBook() {
    phone.closeSheet();
    if (phone.screen === 'book' && view('.ap-bd')?.dataset.book === BOOK) { view('.ap-bd').scrollTo({ top: 0, behavior: calm() }); return; }
    if (phone.screen !== 'library') phone.show('library');
    phone.show('book', { bookId: BOOK, from: 'library' });
  }
  /** Is this book's cover in sight on the library's screen? */
  function onShelf() {
    if (phone.screen !== 'library' || phone.sheet) return false;
    const list = view('.lib-scroll')?.getBoundingClientRect();
    return Boolean(list) && [...phone.el.querySelectorAll(`.ap-view:not([inert]) [data-book="${BOOK}"]`)].some((el) => {
      const { top, bottom, height } = el.getBoundingClientRect();
      return height > 0 && top >= list.top - 8 && bottom <= list.bottom + height / 3;
    });
  }

  /* ---- the row of designs ---- */

  const box = document.createElement('div');
  box.className = 'covers-row';
  box.innerHTML = `<p class="covers-row__hint"></p><div class="covers-row__list" role="group">${PICKS.map(() => '<button type="button" class="covers-row__pick"><span class="covers-row__slot" aria-hidden="true"></span><span class="visually-hidden"></span></button>').join('')}</div><p class="covers-row__name" aria-hidden="true"></p>`;
  const [hint, list, name] = box.children;
  const picks = PICKS.map((id, i) => ({ id, button: list.children[i], slot: list.children[i].firstElementChild, label: list.children[i].lastElementChild }));
  const book = () => engine.state.books.find((b) => b.id === BOOK);

  for (const { id, button } of picks) {
    button.addEventListener('click', () => {
      covers.choose(BOOK, covers.automatic(book()).design === id ? null : { design: id });
      if (!onShelf()) showBook();
      meet();
    });
  }
  /** In one column the phone is further down: the page moves only as far as the cover needs, and the row stays in sight. */
  function meet() {
    const cover = (view('.ap-bd [data-cover]') ?? view(`[data-book="${BOOK}"]`))?.getBoundingClientRect();
    if (!cover) return;
    const by = Math.min(cover.bottom - (innerHeight - 104), box.getBoundingClientRect().top - 16);
    if (by > 8) scrollBy({ top: by, behavior: calm() });
  }

  function draw() {
    const now = covers.of(book()).design ?? null;
    for (const { id, button } of picks) setAttr(button, 'aria-pressed', String(id === now));
    setText(name, now ? design(now).name[lang()] : t(TEXT.picture));
  }
  let printed = '';
  function drawBook() { // the visitor may have edited the title or the author
    const { title, author } = book();
    if (printed === `${title}|${author}`) return;
    printed = `${title}|${author}`;
    for (const { id, slot: el } of picks) paintCover(el, { id: BOOK, title, author }, { look: { design: id } });
  }
  function drawText() {
    setText(hint, t(TEXT.hint));
    list.setAttribute('aria-label', t(TEXT.group));
    const own = covers.automatic(book()).design;
    for (const { id, label } of picks) setText(label, design(id).name[lang()] + (id === own ? t(TEXT.automatic) : ''));
    draw();
  }
  slot('designs').append(box);
  drawBook();
  drawText();
  ctx.onLang(drawText);
  covers.subscribe(draw);
  engine.subscribe((s, p) => { if (s.books !== p.books) drawBook(); });

  /* ---- showcase ---- */

  let was = null; // the screen the visitor had
  ctx.showcase({
    watch: [box],
    view: phone.el,
    async run(signal, { caption }) {
      was = phone.screen;
      const s = phone.script(signal);
      try {
        // A shelf or a folder the visitor changed is as at first for as long as this runs.
        library.set({ shelves: null, folders: true, removing: null, detached: null, leaving: null, shelfId: 'scifi', layout: 'grid', ...NO_FILTERS, activeViews: {}, scan: null, checked: false, notice: null });
        const now = covers.of(book()).design;
        const pick = ['SF03', 'SF01'].find((id) => id !== now);
        showBook();
        caption(SAY.start);
        await s.wait(2000);
        await s.tap('edit-cover');
        await s.wait(700);
        await s.tap('cover-tab-gallery');
        caption(SAY.all);
        await s.wait(1300);
        await glide(`cover-tile-${pick}`, s);
        await s.tap(`cover-tile-${pick}`);
        caption(SAY.pick);
        await s.wait(1700);
        await s.tap('save-cover');
        caption(SAY.save);
        await s.wait(1900);
        await s.tap('back');
        await s.wait(300);
        const tile = view(`[data-book="${BOOK}"]`);
        if (tile && !onShelf()) tile.scrollIntoView({ block: 'nearest', behavior: 'instant' });
        caption(SAY.shelf);
        await s.wait(3000);
      } finally { s.done(); }
    },
    reset() {
      if (!was) return;
      const screen = was;
      was = null;
      phone.closeSheet();
      if (ALONE.has(screen)) phone.show(screen); else showBook();
    },
  });

  /** The gallery is long: its list goes down to the design before the finger does. */
  async function glide(act, s) {
    await s.until(() => view(`[data-act="${act}"]`));
    const tile = view(`[data-act="${act}"]`);
    const scroller = tile.closest('[data-scroll]');
    const top = scroller.scrollTop + (tile.getBoundingClientRect().top - scroller.getBoundingClientRect().top) / phone.scale - (scroller.clientHeight - tile.offsetHeight) / 2;
    scroller.scrollTo({ top, behavior: calm() });
    for (let last = NaN, n = 0; last !== scroller.scrollTop && n < 20; n++) { last = scroller.scrollTop; await s.wait(120); }
  }

  root.classList.add('is-ready');
}
