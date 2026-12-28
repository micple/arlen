/**
 * Chapter 1, "Shelves for all your books". On the page stand the visitor's shelves with their books, one row each;
 * a row puts its shelf on the phone. The phone's own shelf switcher does the same, and each follows the other
 * through the shared library. A shelf made, renamed or deleted on the phone changes the rows too.
 */
import { createPhone, engine, paintCover } from '../app/index.js';
import { ALL, library, NO_FILTERS, shelfName } from '../app/library/store.js';
import '../app/screens/library.js';
import '../app/screens/search.js';
import '../app/sheets/shelf-switcher.js';

const GAP = 6; // between two covers, as in shelves.css
/* How many, in the words the app has for the kind of shelf. */
const KINDS = {
  books: { en: ['book', 'books'], pl: { one: 'książka', few: 'książki', many: 'książek' } },
  courses: { en: ['lesson', 'lessons'], pl: { one: 'lekcja', few: 'lekcje', many: 'lekcji' } },
  shows: { en: ['episode', 'episodes'], pl: { one: 'odcinek', few: 'odcinki', many: 'odcinków' } },
};
const polish = new Intl.PluralRules('pl');
const howMany = (n, kind) => ({ en: `${n} ${KINDS[kind].en[n === 1 ? 0 : 1]}`, pl: `${n} ${KINDS[kind].pl[polish.select(n)]}` });

