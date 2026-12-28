/**
 * The first run (StartGuide.kt): one question with two doors, and the demonstration of how a folder is added.
 *
 *   phone.show('welcome', { from })                   from: the screen it is left to; the library, or the empty one, unless given
 *   phone.show('folder-demo', { onBack, onChoose })   onBack: where it was opened; onChoose(folder): instead of the import window
 *
 * The visitor's phone starts in a ready library, so the question is asked on phones with a library of their own and by
 * "Run the welcome walk again". On the visitor's own phone the first-use tips begin when the walk is over (js/app/guide.js).
 */
import './start.strings.js';
import { announce, icon, onTap, reducedMotion, registerScreen, render, setAttr, setText } from '../index.js';
import { styles } from '../styles.js';
import { library, libraryFor } from '../library/store.js';
import { addOwnBooks, openFreeBooks } from './picker.js';
import { scene } from './start.demo.js';
import { coverNote, paintNotes } from './start.parts.js';

await styles('start');

const WALK = ['folder-demo', 'picker', 'import', 'catalog'];
/** Somebody who has been through the walk, or skipped it, is a newcomer: the tips begin. */
async function finish(phone, skipped) {
  if (libraryFor(phone) !== library || phone.scripting) return;
  const { guide } = await import('../guide.js');
  guide.finish(skipped);
}

registerScreen('welcome', {
  mount(el, phone, opts) {
    const { t } = phone;
    const lib = libraryFor(phone, opts);
    const ui = render(el, `
<div class="sg sg-welcome">
  <div class="sg-top"><div class="ap-brand"><p class="ap-t-headline-medium">Arlen</p></div><button type="button" class="ap-btn ap-text-btn" data-act="tour-skip" data-ref="skip">${t('ux_skip')}</button></div>
  <div class="sg-scroll sg-middle" data-scroll><i class="sg-art" aria-hidden="true"></i><p class="ap-t-display-large sg-question">${t('ux_start_title')}</p></div>
  <div class="sg-doors"><button type="button" class="ap-btn ap-wide is-tall is-primary" data-act="tour-primary" data-ref="own">${icon('folder', 18)}${t('ux_start_own')}</button>
    <button type="button" class="ap-btn ap-wide is-tall" data-act="tour-secondary" data-ref="free">${icon('download', 18)}${t('ux_start_free')}</button></div>
</div>`);
    const leave = () => { phone.show(opts.from ?? (lib.state.folders ? 'library' : 'empty')); return true; };
    /** Behind either door the walk goes on until the library opens, or something else does. */
    const follow = () => { const off = phone.on('screen', ({ name }) => { if (WALK.includes(name)) return; off(); if (name === 'library') finish(phone, false); }); };
    onTap(ui.skip, () => { finish(phone, true); leave(); });
    onTap(ui.own, () => { follow(); addOwnBooks(phone, { onBack: () => phone.show('welcome', opts) }); });
    onTap(ui.free, () => { follow(); openFreeBooks(phone, { start: true, back: opts }); });
    return { back: leave };
  },
});

const SECONDS = [4.6, 4.6, 5.2];
const WORDS = [['ux_demo_main', 'ux_demo_open'], ['ux_demo_access', 'ux_demo_confirm'], ['ux_demo_result', 'ux_demo_shelf']];

