/**
 * The player of a moving example (LessonPreview.kt): the picture, its caption, play and pause, the slider.
 * It starts by itself, runs only while three quarters of the picture can be seen, and does not repeat. With reduced motion
 * there is no clock: a still for each step, with Back and Next.
 *
 *   const demo = await openDemo(host, phone, 'player', { memory });   // the card is in `host`
 *   demo.play() pause() seek(5.5) step(2) destroy() · demo.position duration playing ended manual
 * The card carries it for scripts: phone.el.querySelector('[data-demo]').apDemo
 */
import { createSlider, icon, onTap, reducedMotion, render, setAttr, setDisabled, setText, timeLabel } from '../index.js';
import { createStage, WIDE } from './stage.js';

/** name: [seconds, module, its build function, (t, speed) → steps as [start, still, caption]]. A still never shows the middle of a movement. */
const DEMOS = {
  import: [13, 'organizing', 'importing', (t) => [[0, 1.83, t('start_pick_title')], [3, 4.73, t('start_sort_title')], [6, 7.61, t('start_create', 2, 2)], [9, 13, t('start_files')]]],
  shelves: [14, 'shelves', 'shelves', (t) => [[0, 3.03, t('start_tip')], [4.1, 5.83, `${t('shelves_choose')} · ${t('demo_reports')}`], [7.7, 14, t('demo_keeps_playing')]]],
  categories: [10, 'organizing', 'categories', (t) => [[0, 1.51, t('detail_tap_to_toggle')], [2.6, 3.88, `${t('learn_recipe_study_name')} + ${t('demo_travel')}`], [4.95, 6, t('demo_multi')], [7.23, 10, t('learn_l3_line_2')]]],
  tags: [12, 'organizing', 'tags', (t, { count }) => [[0, 1.96, `${t('detail_add_tag')} · ${t('demo_weekend')}`], [3.9, 6.07, t('demo_same_tag')], [8.05, 12, `${t('search_all_shelves')} · ${count(2)}`]]],
  player: [14, 'listening', 'player', (t) => [[0, 2.58, t('learn_l5_line_1')], [3.65, 5.48, t('player_chapter_of', 2, 4)], [6.76, 9.33, t('learn_l5_line_2')], [10.55, 14, t('demo_same_point')]]],
  speed: [14, 'listening', 'speed', (t, { speed }) => [[0, 1.48, t('root_playback_speed')], [2.66, 4.23, `${t('demo_north')} · ${speed(1.25)}`], [5.35, 7.72, t('root_speed_saved_per_book')], [8.65, 9.8, `${t('demo_coffee')} · ${speed(1)}`], [11, 14, `${t('demo_north')} · ${speed(1.25)}`]]],
  resume: [13, 'listening', 'resume', (t) => [[0, 1.63, `${t('action_pause')} · ${t('demo_north')}`], [2.62, 4.53, t('learn_l7_line_1')], [5.63, 6.64, `${t('demo_orbit')} · ${t('tab_library')}`], [7.7, 9.13, resumeHint(t)], [10.27, 13, `${t('player_playing')} · ${t('demo_north')}`]]],
  search: [15, 'organizing', 'searching', (t, { count }) => [[0, 0.91, t('learn_l8_line_1')], [1.95, 4.25, `${t('search_group_authors')} · Wol`], [5.6, 6.5, t('shelf_recent_name')], [7.55, 9.1, `${t('shelf_recent_name')} + ${t('learn_recipe_favorites_name')}`], [10.3, 10.85, t('demo_filtered')], [12.4, 15, `${t('filter_all')} · ${count(16)}`]]],
  timer: [16, 'listening', 'timer', (t) => [[0, 1.53, t('root_sleep_timer')], [2.75, 4.28, `${t('root_fade_out')} · ${t('setting_on')}`], [5.62, 6.87, t('root_end_chapter')], [8.18, 10.8, t('root_fade_out_detail')], [13.1, 16, `${t('player_paused')} · ${t('root_end_chapter')}`]]],
  study: [6, 'shelves', 'study', (t, { speed }) => [[0, 0.69, `${t('shelves_choose')} · ${t('demo_reports')}`], [1.7, 2.38, t('sources_summary', t('onboarding_add'), t('learn_recipe_study_name'))], [3.43, 4.35, t('learn_l6_action')], [5.36, 6, `${t('demo_coffee')} · ${speed(0.8)}`]]],
  fiction: [6, 'shelves', 'fiction', (t) => [[0, 0.69, `${t('shelves_choose')} · ${t('start_fantasy')}`], [1.7, 2.38, t('sources_summary', t('onboarding_add'), t('learn_recipe_fiction_name'))], [3.43, 4.35, resumeHint(t)], [5.36, 6, `${t('player_playing')} · ${t('demo_north')}`]]],
  favorites: [6, 'shelves', 'favorites', (t) => [[0, 0.72, `${t('detail_favorite')} · ${t('demo_north')}`], [1.71, 2.37, `${t('detail_favorite')} · ${t('demo_coffee')}`], [3.39, 4.1, t('learn_recipe_favorites_name')], [5.13, 6, t('learn_recipe_favorites_detail')]]],
};
const MODULES = { listening: () => import('./listening.js'), organizing: () => import('./organizing.js'), shelves: () => import('./shelves.js') };

