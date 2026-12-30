/** The dock: the app's mini-player as the site's chrome. It comes when the cover has gone and leaves when it returns. */
import { announce, appTIn, engine, icon, paintCover, refusalOn, isRehearsing, setAttr, setText, togglePlay } from '../app/index.js';
import { contents } from './contents.js';
import { createBars } from './now-playing.js';
import { refocusOnTheWay } from './scroll.js';
import { turned } from './turn.js';

/** To play.js the dock is one more player of the common library: a refusal meant for it is shown here and on no phone. */
const DOCK = { library: null };

/** What the page says about the sound, in one line above the dock. */
const SOUND = {
  none: { en: 'This example has no recording. It plays without sound.', pl: 'Ten przykład nie ma nagrania. Odtwarza się bez dźwięku.' },
  failed: { en: 'The recording could not be loaded. Playing without sound.', pl: 'Nie udało się wczytać nagrania. Odtwarzam bez dźwięku.' },
  loading: { en: 'Loading the recording…', pl: 'Wczytuję nagranie…' },
};
const NOTE_MS = 4000;
const LOADING_MS = 500;

/** The line follows engine.state.sound; it is there on the cover too, where the dock is away. */
function mountSoundNote({ root, t, onLang }) {
  const el = document.createElement('p');
  el.className = 'sound-note';
  el.setAttribute('aria-hidden', 'true'); // announce() speaks it, once
  root.append(el);
  let shown = null;
  let timer = 0;
  let seen = null; // book and sound of the last look: only a change says something
  let failed = false; // said since the visitor pressed Play
  const silent = new Set(); // books whose missing recording has been told
  const write = () => { if (shown) setText(el, t(SOUND[shown])); };
  function hide() {
    clearTimeout(timer);
    timer = 0;
    shown = null;
    el.removeAttribute('data-on'); // the words stay while it fades
  }
  function show(kind) {
    clearTimeout(timer);
    shown = kind;
    write();
    el.setAttribute('data-on', '');
    announce(t(SOUND[kind]));
    timer = kind === 'loading' ? 0 : setTimeout(hide, NOTE_MS);
  }
  engine.subscribe(({ bookId, playing, sound }) => {
    if (isRehearsing()) { if (shown || timer) hide(); seen = null; return; }
    if (!playing) failed = false;
    const now = `${bookId} ${playing} ${sound}`;
    if (now === seen) return;
    seen = now;
    if (shown === 'loading' || (timer && !shown)) hide();
    if (!playing) return;
    if (sound === 'loading') { if (!shown) timer = setTimeout(show, LOADING_MS, 'loading'); }
    else if (sound === 'none' && !silent.has(bookId)) { silent.add(bookId); show('none'); }
    else if (sound === 'failed' && !failed) { failed = true; show('failed'); }
  });
  onLang(write);
}

