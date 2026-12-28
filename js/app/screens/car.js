/** Car mode: CarModeScreen.kt, docs/spec2/2-player.md 1.8. Navy in both themes. */
import { registerScreen } from '../phone.js';
import { engine } from '../engine.js';
import { togglePlay } from '../play.js';
import { icon } from '../icons.js';
import { markLang, onTap, render, seekGlyph, setAttr, setSeekSeconds, setText } from '../dom.js';
import { bookLeftLabel, playName } from './player.js';

const markup = (t) => `
<div class="ap-car">
  <div class="ap-car-head">
    <button type="button" class="ap-btn ap-car-exit" data-act="car-exit" data-ref="exit">${t('car_exit')}</button>
    <p class="ap-car-driving">${icon('car', 24)}<span class="ap-car-word">${t('car_driving')}</span><span class="ap-car-word is-state" data-ref="stateTop"></span></p>
  </div>
  <div class="ap-car-main">
    <p class="ap-car-now" data-ref="state"></p>
    <p class="ap-car-title ap-serif" data-ref="title"></p>
    <div class="ap-car-where"><p data-ref="chapter"></p><p data-ref="left"></p></div>
    <div class="ap-car-transport">
      <button type="button" class="ap-btn ap-car-skip" data-act="skip-back" data-ref="back">${seekGlyph(true, 63)}</button>
      <button type="button" class="ap-btn ap-play ap-car-play" data-act="play" data-ref="play">${icon('play', 54)}${icon('pause', 54)}</button>
      <button type="button" class="ap-btn ap-car-skip" data-act="skip-forward" data-ref="forward">${seekGlyph(false, 63)}</button>
    </div>
  </div>
</div>`;

/**
 * Car mode counts while somebody can see it: the bedtime schedule then starts nothing. A phone further down the page that
 * happens to stand on this screen does not keep the visitor's schedule quiet.
 */
const seen = new Set();
let told = false;
function tell() {
  if (told) return;
  told = true;
  queueMicrotask(() => { told = false; engine.setCarMode(seen.size > 0); }); // never from inside a drawing
}

/**
 * Shortens centred text to the number of lines in its --lines, with the ellipsis inside the last line.
 * CSS line-clamp centres that line as if the ellipsis were not there, so on narrow phones it was cut off.
 */
function fitLines(el, text) {
  const style = getComputedStyle(el);
  const most = Number(style.getPropertyValue('--lines')) * parseFloat(style.lineHeight) + 1;
  const fits = (value) => { el.textContent = value; return el.offsetHeight <= most; };
  if (fits(text)) return;
  const letters = [...text];
  let lo = 0;
  let hi = letters.length;
  const cut = (n) => `${letters.slice(0, n).join('').trimEnd()}…`;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (fits(cut(mid))) lo = mid; else hi = mid;
  }
  el.textContent = cut(lo);
}

registerScreen('car', {
  mount(el, phone) {
    const { t } = phone;
    const ui = render(el, markup(t));
    const shown = { title: '', chapter: '' };
    const fit = (name) => fitLines(ui[name], shown[name]);
    const write = (name, text) => {
      if (shown[name] === text) return;
      shown[name] = text;
      setAttr(ui[name], 'title', text);
      fit(name);
    };
    const refit = () => { if (el.isConnected) { fit('title'); fit('chapter'); } };
    const observer = new ResizeObserver(refit); // the phone's own size, not the text's
    observer.observe(el);
    document.fonts?.ready.then(refit);
    const sight = new IntersectionObserver((entries) => {
      if (entries.at(-1).isIntersecting) seen.add(ui); else seen.delete(ui);
      tell();
    });
    sight.observe(el);
    const exit = () => { phone.show('player'); return true; };
    onTap(ui.exit, exit);
    onTap(ui.play, () => togglePlay(phone));
    onTap(ui.back, () => engine.skip(-engine.state.skipBack));
    onTap(ui.forward, () => engine.skip(engine.state.skipForward));
    return {
      update(s) {
        const state = t(s.playing ? 'car_now_playing' : s.completed ? 'ux_player_end' : 'catalog_paused');
        setText(ui.state, state);
        setText(ui.stateTop, state);
        write('title', s.title || t('car_no_book'));
        write('chapter', s.chapterTitle || t('player_chapter_unavailable'));
        markLang(ui.title, s.title ? s.book : null);
        markLang(ui.chapter, s.chapterTitle ? s.book : null);
        setText(ui.left, bookLeftLabel(phone, s.bookLeft, s.speed));
        setAttr(ui.play, 'data-playing', s.playing);
        setAttr(ui.play, 'aria-label', t(playName(s)));
        setSeekSeconds(ui.back, s.skipBack, t('player_back_seconds', s.skipBack));
        setSeekSeconds(ui.forward, s.skipForward, t('player_forward_seconds', s.skipForward));
      },
      unmount() {
        observer.disconnect();
        sight.disconnect();
        seen.delete(ui);
        tell();
      },
      back: exit,
    };
  },
});