registerScreen('folder-demo', {
  mount(el, phone, opts) {
    const { t, lang } = phone;
    libraryFor(phone, opts);
    const manual = reducedMotion(); // nothing moves: every scene is shown finished and "Next" turns the page
    const at = (opts.at ??= { page: 0, time: 0, playing: true }); // kept while Android's chooser is open and when the language changes
    const ended = () => at.page === 2 && at.time >= 1;
    const segment = (_, i) => `<button type="button" class="sg-segment" data-act="demo-segment-${i + 1}" aria-label="${t(WORDS[i][0])}"><i><b></b></i></button>`;
    const picture = '<span class="sg-draw" aria-hidden="true" data-ref="draw"></span>';
    const ui = render(el, `
<div class="sg sg-demo">
  <div class="sg-top"><button type="button" class="ap-btn ap-circle ap-plain" data-act="tour-back" data-ref="back" aria-label="${t('onboarding_back')}">${icon('back', 20)}</button><p class="ap-t-label-large">${t('ux_demo_header')}</p><i></i></div>
  <div class="sg-time">${manual ? '' : `<button type="button" class="ap-btn ap-circle ap-plain" data-act="demo-play" data-ref="play">${icon('play', 20)}${icon('pause', 20)}</button><span class="sg-ended" data-ref="ended" hidden>${icon('check', 20)}</span>`}<span data-ref="segments">${WORDS.map(segment).join('')}</span></div>
  <div class="sg-scroll sg-middle" data-scroll data-ref="scroll">
    <p class="ap-t-label-large sg-status" data-ref="status"></p>
    ${manual ? `<div class="sg-picture">${picture}</div>` : `<button type="button" class="sg-picture" data-act="demo-picture" data-ref="picture">${picture}</button>`}
    <div class="sg-words" data-ref="words"><p class="ap-t-headline-medium" data-ref="title"></p><p data-ref="text"></p></div>
    ${coverNote(t)}
  </div>
  <div class="sg-foot">${coverNote(t)}
    <div class="sg-turn"><p class="ap-t-label-medium" data-ref="count"></p><button type="button" class="ap-btn ap-text-btn ap-with-icon" data-act="demo-next" data-ref="next"></button></div>
    <button type="button" class="ap-btn ap-wide is-tall is-primary" data-act="choose-folder" data-ref="choose">${icon('folder', 20)}${t('shelves_choose_folder')}</button></div>
</div>`);
    paintNotes(el, t);
    const bars = [...ui.segments.querySelectorAll('b')];
    let paint = null; // draws the scene on screen at a moment
    let drawn = -1;

    function build() {
      const { page } = at;
      drawn = page;
      paint = scene(ui.draw, page, t, lang);
      setText(ui.title, t(WORDS[page][0]));
      setText(ui.text, t(WORDS[page][1]));
      setText(ui.count, `${page + 1} / 3`);
      ui.next.innerHTML = page === 2 ? `${icon('refresh', 18)}${t('start_replay')}` : `${t('start_next')}${icon('chevron-right', 18)}`;
      ui.scroll.scrollTop = 0;
      [...ui.segments.children].forEach((x, i) => setAttr(x, 'aria-current', i === page ? 'step' : null));
    }
    function draw() {
      const { page } = at;
      if (drawn !== page) build();
      paint(manual ? 1 : at.time);
      bars.forEach((bar, i) => { bar.style.transform = `scaleX(${i > page ? 0 : i < page || manual ? 1 : at.time.toFixed(4)})`; });
      const over = ended();
      const example = t('start_example');
      setText(ui.status, manual || over ? example : `${example} · ${t(at.playing ? 'preview_tap_pause' : 'catalog_paused')}`);
      if (manual) return;
      ui.play.hidden = over;
      ui.ended.hidden = !over;
      setAttr(ui.play, 'data-playing', at.playing);
      const label = t(over ? 'start_replay' : at.playing ? 'action_pause' : 'action_play');
      setAttr(ui.play, 'aria-label', label);
      setAttr(ui.picture, 'aria-label', label);
    }

    /* The clock runs only while the phone is seen. */
    let frame = 0;
    let before = 0;
    function run() {
      if (!manual && !frame && at.playing && phone.visible) frame = requestAnimationFrame(tick);
    }
    function tick(now) {
      frame = 0;
      if (!at.playing || !phone.visible) { before = 0; return; }
      at.time = Math.min(1, at.time + (before ? Math.min(100, now - before) : 0) / 1000 / SECONDS[at.page]);
      before = now;
      if (at.time >= 1) { if (at.page < 2) { at.page += 1; at.time = 0; } else at.playing = false; }
      draw();
      run();
    }
    function goTo(page) {
      Object.assign(at, { page, time: 0 });
      draw();
      announce({ text: `${ui.title.textContent}. ${ui.text.textContent}`, lang: phone.el.lang });
      run();
    }
    function toggle() {
      if (ended()) { at.playing = true; goTo(0); return; }
      at.playing = !at.playing;
      before = 0;
      draw();
      run();
    }
    if (!manual) for (const x of [ui.play, ui.picture, ui.status, ui.words]) onTap(x, toggle);
    [...ui.segments.children].forEach((x, i) => onTap(x, () => { if (i !== at.page) goTo(i); }));
    onTap(ui.next, () => {
      if (at.page < 2) { goTo(at.page + 1); return; }
      at.playing = true;
      goTo(0);
    });
    const back = () => { (opts.onBack ?? (() => phone.show('empty')))(); return true; };
    onTap(ui.back, back);
    onTap(ui.choose, () => phone.show('picker', { onChoose: opts.onChoose, onBack: () => phone.show('folder-demo', opts) }));
    draw();
    return { back, update: run, unmount: () => cancelAnimationFrame(frame) };
  },
});