export const DEMO_NAMES = Object.freeze(Object.keys(DEMOS));
const resumeHint = (t) => t('learn_l7_line_2', t('detail_resume'));
const SEEN = 0.75;

/** memory: { position, playing } of the same example before the screen was drawn again; written while it runs. */
export async function openDemo(host, phone, name, { memory = {}, manual = reducedMotion() } = {}) {
  const [duration, file, builder, captions] = DEMOS[name];
  const build = (await MODULES[file]())[builder];
  if (!host.isConnected) return null; // closed meanwhile
  const { t } = phone;
  const stage = createStage(phone);
  const steps = captions(t, stage.d);
  const example = t('start_example');
  const card = document.createElement('div');
  card.className = 'ld-card';
  card.dataset.demo = name;
  const ui = render(card, `
<p class="ld-head ap-t-label-large" data-ref="head"></p>
<div class="ld-picture" data-ref="picture"><div class="ld-stage" data-ref="stage" aria-hidden="true"></div>${manual ? '' : '<button type="button" class="ld-press" data-act="demo-picture" data-ref="press"></button>'}</div>
<div class="ld-captions ap-t-label-large" data-ref="captions"${manual ? ' aria-live="polite"' : ''}></div>
<div class="ld-controls">${manual
    ? `<button type="button" class="ap-btn ap-circle" data-act="demo-back" data-ref="back">${icon('back', 20)}</button><p class="ld-count"><span class="ap-t-body-small"></span><span class="ap-t-label-large" data-ref="count"></span></p><button type="button" class="ap-btn ap-circle" data-act="demo-next" data-ref="next">${icon('chevron-right', 20)}${icon('refresh', 20)}</button>`
    : `<button type="button" class="ap-btn ap-circle is-accent" data-act="demo-play" data-ref="play">${icon('play', 20)}${icon('pause', 20)}${icon('refresh', 20)}</button><div class="ld-slider" data-act="demo-slider" data-ref="slider"><i></i><b></b></div><span class="ld-time" dir="ltr" data-ref="time"></span>`}</div>`);
  const lines = steps.map(([, , text]) => {
    const line = document.createElement('p');
    line.textContent = text;
    ui.captions.append(line);
    return line;
  });
  ui.stage.append(build(stage.d));
  host.replaceChildren(card);

  let position = Math.min(duration, memory.position ?? (manual ? steps[0][1] : 0));
  let playing = !manual && (memory.playing ?? true);
  let visible = false;
  let frame = 0;
  let last = 0;
  let step = -1;
  const ended = () => position >= duration;

  const slider = manual ? null : createSlider(ui.slider, {
    value: () => position, min: 0, max: duration, step: 0.5, page: 2,
    set(value) { playing = false; go(value); },
    text: (value) => `${timeLabel(value)} / ${timeLabel(duration)}`,
    paint: (p) => ui.slider.style.setProperty('--p', p.toFixed(4)),
  });
  if (slider) setAttr(ui.slider, 'aria-label', example);

  function paint() {
    const at = steps.findLastIndex(([start]) => start <= position + 1e-6);
    stage.draw(manual ? steps[at][1] : position);
    if (at !== step) {
      step = at;
      lines.forEach((line, i) => { line.classList.toggle('is-now', i === at); setAttr(line, 'aria-hidden', i !== at); });
      card.dataset.step = String(at + 1);
    }
    setAttr(card, 'data-playing', playing && !ended());
    setAttr(card, 'data-ended', ended());
    memory.position = position;
    memory.playing = playing;
    if (manual) {
      setText(ui.head, example);
      setText(ui.count, `${at + 1} / ${steps.length}`);
      setDisabled(ui.back, at === 0);
      ui.next.dataset.icon = at === steps.length - 1 ? 'refresh' : 'next';
      setAttr(ui.next, 'aria-label', t(at === steps.length - 1 ? 'start_replay' : 'start_next'));
      return;
    }
    setText(ui.head, playing || ended() ? example : `${example} · ${t('catalog_paused')}`);
    ui.play.dataset.icon = ended() ? 'refresh' : playing ? 'pause' : 'play';
    const label = `${t(ended() ? 'start_replay' : playing ? 'action_pause' : 'action_play')} · ${example}`;
    setAttr(ui.play, 'aria-label', label);
    setAttr(ui.press, 'aria-label', label);
    slider.update({ quiet: playing && !slider.dragging });
    setText(ui.time, `${timeLabel(position)} / ${timeLabel(duration)}`);
  }

  const mayRun = () => playing && visible && !ended() && !document.hidden;
  function tick(time) {
    frame = 0;
    if (!mayRun()) return;
    position = Math.min(duration, position + Math.min(0.25, Math.max(0, (time - last) / 1000)));
    last = time;
    paint();
    run();
  }
  function run() {
    if (frame || !mayRun()) return;
    if (!last) last = performance.now();
    frame = requestAnimationFrame(tick);
  }
  function rest() { cancelAnimationFrame(frame); frame = 0; last = 0; }
  function go(value) { position = Math.min(duration, Math.max(0, value)); rest(); paint(); run(); }

  /** The whole card into the lesson's list, but never past its top. */
  function reveal() {
    const list = host.closest('[data-scroll]');
    if (!list) return;
    const box = card.getBoundingClientRect(), view = list.getBoundingClientRect();
    const k = view.height / list.clientHeight || 1; // the phone may be drawn smaller
    const over = (box.bottom - view.bottom) / k + 8, room = (box.top - view.top) / k - 4;
    if (room < 0) list.scrollTop += room; else if (over > 0) list.scrollTop += Math.min(over, room);
  }
  const revealIfHidden = () => { if (!visible) reveal(); };
  function toggle() {
    if (ended()) { position = 0; playing = true; } else playing = !playing;
    rest();
    paint();
    if (playing) revealIfHidden();
    run();
  }
  const demo = {
    name, duration, manual, steps: steps.map(([start, still, caption]) => ({ start, still, caption })),
    get position() { return position; },
    get playing() { return playing && !ended(); },
    get ended() { return ended(); },
    get visible() { return visible; },
    play() { if (!demo.playing) toggle(); },
    pause() { if (demo.playing) toggle(); },
    seek(seconds) { playing = false; go(seconds); },
    step(n) { playing = false; go(steps[Math.min(steps.length, Math.max(1, n)) - 1][1]); },
    destroy() { rest(); watcher.disconnect(); size.disconnect(); document.removeEventListener('visibilitychange', wake); card.remove(); },
  };
  card.apDemo = demo;

  if (manual) {
    setText(card.querySelector('.ld-count > span'), example);
    setAttr(ui.back, 'aria-label', `${t('onboarding_back')} · ${example}`);
    onTap(ui.back, () => { go(steps[Math.max(0, step - 1)][1]); revealIfHidden(); });
    onTap(ui.next, () => { go(steps[step === steps.length - 1 ? 0 : step + 1][1]); revealIfHidden(); });
  } else {
    onTap(ui.play, toggle);
    onTap(ui.press, toggle);
  }

  const wake = () => { rest(); run(); };
  document.addEventListener('visibilitychange', wake);
  const watcher = new IntersectionObserver((entries) => {
    const { intersectionRect, boundingClientRect: box } = entries.at(-1);
    const list = host.closest('[data-scroll]')?.getBoundingClientRect().height ?? Infinity;
    const now = box.height > 0 && intersectionRect.height >= Math.min(box.height, list) * SEEN - 0.5;
    if (now === visible) return;
    visible = now;
    wake();
  }, { threshold: Array.from({ length: 21 }, (_, i) => i / 20) });
  const size = new ResizeObserver(() => { ui.stage.style.setProperty('--k', String(ui.picture.clientWidth / WIDE)); });
  size.observe(ui.picture);
  ui.stage.style.setProperty('--k', String(ui.picture.clientWidth / WIDE));

  position = Math.max(0, position);
  stage.measure();
  paint();
  // Names in a font that comes later have another width.
  const fonts = ['900 20px "Fraunces"', '500 14px "Inter"', '600 12px "JetBrains Mono"'];
  if (!fonts.every((font) => document.fonts.check(font))) {
    Promise.all(fonts.map((font) => document.fonts.load(font))).then(() => { if (card.isConnected) { stage.refit(card); paint(); } }, () => {});
  }
  watcher.observe(ui.picture);
  return Object.assign(demo, { reveal });
}
