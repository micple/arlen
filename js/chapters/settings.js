/**
 * Chapter 14, "Settings, if you want them": the app's Settings screen on the phone, and on the page the list of everything that
 * can be set, each with its value of this moment. Both draw SETTINGS in js/app/screens/settings.js; a row finds its
 * setting on the phone, and the phone is where it is changed.
 */
import { announce, appTIn, createPhone, engine, setAttr, setText } from '../app/index.js';
import { forgetPending, onSettings, resetSettings, revealSetting, SETTINGS, settingsPage } from '../app/screens/settings.js';

const TEXT = {
  list: { en: 'Settings you can try here', pl: 'Ustawienia do wypróbowania' },
  hint: { en: 'Press a setting to find it on the phone.', pl: 'Naciśnij, a telefon pokaże to ustawienie.' },
  changed: { en: ', changed', pl: ', zmienione' },
  reset: { en: 'Back to the app’s defaults', pl: 'Przywróć ustawienia domyślne' },
  done: { en: 'All settings are back to the app’s defaults.', pl: 'Przywrócono wszystkie ustawienia domyślne.' },
  player: { en: 'See the player', pl: 'Zobacz odtwarzacz' },
  settings: { en: 'Back to Settings', pl: 'Wróć do ustawień' },
};
const SAY = {
  start: { en: 'You open the “Listening” page.', pl: 'Wchodzisz na stronę „Słuchanie”.' },
  skip: { en: 'Skip forward 60 seconds instead of 30.', pl: 'Przewijasz teraz o 60 sekund zamiast 30.' },
  sixty: { en: 'And the button already says 60.', pl: 'Na przycisku też jest już 60.' },
  bar: { en: 'Now the wave, for the whole book.', pl: 'Fala ma pokazywać całą książkę.' },
  whole: { en: 'And there it is, from start to finish.', pl: 'I już pokazuje, od początku do końca.' },
};

