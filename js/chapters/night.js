/**
 * Chapter 11, "Fall asleep to a book". The phone has only what the app has; outside it stand the page's own devices:
 * the three bars (the sound), a clock, a hand that shakes the phone, and one dimming of the light.
 */
import { announce, createPhone, engine, timeLabel } from '../app/index.js';
import { createBars } from '../site/now-playing.js';
import { animate, motionValue, spring } from '../../vendor/motion.js';
import { closeLayers } from './place.js';

const FADE = 30; // seconds, as in the app
const SLOWEST = 6; // the last 30 seconds take five

const TEXT = {
  morning: { en: 'Morning', pl: 'Rano' },
  idle: { en: 'Choose a time on the phone.', pl: 'Wybierz czas na\u00a0telefonie.' },
  idleLine: { en: 'The three bars are the narrator’s voice.', pl: 'Te trzy paski to głos lektora.' },
  left: { en: 'left on the sleep timer', pl: 'do końca odliczania' },
  fading: { en: 'The voice is fading.', pl: 'Głos powoli cichnie.' },
  chapter: { en: 'until the chapter ends. The book stops there.', pl: 'do końca rozdziału. Tam książka się zatrzyma.' },
  fast: { en: 'Speed up time', pl: 'Przyspiesz czas' },
  slow: { en: 'Back to real time', pl: 'Wróć do zwykłego tempa' },
  shake: { en: 'Shake the phone', pl: 'Potrząśnij telefonem' },
  isFast: { en: 'Time runs faster in this demonstration.', pl: 'W tym pokazie czas płynie szybciej.' },
  noTimer: { en: 'Set a time on the phone first.', pl: 'Najpierw ustaw czas na telefonie.' },
  notChapter: { en: 'A shake works with a set time, not with the end of a chapter.', pl: 'Potrząśnięcie działa, gdy wybierzesz czas, a nie koniec rozdziału.' },
  playFirst: { en: 'Press play first. This timer waits for the end of the chapter.', pl: 'Najpierw włącz odtwarzanie. Wyłącznik czeka na koniec rozdziału.' },
};
const SAY = {
  open: { en: 'You open the sleep timer and choose 15 minutes.', pl: 'Otwierasz wyłącznik czasowy i wybierasz 15 minut.' },
  fast: { en: 'Here the minutes pass in a few seconds.', pl: 'Tu minuty mijają w kilka sekund.' },
  shake: { en: 'Still awake. Shake it, and the time starts over.', pl: 'Nie śpisz, więc potrząsasz i czas rusza od nowa.' },
  extend: { en: 'Or one press adds 15 minutes.', pl: 'Albo jednym dotknięciem dodajesz 15 minut.' },
  drift: { en: 'And now you drift off.', pl: 'A teraz zasypiasz.' },
  fade: { en: 'The last 30 seconds. The voice fades.', pl: 'Ostatnie 30 sekund. Głos cichnie.' },
  stop: { en: 'The book has stopped. Goodnight.', pl: 'Książka się zatrzymała. Dobranoc.' },
  morning: { en: 'In the morning it is where it stopped.', pl: 'Rano książka jest tam, gdzie ucichła.' },
  back: { en: 'Or go back to where you set the timer.', pl: 'Albo wracasz tam, gdzie zaczęło się odliczanie.' },
  hours: { en: 'Set your bedtime hours, and it starts by itself.', pl: 'Podajesz godziny snu i wyłącznik włącza się sam.' },
};

const MARKUP = `
<div class="night__meter">
  <div class="night__face">
    <p class="night__clock clock" aria-hidden="true"></p>
    <p class="night__say"></p>
    <button type="button" class="button night__morning"></button>
  </div>
  <p class="night__line"><span class="visually-hidden"></span><span></span></p>
</div>
<div class="night__phone"><div class="night__hand"></div></div>
<div class="night__scene" aria-hidden="true"></div>
<div class="night__controls">
  <div class="night__buttons">
    <button type="button" class="button button--quiet night__fast"><span data-is="slow"></span><span data-is="fast"></span></button>
    <button type="button" class="button button--quiet night__shake"></button>
  </div>
  <p class="night__note"></p>
</div>`;

const write = (el, text) => { if (el.textContent !== text) el.textContent = text; };

