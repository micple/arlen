/**
 * Chapter 8, "Pick a color and language": theme, accent and interface language, on the real page and the real replica.
 * The phone stands on the page of its own Settings where the same three are chosen.
 * The choices are the site's own preferences; everything on the page already follows them.
 */
import { appTIn, createPhone } from '../app/index.js';
import { APP_LANGUAGES, loadAppLanguage } from '../app/strings/langs/index.js';
import { settingsPage } from '../app/screens/settings.js';
import { createChoice, themeOptions } from '../site/contents.js';

const ACCENTS = [ // the app's order and names
  ['amber', 'settings_accent_amber'], ['arlen', 'settings_accent_default'], ['sage', 'settings_accent_sage'],
  ['plum', 'settings_accent_plum'], ['rose', 'settings_accent_rose'],
];
const speaks = (en, pl) => ({ en: `And now it is all in ${en}.`, pl: `A teraz wszystko po ${pl}.` });
const GREEK = [['el', speaks('Greek', 'grecku')], ['cy', speaks('Welsh', 'walijsku')]]; // for the showcase
const LATIN = [['cs', speaks('Czech', 'czesku')], ['ca', speaks('Catalan', 'katalońsku')]];
const ALONE = new Set(['player', 'library', 'whatnext', 'stats', 'profile']); // screens that open without being told anything
const CHECK = '<svg class="accent__check" width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m3.500 8.400 3 3 6-6.800"/></svg>';

