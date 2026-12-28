/**
 * Chapter 7, "A queue for later". The phone shows the app's "What next" tab; the page shows the same queue as
 * covers standing in line. Both draw js/app/screens/whatnext/queue.js, so an order changed on one changes on the other.
 */
import { appTIn, createPhone, engine, markLang, setText } from '../app/index.js';
import { cover } from '../app/library/parts.js';
import { library } from '../app/library/store.js';
import { isRehearsing, isRestoring } from '../app/rehearsal.js';
import { queue } from '../app/screens/whatnext.js';
import { closeLayers, setTitled } from './place.js';

const SHOWN = 6; // the first and five more; next.css has room for them. The example's queue has four
const ALONE = new Set(['player', 'library', 'search', 'queue-picker', 'stats']); // screens that open without being told a book
/** What the phone writes over a row of its queue; the page says the same about the first one. */
const STATUS = { playing: 'queue_playing', paused: 'queue_paused', next: 'queue_next' };
/** Why a book is in the queue, with how far it has been heard by now: as the phone says it. */
const reasonNow = ({ reason, book }) => (reason[0] !== 'discover_reason_continue' ? reason : book.completed ? ['book_status_finished'] : [reason[0], book.position > 0 ? book.percent : reason[1]]);
const MOVE_MS = 280;
const STORY_MS = 520; // the same move inside a demonstration

export default function mount(ctx) {
  const { stage, slot } = ctx;
  const holder = document.createElement('div');
  holder.className = 'stage-phone';
  stage.replaceChildren(holder);
  const phone = createPhone(holder, { theme: 'follow', fit: 'height', fitMargin: 112, screen: 'whatnext', screenOptions: { at: 'queue' } });
  const list = () => phone.el.querySelector('.wn-scroll');
  /** The part of the phone that shows the same thing as the page. */
  const showQueue = (behavior = 'instant') => {
    closeLayers(phone);
    if (phone.screen !== 'whatnext') { phone.show('whatnext', { at: 'queue' }); return; }
    list().scrollTo({ top: phone.el.querySelector('.wn-bar').offsetTop - 8, behavior });
  };

  const box = slot('queue');
  mountLine(ctx, box, (id) => { queue.toFront(id); showQueue(ctx.reducedMotion() ? 'instant' : 'smooth'); });

  let was = null; // what the visitor had on the phone
  ctx.showcase({
    watch: [box],
    reset() {
      if (!was) return;
      closeLayers(phone);
      phone.show(was.screen, { at: 'queue' });
      if (was.screen === 'whatnext') list().scrollTop = was.top;
      was = null;
    },
    async run(signal, { caption }) {
      const s = phone.script(signal);
      try {
        was = { screen: ALONE.has(phone.screen) ? phone.screen : 'whatnext', top: list()?.scrollTop ?? 0 };
        if (engine.state.playing) engine.pause(); // the reasons must not change while they are being read
        library.set({ shelves: null, loose: [], leaving: null, removing: null, folders: true }); // a folder the visitor removed is back for as long as this runs
        // The visitor's own queue, unless it is too short to show anything with or leaves nothing to suggest.
        const { entries, suggestions } = queue.view();
        if (entries.length < 3 || entries.length >= SHOWN || !suggestions.length) queue.automatic();
        showQueue();
        const row = (id, act) => `.wn-row[data-book="${id}"] [data-act="${act}"]`;
        caption({ en: 'You make this queue yourself.', pl: 'Tę kolejkę układasz Ty.' });
        await s.wait(2000);
        const added = queue.view().suggestions[0]?.id;
        if (added) {
          caption({ en: 'Below are suggestions. You take one.', pl: 'Niżej są podpowiedzi. Bierzesz jedną.' });
          await s.tap(`.wn-card[data-book="${added}"] [data-act="add-queue"]`);
          await s.wait(1100);
          await s.tap(row(added, 'queue-up'));
          caption({ en: 'It lands at the end. You move it up.', pl: 'Trafiła na koniec, więc przesuwasz ją wyżej.' });
          await s.wait(700);
          await s.tap(row(added, 'queue-up'));
          await s.wait(1200);
        }
        const dropped = queue.view().entries.findLast((e) => e.id !== added)?.id;
        if (dropped) {
          caption({ en: 'Not this one today. You take it out.', pl: 'Ta jednak nie dziś. Usuwasz ją z kolejki.' });
          await s.wait(500);
          await s.tap(row(dropped, 'queue-remove'));
          await s.wait(1500);
          caption({ en: 'On second thought, “Undo” puts it back.', pl: 'A może jednak. „Cofnij” ją przywraca.' });
          await s.wait(500);
          await s.tap('message-undo');
          await s.wait(1300);
        }
        list().scrollTo({ top: phone.el.querySelector('.wn-bar').offsetTop - 8, behavior: ctx.reducedMotion() ? 'instant' : 'smooth' });
        caption({ en: 'And that is how it stays.', pl: 'I tak już zostaje.' });
        await s.wait(2200);
        // The visitor's own queue comes back now, and this sentence stays beside it.
        caption({ en: 'Your turn. Add a book or move one.', pl: 'Teraz Ty. Dodaj książkę albo zmień kolejność.' });
        await s.wait(700);
      } finally {
        s.done();
      }
    },
  });
  ctx.root.classList.add('is-ready');
}