export default function mount(ctx) {
  const { root, stage, slot, t, lang } = ctx;
  const words = (key, ...args) => appTIn(lang(), key, ...args);

  const holder = document.createElement('div');
  holder.className = 'stage-phone';
  stage.replaceChildren(holder);
  const phone = createPhone(holder, { screen: 'settings', fit: 'height', fitMargin: 112 });

  /* ---- the list ---- */

  const panel = document.createElement('div');
  panel.className = 'setup';
  panel.innerHTML = `<ul class="setup__list">${SETTINGS.map(() => '<li><button type="button" class="setup__row"><span class="setup__name"></span><span class="setup__value"><i aria-hidden="true"></i><span></span><span class="visually-hidden"></span></span></button></li>').join('')}<li class="setup__foot"><span class="setup__hint"></span><button type="button" class="setup__reset"></button></li></ul>`;
  const list = panel.firstElementChild;
  const [hint, reset] = list.lastElementChild.children;
  const rows = SETTINGS.map((setting, i) => {
    const button = list.children[i].firstElementChild;
    const [name, value] = button.children;
    button.addEventListener('click', (event) => find(setting.id, button, event.detail === 0));
    return { setting, button, name, value: value.children[1], mark: value.children[0], said: value.children[2] };
  });

  let cameFrom = null; // the row a keyboard user pressed; Escape on the phone goes back to it
  function find(id, row, byKey) {
    cameFrom = byKey ? row : null;
    // In one column the phone is further down: the page goes there first, so that the mark is seen.
    revealSetting(phone, id, { focus: byKey, instant: apart() });
    show(id);
    if (!byKey) meet(phone.el.querySelector(`[data-setting="${id}"]`));
  }
  /* The entry whose setting the phone has in view: the last one found from here or used there. */
  let shown = null;
  function show(id) {
    if (shown === id) return;
    shown = id;
    for (const { setting, button } of rows) setAttr(button, 'data-now', setting.id === id);
  }
  phone.el.addEventListener('click', (event) => {
    const box = event.target.closest('[data-setting]');
    if (box) show(box.dataset.setting);
    else if (shown) setTimeout(() => { if (!phone.el.querySelector(`[data-setting="${shown}"]`)) show(null); }); // another page of Settings
  });
  phone.on('screen', () => { if (phone.screen !== 'settings') show(null); });
  let gliding = 0;
  phone.el.addEventListener('scroll', () => { // it has been scrolled away
    clearTimeout(gliding);
    gliding = setTimeout(() => {
      const box = shown && phone.el.querySelector(`[data-setting="${shown}"]`)?.getBoundingClientRect();
      const view = box && scroller().getBoundingClientRect();
      if (view && (box.bottom < view.top + 24 || box.top > view.bottom - 24)) show(null);
    }, 200);
  }, { capture: true, passive: true });
  const apart = () => { const { top, bottom } = phone.el.getBoundingClientRect(); return top > innerHeight - 200 || bottom < 200; };
  /** Moves the page only when the setting is not in the part of the window that the dock leaves free. */
  function meet(el) {
    const { top, bottom } = el.getBoundingClientRect();
    const box = phone.el.getBoundingClientRect();
    // While the phone's own list is still gliding, its middle is where the setting will be.
    const [a, b] = top < box.top || bottom > box.bottom ? [box.top + box.height / 2 - 100, box.top + box.height / 2 + 100] : [top, bottom];
    const low = innerHeight - 96;
    if (a >= 16 && b <= low) return;
    scrollBy({ top: (a + b - low) / 2, behavior: ctx.reducedMotion() ? 'instant' : 'smooth' });
  }
  phone.on('back', () => {
    if (!cameFrom || !phone.el.contains(document.activeElement)) return true;
    cameFrom.focus();
    cameFrom = null;
    return false;
  });

  reset.addEventListener('click', () => {
    const had = document.activeElement === reset;
    resetSettings();
    announce(t(TEXT.done));
    if (had) rows[0].button.focus({ preventScroll: true }); // the button has nothing left to do and goes
  });

  /* ---- the way to the player and back, next to "Show me" ---- */

  const toggle = document.createElement('button');
  toggle.type = 'button';
  toggle.className = 'button button--quiet setup__toggle';
  toggle.innerHTML = '<span></span><span></span>';
  const drawToggle = () => {
    const on = phone.screen === 'settings';
    [TEXT.player, TEXT.settings].forEach((label, i) => {
      setText(toggle.children[i], t(label));
      toggle.children[i].toggleAttribute('data-on', on === (i === 0));
    });
  };
  phone.on('screen', drawToggle);

  function draw() {
    let changed = 0;
    for (const { setting, name, value, mark, said } of rows) {
      const now = setting.get();
      const differs = now !== setting.def;
      changed += differs;
      setText(name, words(setting.name));
      setText(value, setting.text(words, now));
      setAttr(mark, 'data-on', differs);
      setText(said, differs ? t(TEXT.changed) : '');
    }
    setAttr(list, 'data-changed', changed > 0);
  }
  function drawText() {
    setAttr(list, 'aria-label', t(TEXT.list));
    setText(hint, t(TEXT.hint));
    setText(reset, t(TEXT.reset));
    drawToggle();
    draw();
  }
  drawText();
  ctx.onLang(drawText);
  onSettings(draw);
  slot('setup').append(panel);

  /* ---- showcase ---- */

  const scroller = () => phone.el.querySelector('.ap-view:not([inert]) .se-scroll') ?? phone.el.querySelector('.se-scroll');
  let was = null; // what the phone showed before a run
  const demo = ctx.showcase({
    view: phone.el,
    async run(signal, { caption }) {
      was = { screen: phone.screen, page: scroller()?.dataset.page, top: scroller()?.scrollTop ?? 0 };
      const s = phone.script(signal);
      try {
        phone.closeSheet();
        phone.show('settings');
        settingsPage(phone, 'home');
        engine.setTimeScale(1);
        engine.setSkip('forward', 30);
        engine.setProgressScope('chapter');
        await s.wait(900);
        await s.tap('settings-listening');
        caption(SAY.start);
        await s.wait(1100);
        await s.tap('forward-60');
        caption(SAY.skip);
        await s.wait(1500);
        await s.tap('close-settings'); // the app's own way: the first page, the library, then the player
        await s.tap('close-settings');
        await s.wait(300);
        // The book stands on the library's card or, with the card out of sight, at its foot; with every folder removed it is not there.
        const way = ['continue-player', 'mini'].find((act) => phone.el.querySelector(`.ap-view:not([inert]) [data-act="${act}"]`)?.getClientRects().length);
        if (way) await s.tap(way); else phone.show('player');
        caption(SAY.sixty);
        await s.wait(900);
        await s.tap('skip-forward');
        await s.wait(1700);
        phone.show('settings');
        await s.wait(300);
        await s.tap('settings-listening');
        await s.wait(300);
        await s.tap('progress-book');
        caption(SAY.bar);
        await s.wait(1500);
        phone.show('player');
        caption(SAY.whole);
        await s.wait(2600);
      } finally { s.done(); }
    },
    reset() {
      forgetPending();
      show(null);
      if (!was) return;
      const { screen, page = 'home', top } = was;
      was = null;
      phone.closeSheet();
      phone.show(screen);
      if (screen === 'settings') { settingsPage(phone, page); scroller().scrollTop = top; }
    },
  });
  const oneColumn = matchMedia('(max-width: 699.98px)');
  toggle.addEventListener('click', (event) => {
    demo.stop(); // the toggle stands beside "Show me", so the runner takes it for its own
    phone.closeSheet();
    const toPlayer = phone.screen === 'settings';
    phone.show(toPlayer ? 'player' : 'settings');
    if (!oneColumn.matches && !apart()) return; // the phone is beside the words
    if (event.detail === 0) { // the focus goes along, or it would stay on a button out of sight
      cameFrom = toggle;
      phone.el.querySelector(`.ap-view:not([inert]) [data-act="${toPlayer ? 'skip-forward' : 'close-settings'}"]`).focus();
      return;
    }
    // The player's buttons are at its foot, just above the dock; Settings begins at the top.
    const { top, bottom } = phone.el.querySelector('.ap-device').getBoundingClientRect();
    scrollBy({ top: toPlayer ? bottom - (innerHeight - 88) : top - 16, behavior: ctx.reducedMotion() ? 'instant' : 'smooth' });
  });
  root.querySelector('.showcase__button').after(toggle);

  root.classList.add('is-ready');
}
