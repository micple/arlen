/** Chapter 4: the app is closed and opened again, and the book is where it was. */
import { createPhone, engine, markLang, setText, SKIP_CHOICES, timeLabel } from '../app/index.js';

/** Everything that lies open on a phone, the top one first: a menu or a dialog may stand over a sheet, and a clock over that. */
export function closeLayers(phone) {
  for (let i = 0; i < 4; i++) phone.closeSheet();
}

/**
 * What a run may leave on a phone, for the runner's reset(): the open sheet and the screen. Everything else
 * (book, position, speed, bookmarks) the runner puts back by itself. Shared by chapters 4, 5 and 6.
 */
export function phoneReset(phone) {
  let screen = null; // null: no run has touched the phone
  return {
    begin() {
      screen = phone.screen;
      closeLayers(phone);
      phone.show('player');
      // A finished book has nothing left to play: the demonstration goes on from a third of the way.
      const { completed, bookLeft, duration } = engine.state;
      if (completed || bookLeft < 120) engine.seek(duration / 3, { jump: false });
    },
    reset() { if (screen) { closeLayers(phone); phone.show(screen); screen = null; } },
  };
}

const TITLE_MAX = 44; // the visitor may rename a book: the longest title that leaves a line under a phone two lines

/** Writes a sentence with a book's title where its "%" is. The title keeps its own language, for screen readers. */
export function setTitled(el, sentence, title, book) {
  const name = document.createElement('span');
  name.textContent = title.length > TITLE_MAX ? `${title.slice(0, TITLE_MAX - 1).trimEnd()}…` : title;
  markLang(name, book);
  const [before, after] = sentence.split('%');
  el.replaceChildren(before, name, after);
}

const CLOSE = { en: 'Close the app', pl: 'Zamknij aplikację' };
const PAUSE_CLOSE = { en: 'Pause and close the app', pl: 'Wstrzymaj i zamknij aplikację' };
const OPEN = { en: 'Open Arlen', pl: 'Otwórz aplikację' };
const LATER = { en: 'Three\u00a0days later', pl: 'Trzy\u00a0dni później' };

export default function mount(ctx) {
  const { t, stage, root } = ctx;

  const holder = document.createElement('div');
  holder.className = 'stage-phone';
  stage.append(holder);
  const phone = createPhone(holder, { fit: 'height', fitMargin: 204 });

  // The time that passes: a title card in front of the whole device, as in a silent film.
  const card = document.createElement('p');
  card.className = 'place__later display';
  card.setAttribute('aria-hidden', 'true'); // the showcase caption says it aloud
  holder.append(card);

  const toggle = document.createElement('button');
  toggle.type = 'button';
  toggle.className = 'button button--quiet place__toggle';
  toggle.innerHTML = '<span></span><span></span><span></span>';
  const closed = () => phone.screen === 'launcher';
  const listening = ({ playing, waiting }) => playing || waiting; // also in the silence between two chapters
  /** Says exactly what a press will do: it also pauses, but only when something is playing. */
  const drawToggle = () => {
    const now = closed() ? OPEN : listening(engine.state) ? PAUSE_CLOSE : CLOSE;
    [CLOSE, PAUSE_CLOSE, OPEN].forEach((label, i) => {
      setText(toggle.children[i], t(label));
      toggle.children[i].toggleAttribute('data-on', label === now);
    });
  };
  toggle.addEventListener('click', () => {
    // The icon itself: it follows "Screen on launch" in the app's settings.
    if (closed()) phone.el.querySelector('[data-act="open-arlen"]').click();
    else { engine.pause(); phone.show('launcher', { transition: 'app' }); }
  });
  phone.on('screen', drawToggle);
  engine.subscribe((state, prev) => { if (listening(state) !== listening(prev)) drawToggle(); });
  stage.append(toggle);

  const drawSkips = mountSkips(ctx);
  const drawText = () => { drawToggle(); card.textContent = t(LATER); drawSkips(); };
  drawText();
  ctx.onLang(drawText);

  const tidy = phoneReset(phone);
  ctx.showcase({
    async run(signal, { caption }) {
      const s = phone.script(signal);
      try {
        tidy.begin();
        engine.setTimeScale(1);
        engine.pause();
        await s.wait(300);
        await s.tap('play');
        caption({ en: 'You listen for a while.', pl: 'Słuchasz sobie chwilę.' });
        await s.wait(2600);
        await s.tap('play');
        const stopped = timeLabel(engine.state.position);
        caption({ en: `You pause at ${stopped} and close the app.`, pl: `Przerywasz na ${stopped} i zamykasz aplikację.` });
        await s.wait(1700);
        s.done();
        phone.show('launcher', { transition: 'app' });
        await s.wait(900);
        caption(LATER);
        card.setAttribute('data-on', '');
        await s.wait(2100);
        card.removeAttribute('data-on');
        await s.wait(500);
        await s.tap('open-arlen');
        caption({ en: `Still at ${stopped}, to the second.`, pl: `Nadal ${stopped}, co do sekundy.` });
        await s.wait(2600);
        await s.tap('play');
        caption({ en: 'And you carry on.', pl: 'I słuchasz dalej.' });
        await s.wait(1800);
      } finally {
        s.done();
      }
    },
    reset() { card.removeAttribute('data-on'); tidy.reset(); },
  });

  root.classList.add('is-ready');
}

/** The skip lengths of the aside, as a control. The numbers on the phone's buttons follow. */
function mountSkips({ t, root }) {
  const box = document.createElement('div');
  box.className = 'place__skips';
  const rows = [
    { key: 'back', state: 'skipBack', name: { en: 'Back', pl: 'Do tyłu' } },
    { key: 'forward', state: 'skipForward', name: { en: 'Forward', pl: 'Do przodu' } },
  ].map((row) => {
    const set = document.createElement('div');
    set.className = 'place__skip';
    set.setAttribute('role', 'radiogroup');
    set.setAttribute('aria-labelledby', `place-skip-${row.key}`);
    set.innerHTML = `<span class="place__skip-name" id="place-skip-${row.key}"></span><span class="place__track"><i aria-hidden="true"></i>${SKIP_CHOICES
      .map((n) => `<label><input type="radio" name="place-skip-${row.key}" value="${n}"><span></span></label>`).join('')}</span>`;
    set.addEventListener('change', (event) => engine.setSkip(row.key, Number(event.target.value)));
    box.append(set);
    const inputs = [...set.querySelectorAll('input')];
    return { ...row, set, inputs, thumb: set.querySelector('i'), shown: 0 };
  });
  root.querySelector('[data-i18n="place.aside"]').after(box);

  const sync = (state) => {
    for (const row of rows) {
      const value = state[row.state];
      if (value === row.shown) continue;
      row.shown = value;
      const i = SKIP_CHOICES.indexOf(value);
      row.inputs[i].checked = true;
      row.thumb.style.transform = `translateX(${i * 100}%)`;
    }
  };
  sync(engine.state);
  engine.subscribe(sync);
  return () => rows.forEach((row) => {
    setText(row.set.firstElementChild, t(row.name));
    row.inputs.forEach((input) => setText(input.nextElementSibling, `${input.value}\u00a0s`));
  });
}