export default function mount({ root, t, lang, onLang, prefs }) {
  // A replica language chosen on an earlier visit: every phone follows as soon as its words are here.
  const { appLang } = prefs.get();
  if (appLang && appLang !== 'en' && appLang !== 'pl') {
    import('../app/strings/langs/index.js').then(({ loadAppLanguage }) => loadAppLanguage(appLang));
  }

  const el = document.createElement('div');
  el.className = 'dock';
  el.setAttribute('role', 'region');
  el.inert = true;
  el.innerHTML = `
<span class="dock__cover" aria-hidden="true"><b></b></span>
<span class="dock__book"><span class="dock__title"></span><span class="dock__chapter"></span></span>
<button type="button" class="dock__play">${icon('play', 20)}${icon('pause', 20)}</button>
<button type="button" class="dock__contents" aria-haspopup="dialog" aria-expanded="false" aria-controls="contents"></button>
<span class="dock__progress" aria-hidden="true"><i></i></span>`;
  const $ = (name) => el.querySelector(`.dock__${name}`);
  const [cover, title, chapter, play, button, progress] = ['cover', 'title', 'chapter', 'play', 'contents', 'progress'].map($);
  cover.append(createBars({ size: 22 }));
  root.prepend(el); // before the panel, so Tab goes from the button into it

  let shown = false;
  let returning = turned?.focus === 'contents'; // the language was chosen in the sheet, which this button opens: the focus comes back to it
  let book = null;
  let filled = -1;
  function draw(state) {
    if (!shown) return;
    if (book !== state.book) {
      book = state.book;
      paintCover(cover, book, { ratio: 1 });
      setText(cover.firstElementChild, [...book.title].slice(0, 2).join('').toUpperCase());
      setText(title, book.title);
      title.lang = book.lang;
    }
    const refusal = refusalOn(DOCK, state); // announce.js speaks it
    setAttr(el, 'data-refused', Boolean(refusal));
    setAttr(chapter, 'lang', refusal ? lang() : book.lang);
    setText(chapter, refusal ? appTIn(lang(), refusal.key) : state.chapterTitle);
    setAttr(el, 'data-playing', state.playing);
    setAttr(play, 'aria-label', appTIn(lang(), state.playing ? 'action_pause' : 'action_play'));
    const share = Math.round(state.progress * 2000) / 2000; // a quarter of a pixel
    if (share !== filled) {
      filled = share;
      progress.firstElementChild.style.transform = `scaleX(${share})`;
    }
  }
  function relabel() {
    el.setAttribute('aria-label', t({ en: 'Now playing', pl: 'Teraz odtwarzane' }));
    button.textContent = t({ en: 'Contents', pl: 'Spis treści' });
    draw(engine.state);
  }

  play.addEventListener('click', () => togglePlay(DOCK));
  button.addEventListener('click', () => (contents.isOpen ? contents.close() : contents.open(button)));
  contents.onChange((open) => button.setAttribute('aria-expanded', String(open)));
  engine.subscribe(draw);
  onLang(relabel);

  new IntersectionObserver((entries) => {
    shown = !entries.at(-1).isIntersecting;
    if (!shown && contents.isOpen) contents.close(); // may hand the focus to the button here
    const held = el.contains(document.activeElement);
    el.inert = !shown;
    el.toggleAttribute('data-shown', shown);
    document.documentElement.classList.toggle('has-dock', shown);
    if (shown) draw(engine.state);
    if (held && !shown) refocusOnTheWay(undefined, el); // never to <body>
    if (shown && returning && document.activeElement === document.body) button.focus({ preventScroll: true });
    returning = false;
  }).observe(document.getElementById('cover'));

  /* ---- the ground under the dock ---- */

  const night = document.getElementById('night');
  let overNight = false;
  let crossing = 0;
  function wear() {
    const quiet = overNight && night.hasAttribute('data-asleep');
    if (root.hasAttribute('data-theme') === overNight && el.hasAttribute('data-quiet') === quiet) return;
    el.classList.add('is-crossing');
    clearTimeout(crossing);
    crossing = setTimeout(() => el.classList.remove('is-crossing'), 260);
    setAttr(root, 'data-theme', overNight ? 'dark' : null);
    setAttr(el, 'data-quiet', quiet);
  }
  // A one-pixel line across the middle of the dock; its height needs pixels, so it is drawn again on resize.
  let ground = null;
  function watchGround() {
    ground?.disconnect();
    const from = Math.round(el.offsetHeight / 2 + parseFloat(getComputedStyle(el).bottom || 0));
    ground = new IntersectionObserver((entries) => {
      overNight = entries.at(-1).isIntersecting;
      wear();
    }, { rootMargin: `-${Math.max(0, innerHeight - from - 1)}px 0px -${from}px 0px` });
    ground.observe(night);
  }
  if (night) {
    watchGround();
    addEventListener('resize', watchGround);
    new MutationObserver(wear).observe(night, { attributes: true, attributeFilter: ['data-asleep'] });
  }
  relabel();
  mountSoundNote({ root, t, onLang });
}
