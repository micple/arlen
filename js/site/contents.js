/**
 * Contents: the cover, the chapters, all features, the language and the theme.
 * Narrow or touch windows: a modal bottom sheet that follows the finger. With a mouse: a panel that rises from the dock.
 *
 * State changes at once and motion only shows it. Buttons use CSS transitions; a drag writes `transform`
 * itself and a spring finishes it at the finger's speed; release() hands the position back to CSS.
 */
import { appTIn } from '../app/index.js';
import { animate, spring } from '../../vendor/motion.js';
import { refocusOnTheWay } from './scroll.js';

/** Read from the page, so the list cannot disagree with it: the sections in their order, each number from the chapter's own label. */
const sections = [...document.querySelectorAll('#cover, .chapter[id], #features')];
const numberOf = (section) => section.querySelector('.chapter__label')?.textContent.match(/\d+/)?.[0].padStart(2, '0') ?? '';
/** These two go by another name here than their headline. */
const NAMES = { cover: { en: 'Cover', pl: 'Okładka' }, features: { en: 'Features', pl: 'Funkcje' } };
const FLICK = 400; // px per second
const SLOP = 8;
const CUT = 0.7; // of a row: how much of the last one shows when more follows
const CLOSE_AT = 0.45; // of the sheet's height
const desktop = matchMedia('(min-width: 768px) and (hover: hover) and (pointer: fine)');

const listeners = new Set();
/** For the dock: contents.open(), close(), toggle(), isOpen, onChange(fn). Does nothing until mounted. */
export const contents = {
  isOpen: false,
  opener: null,
  open() {},
  close() {},
  toggle() { if (contents.isOpen) contents.close(); else contents.open(); },
  onChange(fn) { listeners.add(fn); return () => listeners.delete(fn); },
};

/* ---------- a row of choices, shared with the chapter `yours` ---------- */

let groups = 0;
/**
 * Native radio buttons drawn as pills: one tab stop, arrow keys, real taps.
 * options: [{ value, label: () => text, lang? }]; labelledby = id of the visible label.
 */
export function createChoice({ options, labelledby, onChoose }) {
  const name = `choice-${++groups}`;
  const el = document.createElement('div');
  el.className = 'choice';
  el.setAttribute('role', 'radiogroup');
  el.setAttribute('aria-labelledby', labelledby);
  const rows = options.map((option) => {
    const label = document.createElement('label');
    label.className = 'choice__item';
    const input = document.createElement('input');
    input.type = 'radio';
    input.name = name;
    input.value = option.value;
    input.className = 'choice__input';
    input.addEventListener('change', () => { if (input.checked) onChoose(option.value); });
    const text = document.createElement('span');
    text.className = 'choice__text';
    if (option.lang) text.lang = option.lang;
    label.append(input, text);
    el.append(label);
    return { option, input, text };
  });
  return {
    el,
    relabel() { for (const { option, text } of rows) text.textContent = option.label(); },
    select(value) { for (const { option, input } of rows) input.checked = option.value === value; },
  };
}

/** The app's three theme names, in the app's order and in the page's language. */
export const themeOptions = (lang) => ['dark', 'light', 'system'].map((value) => ({
  value, label: () => appTIn(lang(), `settings_theme_${value}`),
}));

/* ---------- the sheet ---------- */

const MARKER = '<svg width="10" height="10" viewBox="0 0 10 10" fill="currentColor" aria-hidden="true"><path d="M2 .9v8.200c0 .4.4.6.7.4l6.300-4.100a.5.5 0 0 0 0-.8L2.700.5C2.400.3 2 .5 2 .9z"/></svg>';

