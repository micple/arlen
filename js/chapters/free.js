/**
 * Chapter 3, "Free audiobooks inside". The visitor's own phone, open on the list of free audiobooks. Whatever is downloaded
 * by hand stays in the visitor's library; the demonstration downloads one book in a rehearsal, so it is gone again afterwards.
 */
import { createPhone, engine } from '../app/index.js';
import { downloadId } from '../app/library/downloads.js';
import { ALL, library, NO_FILTERS } from '../app/library/store.js';
import '../app/catalog/screen.js';
import { openCatalog } from '../app/catalog/hooks.js';
import { downloadsOf } from '../app/catalog/store.js';
import '../app/screens/library.js';

/* The Call of the Wild: its first recording names the title in the list, the other one lies on this page. */
const WORK = 'lv:15316';
const RECORDING = 'lv:4751';
const ALONE = new Set(['player', 'library', 'search', 'whatnext', 'stats', 'profile']); // screens that open without being told anything

const SAY = {
  list: { en: 'You pick a book from the list.', pl: 'Wybierasz książkę z listy.' },
  book: { en: 'Some books have several readers. Choose a voice.', pl: 'Jedna książka może mieć kilku lektorów. Wybierasz głos.' },
  sample: { en: 'The sample is playing. This demo is silent.', pl: 'Gra próbka. W tym pokazie jej nie słychać.' },
  ask: { en: 'First, Arlen asks about Wi-Fi and the folder.', pl: 'Za pierwszym razem Arlen pyta o Wi-Fi i folder.' },
  eleven: { en: 'Eleven of these recordings really download and play here.', pl: 'Jedenaście nagrań naprawdę tu pobierzesz i włączysz.' },
  ready: { en: 'It is on the phone now. No internet needed.', pl: 'Książka jest już w telefonie. Zagra bez internetu.' },
  yours: { en: 'Your turn. Play a sample, now with sound.', pl: 'Teraz Ty. Włącz próbkę, już z dźwiękiem.' },
};

export default function mount(ctx) {
  const { stage } = ctx;
  const holder = document.createElement('div');
  holder.className = 'stage-phone';
  stage.replaceChildren(holder);
  let visit = { page: 'home', from: 'library' }; // the visitor's list, with the pages open in it: the screen keeps them in these options
  const phone = createPhone(holder, { theme: 'follow', fit: 'height', fitMargin: 112, screen: 'catalog', screenOptions: visit });
  const queue = downloadsOf(library);

  let was = null; // the screen the visitor had, while a demonstration runs
  phone.on('navigate', ({ to, opts }) => { if (to === 'catalog' && !was) visit = opts; });

  /** The visitor may have this book already, or be in the middle of something: a first download from the beginning. */
  function prepare() {
    engine.pause();
    library.set({ shelves: null, loose: [], leaving: null, removing: null, detached: null, folders: true, shelfId: ALL, ...NO_FILTERS, activeViews: {}, notice: null, importResult: null });
    if (library.downloaded.includes(downloadId(RECORDING))) library.removeDownload(downloadId(RECORDING));
    queue.set({ languages: ['en'], wifiOnly: true, folder: null, accepted: false, paused: false, jobs: [] });
    phone.closeSheet();
    openCatalog(phone);
  }

  ctx.showcase({
    async run(signal, { caption }) {
      was = ALONE.has(phone.screen) ? phone.screen : 'catalog';
      const s = phone.script(signal);
      const row = `[data-work="${WORK}"]`;
      try {
        prepare();
        caption(SAY.list);
        await s.until(() => phone.el.querySelector(row), { timeout: 10000 });
        await s.wait(1200);
        const title = phone.el.querySelector(row);
        const list = title.closest('[data-scroll]');
        const down = (title.getBoundingClientRect().top - list.getBoundingClientRect().top) / phone.scale - list.clientHeight * 0.4;
        list.scrollBy({ top: down, behavior: ctx.reducedMotion() ? 'instant' : 'smooth' });
        await s.wait(1300);
        await s.tap(row);
        caption(SAY.book);
        await s.wait(1900);
        caption(SAY.sample);
        const sample = `[data-act="catalog-sample"][data-recording="${RECORDING}"]`;
        await s.tap(sample);
        await s.wait(2600);
        await s.tap(sample);
        await s.wait(300);
        await s.tap('catalog-download');
        caption(SAY.ask);
        await s.wait(2000);
        await s.tap('dialog-confirm');
        caption(SAY.eleven);
        await s.wait(1400);
        await s.tap('download-bar');
        await s.until(() => library.downloaded.includes(downloadId(RECORDING)), { timeout: 15000 });
        caption(SAY.ready);
        await s.wait(1500);
        await s.tap('catalog-play');
        await s.wait(2600);
        // The visitor's own list comes back in a moment; this sentence stays beside it.
        caption(SAY.yours);
        await s.wait(900);
      } finally {
        s.done();
      }
    },
    reset() {
      if (!was) return; // stopped before it began
      const back = was;
      was = null;
      phone.closeSheet();
      if (back !== 'catalog') { phone.show(back); return; }
      visit.force = true; // the demonstration's own list may be on screen
      phone.show('catalog', visit);
    },
  });
}
