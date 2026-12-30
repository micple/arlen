/** The playground behind kit.html. Not part of the public kit. */
import { prefs } from '../site/prefs.js';
import { turnPages } from '../site/turn.js';
import { BOOKS, covers, createPhone, engine, FEATURED, FIXTURES, icon, isAbort, loadFixtureFromUrl, paintBackdrop, paintCover, render } from './index.js';
import { SCREEN_NAMES } from './registry-names.js';
import { AUDIOBOOKS } from './library/folders.js';
import { createLibrary, emptyLibrary } from './library/store.js';

const query = new URLSearchParams(location.search);
const $ = (id) => document.getElementById(id);
const grid = $('grid');

for (const key of ['theme', 'accent']) if (query.get(key)) prefs.set({ [key]: query.get(key) });
if (query.get('lang')) prefs.set({ siteLang: query.get('lang') });
turnPages();
const fixture = loadFixtureFromUrl();
const phones = {};
Object.assign(window, { covers, engine, phones, prefs }); // for the console and for tests

function cell(name, options, sheet) {
  const figure = document.createElement('figure');
  figure.className = 'kit-cell';
  figure.innerHTML = `<figcaption>${name}</figcaption>`;
  grid.append(figure);
  const phone = createPhone(figure, options);
  phone.el.id = `phone-${name.replaceAll(' ', '-')}`;
  phones[name] = phone;
  if (sheet) phone.openSheet(sheet);
  return phone;
}

/** Kit names → [screen, its options, what to do once it is there]. Used by the matrix and by ?only=. */
const SCREENS = {
  player: ['player'],
  launcher: ['launcher'],
  library: ['library'],
  'library-list': ['library', { layout: 'list' }],
  empty: ['empty', { library: createLibrary({ folders: false }) }],
  picker: ['picker'],
  'picker-ask': ['picker', {}, async (phone) => { for (const act of [`folder-${AUDIOBOOKS.toLowerCase()}`, 'use-folder']) phone.el.querySelector(`[data-act="${act}"]`).click(); }],
  search: ['search', {}, (phone) => {
    const field = phone.el.querySelector('[data-act="search-field"]');
    field.value = 'the';
    field.dispatchEvent(new InputEvent('input', { bubbles: true }));
  }],
  book: ['book', { bookId: 'treasure-island' }],
  car: ['car'],
};
for (const name of ['whatnext', 'stats', 'settings', 'profile']) SCREENS[name] = [name];
function whenDrawn(phone, then) {
  if (!then) return;
  if (phone.screen) { then(phone); return; }
  const off = phone.on('screen', () => { off(); queueMicrotask(() => then(phone)); });
}

/** Sixteen covers in the three sizes that matter, a wash and a landscape behind one, by day and by night. */
function strip(theme) {
  const box = document.createElement('section');
  box.className = 'kit-strip';
  box.dataset.theme = theme;
  box.innerHTML = '<div class="kit-covers"></div><div class="kit-behind"></div>';
  const [all, behind] = box.children;
  for (const book of BOOKS) {
    const item = document.createElement('figure');
    item.innerHTML = '<span class="is-tile"></span><span class="is-row"></span><span class="is-mini"></span><figcaption></figcaption>';
    for (const slot of item.querySelectorAll('span')) paintCover(slot, book);
    item.lastElementChild.textContent = `${covers.of(book).design} ${book.title}`;
    all.append(item);
  }
  const lesson = { title: 'Orbit of Silence', author: 'Jan Nowak' };
  for (const [place, book, opts] of [
    ['card', BOOKS[0], {}], ['card', lesson, { drawn: true }], ['card', { title: 'Północny brzeg', author: 'Anna Las' }, { drawn: true }],
    ['player', BOOKS[0], {}], ['player', lesson, { drawn: true }], ['player', { title: 'Północny brzeg', author: 'Anna Las' }, { drawn: true }],
    ['page', BOOKS[4], {}],
  ]) {
    const back = document.createElement('div');
    back.className = `is-${place}`;
    paintBackdrop(back, book, { place, ...opts });
    if (place !== 'card' || !opts.drawn) { const slot = document.createElement('span'); paintCover(slot, book, opts); back.append(slot); }
    behind.append(back);
  }
  grid.append(box);
}