/** The covers. The list's own order is the queue's, for the keyboard and for screen readers; next.css places them by --i. */
function mountLine({ t, lang, onLang, reducedMotion }, box, toFront) {
  const line = document.createElement('div');
  line.className = 'queue-line';
  line.innerHTML = '<div class="queue-line__first"><p class="queue-line__label"></p><p class="queue-line__title display"></p><p class="queue-line__reason"></p><p class="queue-line__more"></p></div><ol></ol>';
  const [text, ol] = line.children;
  const [label, title, reason, more] = text.children;
  const items = new Map(); // book id → { li, button, name, motion }
  let first; // undefined: nothing drawn yet

  function make(book) {
    const li = document.createElement('li');
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'queue-cover';
    const name = document.createElement('span');
    name.className = 'visually-hidden';
    button.append(cover(book, 16, 0.72), name);
    button.addEventListener('click', () => { if (button.getAttribute('aria-disabled') !== 'true') toFront(book.id); });
    li.append(button);
    return { li, button, name, book, motion: null };
  }
  function name(item, i) {
    const words = i ? { en: 'Move % to the front', pl: 'Przesuń na początek: %' } : { en: '%, first in the queue', pl: '%, pierwsza w kolejce' };
    setTitled(item.name, t(words), item.book.title, item.book);
    item.button.toggleAttribute('data-first', !i);
    if (i) item.button.removeAttribute('aria-disabled'); else item.button.setAttribute('aria-disabled', 'true');
  }
  function write(entries) {
    const [now] = entries;
    line.toggleAttribute('data-empty', !now);
    const first = now && (now.status ? appTIn(lang(), STATUS[now.status]) : t({ en: 'First in the queue', pl: 'Pierwsza w kolejce' }));
    setText(label, first ?? t({ en: 'The queue is empty.', pl: 'Kolejka jest pusta.' }));
    setText(title, now?.book.title ?? '');
    markLang(title, now?.book);
    setText(reason, now ? appTIn(lang(), ...reasonNow(now)) : t({ en: 'Add a book on the phone.', pl: 'Dodaj książkę na telefonie.' }));
    const rest = entries.length - SHOWN;
    setText(more, rest > 0 ? t({ en: `and ${rest} more in line`, pl: `i jeszcze ${rest} w kolejce` }) : '');
    entries.slice(0, SHOWN).forEach((e, i) => {
      const item = items.get(e.id);
      if (item.book.title !== e.book.title || item.book.author !== e.book.author) item.button.firstChild.replaceWith(cover(e.book, 16, 0.72)); // the visitor has edited the names
      item.book = e.book;
      name(item, i);
    });
  }

  let order = '';
  function draw() {
    const { entries } = queue.view();
    const shown = entries.slice(0, SHOWN);
    const next = shown.map((e) => e.id).join('|');
    if (next === order && first !== undefined) { write(entries); return; }
    order = next;
    const still = first === undefined || isRestoring() || reducedMotion();
    const held = ol.contains(document.activeElement) ? document.activeElement : null;
    // Where every cover is at this moment, also in the middle of a move; then where it belongs. Two reads, no more.
    const old = [...items.values()];
    const from = new Map(still ? [] : old.map((item) => [item, getComputedStyle(item.button).transform]));
    for (const item of old) { item.motion?.cancel(); item.motion = null; }
    const ids = new Set(shown.map((e) => e.id));
    for (const [id, item] of items) if (!ids.has(id)) { item.li.remove(); items.delete(id); }
    shown.forEach((e, i) => {
      let item = items.get(e.id);
      if (!item) items.set(e.id, item = make(e.book));
      item.li.style.setProperty('--i', i);
      if (ol.children[i] !== item.li) ol.insertBefore(item.li, ol.children[i] ?? null);
    });
    write(entries);
    if (held?.isConnected && document.activeElement !== held) held.focus({ preventScroll: true });
    const front = shown[0]?.id ?? null;
    if (!still) {
      const timing = { duration: isRehearsing() ? STORY_MS : MOVE_MS, easing: 'cubic-bezier(0.77, 0, 0.175, 1)' };
      const to = [...items.values()].map((item) => [item, getComputedStyle(item.button).transform]);
      for (const [item, place] of to) {
        const start = from.get(item);
        if (!start) item.motion = item.button.animate({ opacity: [0, 1] }, { duration: 240, easing: 'cubic-bezier(0.23, 1, 0.32, 1)' });
        else if (start !== place) item.motion = item.button.animate({ transform: [start, place] }, timing);
      }
      if (front !== first) text.animate({ opacity: [0, 1] }, { duration: 240, easing: 'cubic-bezier(0.23, 1, 0.32, 1)' });
    }
    first = front;
  }
  draw();
  queue.subscribe(draw);
  onLang(draw);
  box.replaceChildren(line);
}