export default function mount(ctx) {
  const { stage, t } = ctx;

  /* ---- the phone ---- */

  const mountEl = document.createElement('div');
  mountEl.className = 'stage-phone';
  stage.replaceChildren(mountEl);
  const phone = createPhone(mountEl, { theme: 'follow', fit: 'height', fitMargin: 112, screen: 'library', screenOptions: { booksFirst: true } });

  /* ---- the shelves on the page ---- */

  const box = document.createElement('div');
  box.className = 'shelf-rows';
  box.setAttribute('role', 'group');
  ctx.slot('shelf-names').replaceChildren(box);

  const rows = new Map(); // shelf id → its row; kept when the shelf is away, for it may come back
  function rowOf(shelf) {
    let row = rows.get(shelf.id);
    if (!row) {
      const el = document.createElement('button');
      el.type = 'button';
      el.className = 'shelf-row';
      el.dataset.shelf = shelf.id;
      el.innerHTML = '<i class="shelf-row__dot" aria-hidden="true"></i><span class="shelf-row__name"><span class="display"></span> <small></small></span><span class="shelf-row__books" aria-hidden="true"></span>';
      row = { el, name: el.querySelector('.display'), count: el.querySelector('small'), books: el.lastElementChild, ids: null };
      rows.set(shelf.id, row);
      sizes.observe(row.books);
    }
    return row;
  }
  /** True when the row has other covers now: they still have to be fitted. */
  function putBooks(row, ids) {
    const books = ids.map((id) => engine.book(id)); // with the title and the author as the visitor may have changed them
    const now = JSON.stringify(books.map((b) => [b.id, b.title, b.author]));
    if (row.ids === now) return false;
    row.ids = now;
    row.books.replaceChildren(...books.map((book, i) => {
      const el = document.createElement('span');
      el.className = 'shelf-row__book';
      el.style.setProperty('--i', i);
      el.innerHTML = '<b></b>';
      el.firstChild.textContent = book.title.slice(0, 2).toUpperCase(); // on the app's plain covers, as in its small thumbnails
      paintCover(el, book, { size: 's' });
      return el;
    }), Object.assign(document.createElement('span'), { className: 'shelf-row__more' }));
    return true;
  }
  /** Whole covers only: as many as there is room for, then how many more. All rows are measured before any is written, so the page is laid out once. */
  function fit(some) {
    const sized = some.map((row) => { const all = [...row.books.children]; const more = all.pop(); return { all, more, width: row.books.clientWidth, one: all[0]?.offsetWidth }; });
    for (const { all, more, width, one } of sized) {
      if (!all.length || !width) continue;
      const room = Math.floor((width + GAP) / (one + GAP));
      const shown = all.length <= room ? all.length : Math.max(1, room - 1);
      all.forEach((el, i) => el.toggleAttribute('data-out', i >= shown));
      more.textContent = shown < all.length ? `+${all.length - shown}` : '';
    }
  }
  const sizes = new ResizeObserver((entries) => { const targets = new Set(entries.map((e) => e.target)); fit([...rows.values()].filter((row) => targets.has(row.books))); });

  const follow = () => {
    const shelves = library.allShelves().filter((shelf) => !shelf.system && shelf.id !== library.state.removing?.id);
    const now = library.activeShelf().id;
    const list = shelves.map(rowOf);
    box.toggleAttribute('data-all', now === ALL);
    if (list.length !== box.children.length || list.some((row, i) => row.el !== box.children[i])) {
      const had = box.contains(document.activeElement) && document.activeElement;
      box.replaceChildren(...list.map((row) => row.el));
      if (had) (had.isConnected ? had : box.firstElementChild)?.focus({ preventScroll: true });
    }
    const fresh = [];
    shelves.forEach((shelf, i) => {
      const row = list[i];
      const ids = shelf.bookIds.filter((id) => engine.book(id));
      const name = shelfName(phone, shelf);
      const count = t(howMany(ids.length, shelf.kind));
      if (row.name.textContent !== name) row.name.textContent = name;
      if (row.count.textContent !== count) row.count.textContent = count;
      row.el.style.setProperty('--shelf', `var(--app-shelf-${shelf.color})`);
      const pressed = String(shelf.id === now);
      if (row.el.getAttribute('aria-pressed') !== pressed) row.el.setAttribute('aria-pressed', pressed);
      if (putBooks(row, ids)) fresh.push(row);
    });
    fit(fresh);
  };
  const write = () => {
    box.setAttribute('aria-label', t({ en: 'Shelf on the phone', pl: 'Półka w telefonie' }));
    follow();
  };
  write();
  ctx.onLang(write);
  library.subscribe(follow);
  const names = (books) => books.map((b) => `${b.title}|${b.author}`).join();
  let known = engine.state.shelves;
  let named = names(engine.state.books);
  let seen = engine.state.books;
  engine.subscribe(({ shelves, books }) => {
    if (shelves === known && books === seen) return;
    seen = books;
    const now = names(books);
    if (shelves === known && now === named) return;
    known = shelves;
    named = now;
    follow();
  });

  box.addEventListener('click', (event) => {
    const row = event.target.closest('[data-shelf]');
    if (!row) return;
    phone.closeSheet();
    if (phone.screen !== 'library') phone.show('library');
    library.selectShelf(row.dataset.shelf);
  });

  /* ---- the demonstration: a shelf, its books; another kind of shelf; everything together ---- */

  let screen = 'library'; // where the visitor had the phone
  let place = 0; // and how far down its library
  const list = () => phone.el.querySelector('.lib-scroll');
  ctx.showcase({
    watch: [box],
    reset() {
      phone.closeSheet();
      phone.show(['search', 'whatnext', 'stats'].includes(screen) ? screen : 'library');
      list()?.scrollTo({ top: place, behavior: 'instant' });
    },
    async run(signal, { caption }) {
      const s = phone.script(signal);
      screen = phone.screen;
      place = list()?.scrollTop ?? 0;
      const choose = async (id) => { await s.tap('shelf'); await s.wait(500); await s.tap(`shelf-${id}`); };
      try {
        phone.closeSheet();
        phone.show('library');
        library.set({ shelves: null, loose: [], removing: null, detached: null, leaving: null, folders: true, shelfId: 'novels', layout: 'grid', ...NO_FILTERS, activeViews: {}, scan: null, checked: false, notice: null, importResult: null, query: '', everywhere: false });
        caption({ en: 'Novels stand on one shelf.', pl: 'Na jednej półce stoją powieści.' });
        await s.wait(1300);
        await choose('bedtime');
        caption({ en: 'Another shelf, other books.', pl: 'Inna półka, inne książki.' });
        await s.wait(1500);
        await choose('podcasts');
        caption({ en: 'Podcasts, one episode under another.', pl: 'Tu stoją podcasty, odcinek pod odcinkiem.' });
        await s.wait(1700);
        await choose('all');
        caption({ en: 'And here is the whole library.', pl: 'A tu widać całą bibliotekę.' });
        await s.wait(1100);
        // Down to the second row of covers, whole: the shelf is full of them.
        const tiles = [...phone.el.querySelectorAll('.lib-tile')];
        const row = tiles.find((tile) => tile.offsetTop > tiles[0].offsetTop + 8);
        if (row) list()?.scrollTo({ top: row.offsetTop - list().clientHeight + row.offsetHeight + 12, behavior: ctx.reducedMotion() ? 'instant' : 'smooth' });
        await s.wait(1900);
        // The visitor's own shelf comes back in a moment; this sentence stays beside it.
        caption({ en: 'Your turn. Pick a shelf.', pl: 'Teraz Ty. Wybierz półkę.' });
        await s.wait(600);
      } finally {
        s.done();
      }
    },
  });
}