export default function mount(ctx) {
  const { root, stage, t } = ctx;
  stage.innerHTML = MARKUP;
  // The aside belongs to the text, above "Show me", as in every chapter. The page may already have it there.
  const aside = root.querySelector('.chapter__aside');
  const slot = root.querySelector('[data-showcase]');
  if (aside.nextElementSibling !== slot) slot.before(aside);
  const $ = (name) => stage.querySelector(`.night__${name}`);
  const ui = Object.fromEntries(['meter', 'clock', 'say', 'morning', 'line', 'hand', 'scene', 'controls', 'fast', 'shake', 'note'].map((n) => [n, $(n)]));
  const bars = createBars({ size: 56 });
  bars.classList.add('night__bars');
  ui.meter.prepend(bars);
  // Two columns with a narrow one for the words: the two buttons stand under the words, so that they,
  // the clock and the phone share one window. One column and three columns keep them on the stage.
  const between = matchMedia('(min-width: 700px) and (max-width: 1023.98px)');
  const settle = () => {
    const home = between.matches ? root.querySelector('.chapter__words') : stage;
    if (ui.controls.parentElement === home) return;
    const focused = ui.controls.contains(document.activeElement) ? document.activeElement : null;
    home.append(ui.controls);
    focused?.focus({ preventScroll: true });
  };
  settle();
  between.addEventListener('change', settle);
  const dark = document.createElement('div');
  dark.className = 'night__dark';
  root.append(dark);

  const phone = createPhone(ui.hand, { screen: 'player', fit: 'height', fitMargin: 112 });
  /** Opens the sheet without taking the keyboard focus from wherever the visitor is reading. */
  const openSheetQuietly = (name) => {
    const was = phone.scripting;
    phone.scripting = true;
    phone.openSheet(name);
    phone.scripting = was;
  };
  openSheetQuietly('sleep');

  let asleep = false;
  let waiting = null; // { bookId, position } shown after "Morning" until the book moves on
  let fast = false;
  let note = null; // () => text
  let noteTimer = 0;
  let rewind = null; // the clock running back to the full time after a shake
  let onScreen = false;
  let faded = false; // said once per night

  /* ---- drawing ---- */

  /** What is left until the timer ends: seconds of the clock, or of the book when it waits for the end of a chapter. */
  const left = ({ sleep, position }) => (sleep.mode === 'fixed' ? sleep.remaining : Math.max(0, sleep.target - position));

  function face(s) {
    if (asleep) return 'asleep';
    if (s.sleep.active) return 'running';
    return waiting ? 'waiting' : 'idle';
  }
  /** The clock as part of the sentence, for screen readers: whole minutes, so it is no second ticking clock. */
  function spoken(seconds) {
    const minutes = Math.ceil(seconds / 60);
    if (seconds < 60) return t({ en: 'less than a minute ', pl: 'mniej niż minuta ' });
    const form = new Intl.PluralRules('pl').select(minutes);
    return t({ en: `${minutes} ${minutes === 1 ? 'minute' : 'minutes'} `, pl: `${minutes} ${{ one: 'minuta', few: 'minuty' }[form] ?? 'minut'} ` });
  }
  function line(words, seconds = null) {
    const [time, rest] = ui.line.children;
    write(time, seconds === null ? '' : spoken(seconds));
    write(rest, words);
  }
  function render() {
    const s = engine.state;
    const view = face(s);
    if (ui.meter.dataset.view !== view) ui.meter.dataset.view = view;
    if (view === 'running') {
      const seconds = left(s);
      if (!rewind) showClock(seconds);
      const fading = s.fadeLevel < 1 && s.playing;
      if (fading && !faded) announce(t(TEXT.fading));
      faded = fading;
      if (fading) line(t(TEXT.fading));
      else line(t(s.sleep.mode === 'chapter' ? TEXT.chapter : TEXT.left), seconds);
    } else if (view === 'waiting') {
      const at = timeLabel(waiting.position);
      write(ui.say, t({ en: `The book stopped at ${at}.`, pl: `Książka stanęła na ${at}.` }));
      line(s.chapterTitle);
    } else if (view === 'idle') {
      write(ui.say, t(TEXT.idle));
      line(t(TEXT.idleLine));
    } else line('');
    write(ui.note, note ? note() : fast ? t(TEXT.isFast) : '');
    ui.fast.toggleAttribute('data-fast', fast);
  }
  function showClock(seconds) {
    const text = timeLabel(seconds);
    write(ui.clock, text);
    ui.clock.toggleAttribute('data-long', text.length > 5);
  }
  function renderWords() {
    ui.morning.textContent = t(TEXT.morning);
    ui.shake.textContent = t(TEXT.shake);
    for (const label of ui.fast.children) label.textContent = t(TEXT[label.dataset.is]);
    render();
  }
  function tell(text) {
    announce(text());
    clearTimeout(noteTimer);
    note = text;
    noteTimer = setTimeout(() => { note = null; render(); }, 6000);
    render();
  }

  /* ---- light ---- */

  function sleepNow() {
    asleep = true;
    waiting = null;
    dark.dataset.on = '';
    root.dataset.asleep = '';
    render();
  }
  function wake({ tellWhere = true } = {}) {
    if (!asleep) return;
    const { bookId, position, playing } = engine.state;
    const hadFocus = document.activeElement === ui.morning;
    asleep = false;
    waiting = tellWhere && !playing ? { bookId, position } : null;
    delete dark.dataset.on;
    delete root.dataset.asleep;
    render();
    // The button is gone, so the keyboard goes on from the thing you do next: the phone.
    if (hadFocus) phone.el.querySelector('.ap-view [data-act="play"]')?.focus({ preventScroll: true });
  }

  /* ---- time ---- */

  let whole = 0; // what was left when time began to run fast
  /** Fast at first, slower towards the end, so the last half minute can be watched. */
  function pace() {
    const s = engine.state;
    if (!s.sleep.active) { stopFast(); return; }
    const seconds = s.sleep.mode === 'fixed' ? left(s) : left(s) / s.speed;
    whole = Math.max(whole, seconds); // the timer may be made longer on the way
    const ahead = seconds - FADE;
    const next = Math.max(SLOWEST, Math.min(ahead * 1.5, Math.max(60, whole / 3.75)));
    if (Math.abs(next - s.timeScale) > s.timeScale * 0.12 || (next === SLOWEST && s.timeScale !== SLOWEST)) engine.setTimeScale(next);
  }
  function startFast() {
    fast = true;
    whole = 0;
    pace();
    render();
  }
  function stopFast() {
    if (!fast) return;
    fast = false;
    engine.setTimeScale(1);
    render();
  }

  /* ---- the hand that shakes ---- */

  const tilt = motionValue(0);
  tilt.on('change', (deg) => { ui.hand.style.transform = Math.abs(deg) < 0.01 ? '' : `rotate(${deg.toFixed(3)}deg)`; });
  let fingers = 0; // a finger down inside the phone would lose its target
  const lift = (event) => { if (event.isTrusted) fingers = 0; };
  phone.el.addEventListener('pointerdown', (event) => { if (event.isTrusted) fingers = 1; }, { capture: true, passive: true });
  addEventListener('pointerup', lift, { capture: true, passive: true });
  addEventListener('pointercancel', lift, { capture: true, passive: true });

  function wobble() {
    if (ctx.reducedMotion() || fingers) return;
    // Two swings, still within 300 ms. A second shake pushes the phone again from where it is.
    animate(tilt, 0, { type: spring, stiffness: 1800, damping: 28, restDelta: 0.06, restSpeed: 3, velocity: tilt.getVelocity() + 130 });
  }
  function runBack(from, to) {
    rewind?.stop();
    rewind = null;
    if (ctx.reducedMotion()) return;
    const mine = animate(from, to, { duration: 0.28, ease: [0.23, 1, 0.32, 1], onUpdate: showClock });
    rewind = mine;
    mine.then(() => { if (rewind === mine) { rewind = null; render(); } });
  }

  /* ---- controls ---- */

  let wasFast = false; // before the press: a running demonstration lets go of time as the finger lands
  const press = (event) => { if (event.isTrusted) wasFast = fast; };
  ui.controls.addEventListener('pointerdown', press, { capture: true, passive: true });
  ui.controls.addEventListener('keydown', press, { capture: true });

  ui.morning.addEventListener('click', () => wake());
  ui.fast.addEventListener('click', () => {
    const { sleep, playing, waiting: between } = engine.state;
    if (wasFast) stopFast();
    else if (!sleep.active) tell(() => t(TEXT.noTimer));
    else if (sleep.mode === 'chapter' && !playing && !between) tell(() => t(TEXT.playFirst));
    else { note = null; startFast(); announce(t(TEXT.isFast)); }
  });
  ui.shake.addEventListener('click', () => {
    const { sleep } = engine.state;
    wobble();
    if (engine.shake()) {
      runBack(sleep.remaining, sleep.duration);
      tell(() => t({ en: `The full ${sleep.minutes} minutes start again.`, pl: `Odliczanie rusza od nowa: ${sleep.minutes} min.` }));
    } else if (!sleep.shake) {
      tell(() => {
        const name = phone.t('root_shake_to_restart'); // as the phone shows it, in the phone's language
        return t({ en: `“${name}” is switched off. Switch it on in the sleep timer on the phone.`, pl: `Opcja „${name}” jest wyłączona. Włącz ją w wyłączniku czasowym na telefonie.` });
      });
    } else if (sleep.mode === 'fixed') { // after "15 more minutes" there may be more left than a shake would give
      tell(() => t({ en: `The full ${sleep.minutes} minutes or more are still left, so a shake changes nothing.`, pl: `Do końca zostało co najmniej ${sleep.minutes} min, więc potrząśnięcie nic nie zmienia.` }));
    } else tell(() => t(sleep.active ? TEXT.notChapter : TEXT.noTimer));
  });

  // In the dark, any touch or key brings the light back. Morning does it by its own click.
  const stir = (event) => { if (asleep && event.isTrusted && !ui.morning.contains(event.target)) wake(); };
  for (const type of ['pointerdown', 'keydown', 'focusin']) root.addEventListener(type, stir);

  engine.on('sleep-end', () => { if (onScreen) sleepNow(); });
  engine.subscribe((s) => {
    if (asleep && s.playing) wake({ tellWhere: false });
    if (waiting && (s.playing || s.sleep.active || s.bookId !== waiting.bookId || s.position !== waiting.position)) waiting = null;
    if (fast) pace();
    if (onScreen) render();
  });
  new IntersectionObserver((entries) => {
    onScreen = entries.at(-1).isIntersecting;
    if (onScreen) render();
    else { stopFast(); wake(); } // nobody comes back to a page they cannot read
  }, { rootMargin: '-12% 0px' }).observe(stage);
  document.addEventListener('visibilitychange', () => { if (document.hidden) stopFast(); });
  ctx.onLang(renderWords);
  renderWords();

  /* ---- showcase ---- */

  let was = null; // what the visitor had here before a run
  ctx.showcase({
    view: ui.scene, // the clock and the phone together: the countdown is half of the story
    watch: [ui.controls],
    async run(signal, { caption, sleep }) {
      was = { screen: phone.screen, sheet: phone.sheet, waiting };
      signal.addEventListener('abort', stopFast, { once: true });
      const s = phone.script(signal);
      try {
        wake({ tellWhere: false });
        stopFast();
        engine.cancelSleep();
        engine.setSleepOption('fade', true);
        engine.setSleepOption('shake', true);
        const { bookLeft, duration, speed } = engine.state;
        const need = 2700 * speed; // the book must outlast the timer, which is started again and made longer
        if (bookLeft < need) engine.seek(Math.max(0, duration - need), { jump: false });
        closeLayers(phone);
        phone.show('player');
        await sleep(600);
        if (!engine.state.playing) await s.tap('play');
        await sleep(700);
        caption(SAY.open);
        await s.tap('sleep');
        await sleep(900);
        await s.tap('sleep-15');
        s.done();
        await sleep(1500);
        caption(SAY.fast);
        startFast();
        await s.until((state) => !state.sleep.active || state.sleep.remaining < 420);
        stopFast();
        caption(SAY.shake);
        await sleep(900);
        ui.shake.classList.add('is-pressed');
        await sleep(180);
        ui.shake.classList.remove('is-pressed');
        ui.shake.click();
        await sleep(2300);
        caption(SAY.extend);
        await s.tap('sleep');
        await sleep(700);
        await s.tap('sleep-extend');
        s.done();
        await sleep(1700);
        caption(SAY.drift);
        startFast();
        await s.until((state) => !state.sleep.active || state.fadeLevel < 1);
        caption(SAY.fade);
        await s.until((state) => !state.sleep.active);
        caption(SAY.stop);
        await sleep(4200); // the dark, with "Morning" waiting for the visitor
        ui.morning.classList.add('is-pressed');
        await sleep(180);
        ui.morning.classList.remove('is-pressed');
        wake();
        caption(SAY.morning);
        await sleep(2400);
        caption(SAY.back);
        await s.tap('more');
        await sleep(700);
        await s.tap('menu-sleep-point');
        await sleep(1800);
        caption(SAY.hours);
        await s.tap('sleep');
        await sleep(600);
        await s.tap('sleep-schedule');
        await sleep(2400);
        await s.tap('schedule-save');
        await sleep(2600); // the sheet now names the hours
      } finally {
        s.done();
        for (const button of [ui.morning, ui.shake]) button.classList.remove('is-pressed');
      }
    },
    /** The book, the timer and the options are back already. Here: time, light, and what the phone showed. */
    reset() {
      if (!was) return; // stopped before it began
      const { screen, sheet } = was;
      fast = false;
      engine.setTimeScale(1);
      wake({ tellWhere: false });
      waiting = was.waiting;
      was = null;
      clearTimeout(noteTimer);
      note = null;
      // The bedtime hours or a menu may still stand over the sheet.
      while (phone.el.querySelector('.ap-layer:is(.ap-layer-dialog, .ap-layer-menu)[data-state="open"]')) phone.closeSheet();
      if (phone.screen !== screen) phone.show(screen);
      // A sheet opened over the control the keyboard has just reached would take it away.
      if (phone.sheet !== sheet) {
        phone.closeSheet();
        if (sheet && !phone.el.contains(document.activeElement)) openSheetQuietly(sheet);
      }
      render();
    },
  });
}
