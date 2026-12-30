/**
 * Chapter 1, "Manage dozens, even hundreds of books with ease". On the page stand the visitor's shelves with their books;
 * a row puts its shelf on the phone. The phone's own shelf switcher does the same, and each follows the other
 * through the shared library. A shelf made, renamed or deleted on the phone changes the rows too.
 */
import { createPhone, engine, paintCover } from '../app/index.js';
import { ALL, library, NO_FILTERS, shelfName } from '../app/library/store.js';
import '../app/screens/library.js';
import '../app/screens/search.js';
import '../app/sheets/shelf-switcher.js';

/* How many, by the kind of shelf. A title on a shelf of a course is a part with many lessons, one on a shelf of podcasts a whole show. */
const KINDS = {
  books: { en: ['book', 'books'], pl: { one: 'książka', few: 'książki', many: 'książek' } },
  courses: { en: ['part', 'parts'], pl: { one: 'część', few: 'części', many: 'części' } },
  shows: { en: ['podcast', 'podcasts'], pl: { one: 'podcast', few: 'podcasty', many: 'podcastów' } },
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
      // The button has the name and takes a press anywhere on the shelf; the books beside it can be pushed sideways.
      const line = document.createElement('div');
      line.className = 'shelf-line';
      line.innerHTML = '<button type="button" class="shelf-row"><i class="shelf-row__dot" aria-hidden="true"></i><span class="shelf-row__name"><span class="display"></span> <small></small></span></button><div class="shelf-row__books" role="group"></div>';
      const [el, books] = line.children;
      el.dataset.shelf = shelf.id;
      row = { line, el, name: el.querySelector('.display'), count: el.querySelector('small'), books, ids: null };
      books.addEventListener('scroll', () => edges([row]), { passive: true });
      dragged(books);
      rows.set(shelf.id, row);
      sizes.observe(row.books);
      coming.observe(line);
    }
    return row;
  }
  function putBooks(row, ids) {
    const books = ids.map((id) => engine.book(id)); // with the title and the author as the visitor may have changed them
    const now = JSON.stringify(books.map((b) => [b.id, b.title, b.author]));
    if (row.ids === now) return;
    row.ids = now;
    row.books.replaceChildren(...books.map((book, i) => {
      const el = document.createElement('span');
      el.className = 'shelf-row__book';
      el.style.setProperty('--i', i);
      el.setAttribute('aria-hidden', 'true');
      el.innerHTML = '<b></b>';
      el.firstChild.textContent = book.title.slice(0, 2).toUpperCase(); // on the app's plain covers, as in its small thumbnails
      return el;
    }));
    row.unpainted = books;
    if (row.near) paintSoon(row);
    row.books.style.setProperty('--n', Math.max(2, books.length));
  }
  /* A hundred covers are a lot of drawing: a shelf gets its own when it comes near the window, one shelf a frame, so neither the page's start nor a scroll waits for them. */
  const queue = new Set();
  function paintSoon(row) {
    if (!queue.size) requestAnimationFrame(paintNext);
    queue.add(row);
  }
  function paintNext() {
    const [row] = queue;
    queue.delete(row);
    row.unpainted?.forEach((book, i) => paintCover(row.books.children[i], book, { size: 's' }));
    row.unpainted = null;
    edges([row]);
    if (queue.size) requestAnimationFrame(paintNext);
  }
  const coming = new IntersectionObserver((entries) => {
    for (const row of rows.values()) {
      const entry = entries.findLast((e) => e.target === row.line);
      if (!entry) continue;
      row.near = entry.isIntersecting;
      if (row.near && row.unpainted) paintSoon(row);
    }
  }, { rootMargin: '700px' });

  /** Which ends of a row are cut off: those fade, and only a row that is cut can have the focus. Read from all, then written, so the page is laid out once. */
  function edges(some) {
    const seen = some.map(({ books }) => [books, books.scrollLeft, books.scrollWidth - books.clientWidth]);
    for (const [books, at, most] of seen) {
      books.toggleAttribute('data-before', at > 2);
      books.toggleAttribute('data-after', at < most - 2);
      if (most > 2) books.tabIndex = 0; else books.removeAttribute('tabindex');
    }
  }
  /** A mouse pushes the books as a finger does. The press that ends a push does not choose the shelf. */
  let pushed = false;
  function dragged(books) {
    let from = null;
    books.addEventListener('pointerdown', (e) => { pushed = false; if (e.pointerType === 'mouse' && e.button === 0 && books.tabIndex === 0) from = { x: e.clientX, left: books.scrollLeft }; });
    books.addEventListener('pointermove', (e) => {
      if (!from || (!pushed && Math.abs(e.clientX - from.x) < 5)) return;
      if (!pushed) { pushed = true; books.setPointerCapture(e.pointerId); books.toggleAttribute('data-pushed', true); }
      books.scrollLeft = from.left - (e.clientX - from.x);
    });
    for (const end of ['pointerup', 'pointercancel']) books.addEventListener(end, () => { from = null; books.removeAttribute('data-pushed'); setTimeout(() => { pushed = false; }); }); // its click comes first
  }
  const sizes = new ResizeObserver((entries) => {
    for (const { target, contentRect: { width, height } } of entries) { target.style.setProperty('--w', `${width}px`); target.style.setProperty('--h', `${height}px`); }
    const targets = new Set(entries.map((e) => e.target));
    edges([...rows.values()].filter((row) => targets.has(row.books)));
  });

  const follow = () => {
    const shelves = library.allShelves().filter((shelf) => !shelf.system && shelf.id !== library.state.removing?.id);
    const now = library.activeShelf().id;
    const list = shelves.map(rowOf);
    box.toggleAttribute('data-all', now === ALL);
    if (list.length !== box.children.length || list.some((row, i) => row.line !== box.children[i])) {
      const had = box.contains(document.activeElement) && document.activeElement;
      box.replaceChildren(...list.map((row) => row.line));
      if (had) (had.isConnected ? had : box.querySelector('.shelf-row'))?.focus({ preventScroll: true });
    }
    shelves.forEach((shelf, i) => {
      const row = list[i];
      const ids = shelf.bookIds.filter((id) => engine.book(id));
      const name = shelfName(phone, shelf);
      const count = t(howMany(ids.length, shelf.kind));
      if (row.name.textContent !== name) row.name.textContent = name;
      if (row.count.textContent !== count) row.count.textContent = count;
      row.books.setAttribute('aria-label', `${name}, ${count}`);
      row.line.style.setProperty('--shelf', `var(--app-shelf-${shelf.color})`);
      const pressed = String(shelf.id === now);
      if (row.el.getAttribute('aria-pressed') !== pressed) row.el.setAttribute('aria-pressed', pressed);
      putBooks(row, ids);
    });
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
    const row = event.target.closest('.shelf-line')?.querySelector('[data-shelf]');
    if (!row || pushed) return;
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
        library.set({ shelves: null, loose: [], removing: null, detached: null, leaving: null, folders: true, shelfId: 'scifi', layout: 'grid', ...NO_FILTERS, activeViews: {}, scan: null, checked: false, notice: null, importResult: null, query: '', everywhere: false });
        caption({ en: 'Science fiction stands on one shelf.', pl: 'Na jednej półce stoi fantastyka.' });
        await s.wait(1300);
        await choose('psychology');
        caption({ en: 'Another shelf, other books.', pl: 'Inna półka, inne książki.' });
        await s.wait(1500);
        await choose('podcasts');
        caption({ en: 'The podcasts have a shelf too.', pl: 'Podcasty też mają swoją półkę.' });
        await s.wait(1700);
        await choose('all');
        caption({ en: 'And here is the whole library.', pl: 'A tu widać całą bibliotekę.' });
        await s.wait(1100);
        // Down to the second row of covers, whole: the shelf is full of them.
        const tiles = [...phone.el.querySelectorAll('.lib-tile')];
        const row = tiles.find((tile) => tile.offsetTop > tiles[0].offsetTop + 8);
        if (row) list()?.scrollTo({ top: row.offsetTop - list().clientHeight + row.offsetHeight + 12, behavior: ctx.reducedMotion() ? 'instant' : 'smooth' });
        await s.wait(1900);
      } finally {
        s.done();
      }
    },
  });
}