export default function mount(ctx) {
  const { stage, t, lang, onLang, prefs, reducedMotion } = ctx;
  const looks = document.createElement('div');
  looks.className = 'yours__looks';
  looks.innerHTML = '<p class="yours__name" id="yours-theme"></p><p class="yours__name"><span id="yours-accent"></span><span class="yours__chosen" aria-hidden="true"></span></p>';
  const [themeName, accentRow] = looks.children;
  const [accentName, chosenName] = accentRow.children;
  const phoneBox = document.createElement('div');
  phoneBox.className = 'yours__phone';
  const words = document.createElement('div');
  words.className = 'yours__languages';
  words.innerHTML = '<div class="yours__head"><p class="yours__name" id="yours-language"></p><button type="button" class="yours__back"></button></div><p class="yours__list" role="group" aria-labelledby="yours-language"></p>';
  const [head, list] = words.children;
  const [languageName, back] = head.children;
  const touch = document.createElement('div');
  touch.className = 'yours__touch';
  touch.setAttribute('aria-hidden', 'true');

  /* ---- theme ---- */

  const theme = createChoice({
    labelledby: 'yours-theme', options: themeOptions(lang), onChoose: (value) => prefs.set({ theme: value }),
  });
  themeName.after(theme.el);

  /* ---- accent ---- */

  const accents = document.createElement('div');
  accents.className = 'accents';
  accents.setAttribute('role', 'radiogroup');
  accents.setAttribute('aria-labelledby', 'yours-accent');
  const swatches = ACCENTS.map(([value, key]) => {
    const label = document.createElement('label');
    label.className = 'accent';
    label.innerHTML = `<input class="accent__input" type="radio" name="yours-accent" value="${value}"><span class="accent__swatch" data-accent="${value}">${CHECK}</span><span class="accent__name"></span>`;
    const [input, , name] = label.children;
    input.addEventListener('change', () => { if (input.checked) prefs.set({ accent: value }); });
    accents.append(label);
    return { value, key, input, name, swatch: label.children[1] };
  });
  accentRow.after(accents);

  /* ---- languages: one paragraph, one tab stop, arrow keys ---- */

  let wanted = 0;
  const buttons = APP_LANGUAGES.map(({ code, tag, name }, i) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'language';
    button.lang = tag;
    button.textContent = name;
    button.tabIndex = -1;
    button.addEventListener('click', () => choose(code));
    const piece = document.createElement('span'); // keeps the comma with its word
    piece.className = 'yours__piece';
    piece.append(button, i < APP_LANGUAGES.length - 1 ? ',' : '.');
    list.append(piece, ' ');
    return button;
  });
  // Several of Inter's files (Greek, Cyrillic, accents) are first needed here; until they arrive the lines may break elsewhere.
  list.classList.add('is-setting');
  const set = () => list.classList.remove('is-setting');
  document.fonts.load('1rem Inter', list.textContent).then(set, set);
  setTimeout(set, 3000);
  /** The last choice wins, whichever file arrives first. */
  async function choose(code) {
    const mine = ++wanted;
    const ready = code === null || await loadAppLanguage(code);
    if (mine === wanted && ready) prefs.set({ appLang: code });
  }
  const current = () => prefs.get().appLang ?? lang();
  function rove(button) {
    for (const other of buttons) other.tabIndex = other === button ? 0 : -1;
  }
  list.addEventListener('focusin', (event) => { if (buttons.includes(event.target)) rove(event.target); });
  list.addEventListener('keydown', (event) => {
    const i = buttons.indexOf(event.target);
    if (i < 0 || event.altKey || event.ctrlKey || event.metaKey) return;
    let next = null;
    if (event.key === 'ArrowRight') next = buttons[(i + 1) % buttons.length];
    else if (event.key === 'ArrowLeft') next = buttons.at(i - 1);
    else if (event.key === 'Home') [next] = buttons;
    else if (event.key === 'End') next = buttons.at(-1);
    else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') next = onNextLine(event.target, event.key === 'ArrowDown');
    else return;
    event.preventDefault();
    next?.focus();
  });
  /** The nearest name on the line below or above. */
  function onNextLine(from, down) {
    const at = from.getBoundingClientRect();
    const x = at.left + at.width / 2;
    let best = null;
    for (const button of buttons) {
      const r = button.getBoundingClientRect();
      const lines = Math.round((r.top - at.top) / at.height * 2) / 2;
      if (down ? lines <= 0.25 : lines >= -0.25) continue;
      const score = Math.abs(r.top - at.top) * 100 + Math.abs(r.left + r.width / 2 - x);
      if (!best || score < best.score) best = { button, score };
    }
    return best?.button;
  }
  back.addEventListener('click', () => {
    const hadFocus = document.activeElement === back;
    choose(null).then(() => { if (hadFocus) buttons.find((b) => b.tabIndex === 0)?.focus({ preventScroll: true }); });
  });

  /* ---- what is chosen ---- */

  function select() {
    const { theme: choice, accent, appLang } = prefs.get();
    theme.select(choice);
    for (const { value, key, input } of swatches) {
      input.checked = value === accent;
      if (value === accent) chosenName.textContent = appTIn(lang(), key);
    }
    const now = current();
    APP_LANGUAGES.forEach(({ code }, i) => buttons[i].setAttribute('aria-pressed', String(code === now)));
    if (!list.contains(document.activeElement)) rove(buttons[APP_LANGUAGES.findIndex((l) => l.code === now)] ?? buttons[0]);
    back.classList.toggle('is-idle', appLang === null);
  }
  function relabel() {
    themeName.textContent = appTIn(lang(), 'settings_theme');
    accentName.textContent = t({ en: 'Accent color', pl: 'Kolor akcentu' });
    languageName.textContent = t({ en: 'App language', pl: 'Język aplikacji' });
    back.textContent = t({ en: 'Same as this page', pl: 'Tak jak na stronie' });
    theme.relabel();
    for (const { key, name } of swatches) name.textContent = appTIn(lang(), key);
    select();
  }
  relabel();
  onLang(relabel);
  prefs.subscribe(select);

  stage.append(looks, phoneBox, words, touch);
  const bare = !matchMedia('(hover: hover) and (pointer: fine) and (min-width: 768px)').matches;
  // The phone leaves room for the dock, so its lower controls stay in view. Its height is --phone-height in yours.css.
  const phone = createPhone(phoneBox, { screen: 'settings', screenOptions: { page: 'appearance' }, frame: bare ? 'bare' : 'device', fit: 'height', fitMargin: 112 });
  const view = () => phone.el.querySelector('.ap-view:not([inert]) .se-scroll');
  let was = null; // what the phone showed before a run: { screen, page, top }

  /* ---- showcase ---- */

  const inView = (el) => {
    const { top, bottom } = el.getBoundingClientRect();
    return top >= 0 && bottom <= innerHeight;
  };
  /** The same touch dot as in the phones, over the page's own controls. */
  function createDot(signal, followed) {
    const dot = document.createElement('span');
    dot.className = 'yours__dot';
    touch.replaceChildren(dot);
    const gone = () => { delete dot.dataset.shown; setTimeout(() => dot.remove(), 200); };
    signal.addEventListener('abort', gone, { once: true });
    return {
      gone,
      async tap(target, control, sleep) {
        // In a run the visitor asked for, the page follows the dot (js/site/showcase.js), so it may go out of the window.
        if (followed || inView(target)) {
          const a = target.getBoundingClientRect();
          const b = touch.getBoundingClientRect();
          const place = (x, y) => { dot.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`; };
          const x = a.left - b.left + a.width / 2;
          const y = a.top - b.top + a.height / 2;
          if (reducedMotion() || !dot.hasAttribute('data-shown')) {
            delete dot.dataset.shown;
            dot.style.transitionDuration = '0ms';
            place(x + (reducedMotion() ? 0 : 28), y + (reducedMotion() ? 0 : 56));
            void dot.offsetWidth;
            dot.style.transitionDuration = '';
            dot.dataset.shown = '';
          }
          place(x, y);
          await sleep(640);
          dot.dataset.down = '';
          await sleep(140);
          delete dot.dataset.down;
        }
        control.click();
      },
    };
  }

  let asked = false; // started from the button: then the runner moves the page to wherever the dot goes
  ctx.root.querySelector('[data-showcase]')?.addEventListener('click', () => { asked = true; }, { capture: true });

  ctx.showcase({
    async run(signal, { caption, sleep }) {
      const { accent } = prefs.get();
      const byAsking = asked;
      asked = false;
      const picks = swatches.filter(({ value }) => ['sage', 'plum', 'amber'].includes(value) && value !== accent).slice(-2);
      // One column: a name from the first line of the list, close under the phone, so the page hardly moves.
      const [code, said] = (matchMedia('(max-width: 699.98px)').matches ? LATIN : GREEK).find(([c]) => c !== current());
      const button = buttons[APP_LANGUAGES.findIndex((l) => l.code === code)];
      const loading = loadAppLanguage(code);
      const dot = createDot(signal, byAsking);
      was = { screen: phone.screen, page: view()?.dataset.page, top: view()?.scrollTop ?? 0 };
      if (was.page !== 'appearance' || phone.sheet) {
        phone.closeSheet();
        phone.show('settings');
        settingsPage(phone, 'appearance');
      }
      try {
        for (const { value, key, input, swatch } of picks) {
          await dot.tap(swatch, input, sleep);
          caption({ en: `Now ${appTIn('en', key)}.`, pl: `Teraz ${appTIn('pl', key).toLocaleLowerCase('pl')}.` });
          await sleep(value === picks[0].value ? 900 : 1100);
        }
        await loading;
        signal.throwIfAborted();
        await dot.tap(button, button, sleep);
        caption(said);
        await sleep(2400);
        // The runner puts the visitor's own choices back the moment this ends (js/app/rehearsal.js).
        caption({ en: 'And back to how it was.', pl: 'I znów jak przedtem.' });
      } finally { dot.gone(); }
    },
    /** A language still on its way must not arrive after the visitor's own is back. */
    reset() {
      wanted++;
      asked = false;
      touch.replaceChildren();
      if (!was) return;
      const { screen, page = 'appearance', top } = was;
      was = null;
      phone.closeSheet();
      if (ALONE.has(screen)) { phone.show(screen); return; }
      if (phone.screen !== 'settings' || view()?.dataset.page !== page) { phone.show('settings'); settingsPage(phone, page); }
      if (view()) view().scrollTop = top;
    },
  });
}