/** The shared components of app.css, once each. */
function parts(theme) {
  const box = document.createElement('section');
  box.className = 'kit-strip';
  box.dataset.theme = theme;
  box.innerHTML = '<div class="ap-root kit-parts"></div>';
  render(box.firstElementChild, `
<div class="ap-brand"><p class="ap-t-headline-medium">Arlen</p></div><p class="ap-eyebrow">JUST ADDED · 2</p><p class="ap-heading">How would you like to organize your books?</p><p class="ap-hint">Each selected folder gets its own shelf.</p>
<div class="kit-line"><button type="button" class="ap-btn ap-filled">Resume</button><button type="button" class="ap-btn ap-outlined">Outlined</button><button type="button" class="ap-btn ap-text-btn">Text</button><button type="button" class="ap-btn ap-filled is-danger">Remove</button></div>
<button type="button" class="ap-btn ap-wide is-primary">${icon('download', 18)}Primary</button><button type="button" class="ap-btn ap-wide">${icon('folder', 18)}Quiet</button>
<div class="kit-line"><button type="button" class="ap-btn ap-circle" aria-label="Filter">${icon('filter', 20)}</button><button type="button" class="ap-btn ap-circle ap-plain" aria-label="Search">${icon('search', 20)}</button><button type="button" class="ap-btn ap-circle ap-plain is-soft" aria-label="Play">${icon('play', 20)}</button><button type="button" class="ap-btn ap-circle ap-plain" aria-label="Off" aria-disabled="true">${icon('share', 20)}</button></div>
<div class="kit-line"><button type="button" class="ap-btn ap-filter" aria-pressed="true"><span>All</span></button><button type="button" class="ap-btn ap-filter" aria-pressed="false"><span>${icon('heart', 15)}Favorites</span></button><button type="button" class="ap-btn ap-chip" aria-pressed="true">${icon('check', 18)}Chosen</button><button type="button" class="ap-btn ap-chip" aria-pressed="false">Chip</button></div>
<div class="kit-line"><div class="ap-switcher" style="width:196px"><button type="button" aria-pressed="true">Chapter</button><button type="button" aria-pressed="false">Book</button></div><div class="ap-layout" role="radiogroup" aria-label="View"><button type="button" role="radio" aria-checked="true" aria-label="Grid"><span>${icon('grid', 20)}</span></button><button type="button" role="radio" aria-checked="false" aria-label="List"><span>${icon('list', 20)}</span></button></div></div>
<button type="button" class="ap-switch-row is-simple" role="switch" aria-checked="true"><span>On</span><i class="ap-switch"></i></button><button type="button" class="ap-switch-row is-simple" role="switch" aria-checked="false"><span>Off</span><i class="ap-switch"></i></button>
<button type="button" class="ap-pick" role="checkbox" aria-checked="true"><i class="ap-box"></i>Checked</button><button type="button" class="ap-pick" role="checkbox" aria-checked="false"><i class="ap-box"></i>Unchecked</button><div role="radiogroup" aria-label="Radio"><button type="button" class="ap-pick" role="radio" aria-checked="true"><i class="ap-ring"></i>Radio</button></div>
<span class="ap-progress" style="--p:.34"><i></i></span><span class="ap-linear" style="--p:.6"><i></i></span><span class="ap-spinner"></span>
<div class="ap-field" style="--field:var(--app-bg)"><input id="kit-field-${theme}" type="text" value="North Shore"><label for="kit-field-${theme}">Title</label></div>
<div class="ap-app-message"><span>Removed from the queue.</span><button type="button" class="ap-btn ap-text-btn">Undo</button></div>`);
  grid.append(box);
}