export default function mount({ root, t, lang, onLang, prefs, reducedMotion, goTo }) {
  const scrim = document.createElement('div');
  scrim.className = 'contents-scrim';
  const panel = document.createElement('div');
  panel.className = 'contents';
  panel.id = 'contents';
  panel.setAttribute('role', 'dialog');
  panel.setAttribute('aria-labelledby', 'contents-title');
  panel.innerHTML = `
<div class="contents__head" data-grab>
  <span class="contents__handle" aria-hidden="true"></span>
  <p class="contents__title display" id="contents-title"></p>
  <button type="button" class="contents__close"></button>
</div>
<div class="contents__scroll">
  <nav aria-labelledby="contents-title"><ol class="contents__list"></ol></nav>
  <div class="contents__set"><span class="contents__name" id="contents-language"></span></div>
  <div class="contents__set"><span class="contents__name" id="contents-theme"></span></div>
</div>`;
  const $ = (name) => panel.querySelector(`.contents__${name}`);
  const [head, title, closeButton, scroller, list] = ['head', 'title', 'close', 'scroll', 'list'].map($);
  const [languageRow, themeRow] = panel.querySelectorAll('.contents__set');

  const links = sections.map((section) => {
    const { id } = section;
    const row = document.createElement('li');
    const link = document.createElement('a');
    link.className = 'contents__link';
    link.href = `#${id}`;
    link.draggable = false;
    link.innerHTML = `<span class="contents__number" aria-hidden="true"><b>${numberOf(section)}</b>${MARKER}</span><span class="contents__chapter display"></span>`;
    link.addEventListener('click', (event) => {
      if (event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      close(); // unlocks the page first, so it can travel; the focus passes the opener, so that Back finds it there
      goTo(id);
    });
    row.append(link);
    list.append(row);
    return link;
  });

  const language = createChoice({
    labelledby: 'contents-language',
    options: [{ value: 'en', label: () => 'English', lang: 'en' }, { value: 'pl', label: () => 'Polski', lang: 'pl' }],
    onChoose: (siteLang) => prefs.set({ siteLang }),
  });
  const theme = createChoice({
    labelledby: 'contents-theme', options: themeOptions(lang), onChoose: (value) => prefs.set({ theme: value }),
  });
  languageRow.append(language.el);
  themeRow.append(theme.el);
  root.append(scrim, panel);

  function relabel() {
    title.textContent = t({ en: 'Contents', pl: 'Spis treści' });
    closeButton.textContent = t({ en: 'Close', pl: 'Zamknij' });
    languageRow.firstElementChild.textContent = t('lang.label');
    themeRow.firstElementChild.textContent = appTIn(lang(), 'settings_theme');
    // Plain spaces: with a large text size a row has several lines and must be free to break.
    links.forEach((link, i) => { link.lastElementChild.textContent = t(NAMES[sections[i].id] ?? `${sections[i].id}.title`).replaceAll('\u00a0', ' '); });
    language.relabel();
    theme.relabel();
    if (contents.isOpen) measure();
  }
  function select() {
    const { siteLang, theme: choice } = prefs.get();
    language.select(siteLang);
    theme.select(choice);
  }
  relabel();
  select();
  onLang(relabel);
  prefs.subscribe(select);

  /* ---- where the visitor is: the section under a line across the middle of the window ---- */

  let here = null;
  const place = new IntersectionObserver((entries) => {
    for (const { target, isIntersecting } of entries) {
      if (isIntersecting) here = target.id; else if (here === target.id) here = null;
    }
    links.forEach((link, i) => {
      if (sections[i].id === here) link.setAttribute('aria-current', 'true'); else link.removeAttribute('aria-current');
    });
  }, { rootMargin: '-45% 0px -55% 0px' });
  for (const section of sections) place.observe(section);

  /* ---- open and close ---- */

  let modal = false; // the open sheet holds the page still
  function hold(on) {
    if (modal === on) return;
    modal = on;
    document.documentElement.classList.toggle('is-held', on);
    for (const el of document.querySelectorAll('.skip, #main, #back, .dock')) el.inert = on;
    if (on) panel.setAttribute('aria-modal', 'true'); else panel.removeAttribute('aria-modal');
  }
  /** Which edges of the list have more behind them: they fade (chrome.css). */
  function edges() {
    const { scrollTop, clientHeight, scrollHeight } = scroller;
    scroller.toggleAttribute('data-more-above', scrollTop > 1);
    scroller.toggleAttribute('data-more-below', scrollTop + clientHeight < scrollHeight - 1);
  }
  /**
   * Without a list to scroll, the whole sheet can be dragged. A list that scrolls must look like one: the sheet gives up
   * a few pixels of its height, so that its lower edge never falls between two rows but cuts one. `from`: the row to begin with.
   */
  function measure(from) {
    panel.style.maxHeight = '';
    const fits = scroller.scrollHeight <= scroller.clientHeight + 1;
    panel.toggleAttribute('data-fits', fits);
    if (!fits) {
      const cutAt = (row) => row.offsetTop - scroller.offsetTop + row.offsetHeight * CUT;
      if (from !== undefined) scroller.scrollTop = from > 0 ? cutAt(links[from - 1]) : 0;
      const edge = scroller.scrollTop + scroller.clientHeight;
      const last = [...links, languageRow, themeRow].findLast((row) => cutAt(row) <= edge);
      if (last && edge < scroller.scrollHeight - 1) panel.style.maxHeight = `${panel.offsetHeight - (edge - cutAt(last))}px`;
    }
    edges();
  }
  scroller.addEventListener('scroll', edges, { passive: true });

  function change(open) {
    contents.isOpen = open;
    panel.toggleAttribute('data-open', open);
    scrim.toggleAttribute('data-open', open);
    hold(open && !desktop.matches);
    for (const fn of listeners) fn(open);
  }
  function open(from = document.activeElement) {
    if (contents.isOpen) return;
    if (from !== document.body) contents.opener = from; // focus goes back there
    release();
    const current = links.find((link) => link.hasAttribute('aria-current')) ?? links[0];
    // A list taller than its room opens with two rows of context above the current chapter, like the app's.
    measure(Math.max(0, links.indexOf(current) - 2));
    change(true);
    current.focus({ preventScroll: true });
  }
  function close({ focus = true, settle = true } = {}) {
    if (!contents.isOpen) return;
    if (settle) release();
    const inside = panel.contains(document.activeElement);
    change(false);
    if (focus && inside) refocusOnTheWay(contents.opener, panel); // the opener may be out of sight by now, or gone with the dock
  }
  contents.open = open;
  contents.close = close;

  // Any link or button on the page can open it: <a href="#contents" data-open-contents>.
  document.addEventListener('click', (event) => {
    const from = event.target instanceof Element && event.target.closest('[data-open-contents]');
    if (!from || event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    open(from);
  });
  closeButton.addEventListener('click', () => close());
  scrim.addEventListener('click', () => close());
  scrim.addEventListener('wheel', (event) => event.preventDefault(), { passive: false });
  document.addEventListener('keydown', (event) => {
    if (!contents.isOpen) return;
    if (event.key === 'Escape') { event.preventDefault(); close(); return; }
    if (event.key !== 'Tab' || !modal) return;
    // The page is inert; this only keeps Tab from leaving for the browser's own bar.
    const stops = [closeButton, ...links, ...panel.querySelectorAll('input:checked')];
    const [first, last] = [stops[0], stops.at(-1)];
    if (event.shiftKey ? document.activeElement === first : document.activeElement === last) {
      event.preventDefault();
      (event.shiftKey ? last : first).focus();
    }
  });
  // On a desktop the panel is not modal: a press or focus elsewhere puts it away.
  const elsewhere = (target) => contents.isOpen && !modal && target instanceof Node && !root.contains(target);
  document.addEventListener('pointerdown', (event) => { // a showcase's touch dot is not the visitor
    if (event.isTrusted && elsewhere(event.target)) close({ focus: false });
  }, { capture: true });
  document.addEventListener('focusin', (event) => { if (elsewhere(event.target)) close({ focus: false }); });
  desktop.addEventListener('change', () => { close(); release(); });
  addEventListener('resize', () => { if (contents.isOpen) measure(); });

  /* ---- drag ---- */

  let grab = null; // { id, start, from, moved, samples, slop }
  let run = null; // the spring after a release
  let y = 0;

  const height = () => panel.offsetHeight || 1;
  const currentY = () => new DOMMatrixReadOnly(getComputedStyle(panel).transform).m42;
  /** Past its open place the sheet gives less and less, never more than 48 px. */
  const resist = (d) => (d >= 0 ? d : -48 * (1 - 1 / (1 - d / 110)));
  /** The finger's distance that puts the sheet at `y`: the way back from resist(). */
  const pullFor = (y) => (y >= 0 ? y : 110 * (1 - 48 / Math.max(1, 48 + y)));

  function paint(value) {
    y = value;
    panel.style.transform = `translateY(${value.toFixed(2)}px)`;
    scrim.style.opacity = String(Math.min(1, Math.max(0, 1 - value / height())));
  }
  /** Gives the sheet back to CSS, which continues from where it is; `arrived`: it is there already. */
  function release({ arrived = false } = {}) {
    run?.stop();
    run = null;
    grab = null;
    if (!panel.style.transform) return;
    panel.getBoundingClientRect(); // makes the present place the start of the transition
    for (const el of [panel, scrim]) {
      if (arrived) el.style.transition = 'none';
      el.classList.remove('is-dragged');
      el.style.transform = '';
      el.style.opacity = '';
    }
    if (!arrived) return;
    panel.getBoundingClientRect();
    for (const el of [panel, scrim]) el.style.transition = '';
  }
  function take(start) {
    const now = currentY();
    const opacity = getComputedStyle(scrim).opacity;
    run?.stop();
    run = null;
    grab.moved = true;
    grab.start = start;
    grab.from = pullFor(now); // also above its open place, on the way back from an over-pull
    panel.classList.add('is-dragged');
    scrim.classList.add('is-dragged');
    scrim.style.opacity = opacity;
    try { panel.setPointerCapture(grab.id); } catch { /* a scripted pointer */ }
    paint(now);
    if (!contents.isOpen) { change(true); closeButton.focus({ preventScroll: true }); } // caught on its way out
  }

  panel.addEventListener('pointerdown', (event) => {
    if (desktop.matches || grab || event.button > 0 || !event.isPrimary) return;
    const moving = Boolean(run) || panel.getAnimations().length > 0;
    const handle = head.contains(event.target) && !closeButton.contains(event.target);
    if (!handle && !panel.hasAttribute('data-fits') && contents.isOpen && !run) return; // the list scrolls instead
    grab = { id: event.pointerId, start: event.clientY, from: 0, moved: false, samples: [], slop: handle ? 1 : SLOP };
    // It is moving, so touching it holds it. While it opens by itself, its rows can already be pressed.
    if (run || (moving && (handle || !contents.isOpen))) take(event.clientY);
  });
  panel.addEventListener('pointermove', (event) => {
    if (event.pointerId !== grab?.id) return;
    if (!grab.moved) {
      const d = event.clientY - grab.start;
      if (Math.abs(d) < grab.slop) return;
      take(grab.start + (grab.slop > 1 ? Math.sign(d) * grab.slop : 0));
    }
    const raw = grab.from + event.clientY - grab.start;
    grab.samples.push([event.timeStamp, raw]);
    while (grab.samples.length > 2 && event.timeStamp - grab.samples[0][0] > 100) grab.samples.shift();
    paint(resist(raw));
  });
  function drop(event) {
    if (event.pointerId !== grab?.id) return;
    const { moved, samples } = grab;
    grab = null;
    if (!moved) return;
    swallowClick();
    const [first, last] = [samples[0], samples.at(-1)];
    const held = !last || event.timeStamp - last[0] > 80; // the finger stopped before it lifted
    const time = last ? last[0] - first[0] : 0;
    const velocity = held || time <= 0 ? 0 : ((last[1] - first[1]) / time) * 1000;
    const leave = event.type === 'pointerup' && (velocity > FLICK || (y > height() * CLOSE_AT && velocity > -FLICK / 2));
    if (reducedMotion()) {
      if (leave) close(); else release();
      return;
    }
    if (leave) close({ settle: false }); // the state changes now, the spring only shows it
    const to = leave ? height() : 0;
    let mine = null;
    mine = animate(y, to, {
      type: spring, visualDuration: 0.32, bounce: 0, velocity: y < 0 ? 0 : velocity, restDelta: 0.5, restSpeed: 5,
      onUpdate(value) {
        if (mine && run !== mine) return; // taken over
        paint(value);
        if (leave && value >= to - 1) queueMicrotask(() => { if (mine && run === mine) release({ arrived: true }); }); // out of sight
      },
      onComplete() { if (run === mine) release({ arrived: true }); },
    });
    run = mine;
  }
  panel.addEventListener('pointerup', drop);
  panel.addEventListener('pointercancel', drop);
  // Says plainly that this movement is not the browser's: otherwise it may take a flick for a page fling
  // and use up the next tap to stop it.
  panel.addEventListener('touchmove', (event) => { if (grab?.moved && event.cancelable) event.preventDefault(); }, { passive: false });
  panel.addEventListener('dragstart', (event) => event.preventDefault());

  /** The click that ends a drag is not a choice. */
  function swallowClick() {
    const eat = (event) => { event.stopPropagation(); event.preventDefault(); };
    panel.addEventListener('click', eat, { capture: true });
    setTimeout(() => panel.removeEventListener('click', eat, { capture: true }), 0);
  }
}