const only = query.get('only'); // ?only=<any screen or sheet of registry-names.js> one bare 390 × 844 phone, for comparisons; ?book=<id> for a book's page or sheet; ?page=<page> of Settings
const FIRST_RUN = ['welcome', 'import', 'folder-demo']; // on a phone with an empty library of its own
const PIECES = { 'cover-strip': strip, components: parts }; // ?only=cover-strip and ?only=components are pages without a phone
if (PIECES[only]) {
  $('bar').style.display = 'none';
  for (const theme of ['light', 'dark']) PIECES[only](theme);
} else if (only) {
  document.querySelector('h1').hidden = true;
  $('bar').style.display = 'none';
  grid.style.padding = '0';
  const width = Number(query.get('w')) || 390;
  const about = { bookId: query.get('book') ?? FEATURED };
  const asked = { ...(query.has('book') && { bookId: about.bookId }), ...(query.has('page') && { page: query.get('page') }) };
  const [screen, own, then] = SCREENS[only] ?? (SCREEN_NAMES.includes(only) ? [only, FIRST_RUN.includes(only) ? {} : about] : []);
  const screenOptions = { ...own, ...asked };
  grid.innerHTML = `<div id="shot" style="width:${width}px;--ap-top:51.2px;--ap-bottom:25.2px"></div>`;
  const phone = createPhone($('shot'), { frame: 'bare', height: Number(query.get('h')) || 844, screen: screen ?? query.get('on') ?? 'player', screenOptions, library: FIRST_RUN.includes(only) ? emptyLibrary() : null });
  phone.el.style.cssText += ';--ap-top:51.2px;--ap-bottom:25.2px';
  phones.only = phone;
  if (!screen) phone.openSheet(only, about); else whenDrawn(phone, then); // ?on=library: the screen under a sheet
} else if (query.has('fidelity')) {
  const sheet = query.get('fidelity') || 'player';
  grid.className = 'kit-fid';
  const file = (theme) => `docs/ref/${sheet}-${theme}-en.png`;
  for (const theme of ['dark', 'light']) {
    grid.insertAdjacentHTML('beforeend', `<div class="kit-over" id="ours-${theme}"></div><img src="${file(theme)}" width="390" height="844" alt="Reference, ${theme}"><div class="kit-over" id="diff-${theme}"></div>`);
    for (const id of [`ours-${theme}`, `diff-${theme}`]) {
      const phone = createPhone($(id), { frame: 'bare', height: 844, theme });
      phone.el.style.cssText += ';--ap-top:51.2px;--ap-bottom:25.2px';
      if (sheet !== 'player') phone.openSheet(sheet);
    }
    $(`diff-${theme}`).insertAdjacentHTML('beforeend', `<img src="${file(theme)}" width="390" height="844" alt="Difference, ${theme}">`);
  }
} else {
  cell('dark', { theme: 'dark' });
  cell('light', { theme: 'light' });
  cell('chapters', {}, 'chapters');
  cell('speed', {}, 'speed');
  cell('sleep', {}, 'sleep');
  cell('bookmarks', {}, 'bookmarks');
  cell('share', {}, 'share');
  for (const [name, [screen, screenOptions, then]] of Object.entries(SCREENS)) {
    if (name !== 'player') whenDrawn(cell(name, { screen, screenOptions }), then);
  }
  cell('shelf-switcher', { screen: 'library' }, 'shelf-switcher');
  cell('short', { height: 640 });
  for (const theme of ['light', 'dark']) { strip(theme); parts(theme); }
}

/* controls */
const state = prefs.get();
$('theme').value = prefs.resolvedTheme();
$('accent').value = state.accent;
$('lang').value = state.siteLang;
$('data').value = fixture ?? '';
$('theme').onchange = (e) => prefs.set({ theme: e.target.value });
$('accent').onchange = (e) => prefs.set({ accent: e.target.value });
$('lang').onchange = (e) => prefs.set({ siteLang: e.target.value }); // the other language has another library: the page is loaded again
const setWidth = (w) => grid.style.setProperty('--kit-w', `${w}px`);
$('width').onchange = (e) => setWidth(e.target.value);
if (query.get('width')) { $('width').value = query.get('width'); setWidth(query.get('width')); }
$('data').onchange = (e) => engine.loadFixture(FIXTURES[e.target.value] ?? null);
$('time').onchange = (e) => engine.setTimeScale(Number(e.target.value));

let running = null;
const button = $('demo');
const label = button.textContent;
async function tour(phone, run) {
  phone.closeSheet();
  phone.show('player');
  engine.pause();
  await run.wait(300);
  await run.tap('play');
  await run.until((s) => s.playing);
  await run.wait(900);
  await run.drag('wave', 0.62, { duration: 1100 });
  await run.wait(500);
  await run.tap('chapters');
  await run.wait(700);
  await run.tap('.ap-ch-row:nth-child(4) [data-act="chapter"]');
  await run.wait(600);
  await run.tap('done');
  await run.wait(400);
  await run.tap('bookmark');
  await run.wait(900);
  await run.tap('more');
  await run.tap('menu-bookmarks');
  await run.wait(500);
  await run.tap('bookmark-rename');
  await run.type('bookmark-name', 'Listen again');
  await run.tap('bookmark-save');
  await run.wait(700);
  await run.tap('close');
  await run.wait(500);
  await run.tap('speed');
  await run.tap('speed-1.5');
  await run.wait(700);
  await run.tap('scrim');
  await run.wait(500);
  await run.tap('play');
}
button.onclick = async () => {
  if (running) { running.abort(); return; }
  running = new AbortController();
  button.textContent = 'Stop';
  const phone = phones.dark ?? phones.only;
  phone.el.scrollIntoView({ block: 'center', behavior: 'instant' });
  const off = phone.on('userinput', () => running?.abort());
  const run = phone.script(running.signal);
  try { await tour(phone, run); } catch (error) { if (!isAbort(error)) throw error; } finally {
    run.done();
    off();
    running = null;
    button.textContent = label;
  }
};
