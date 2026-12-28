/** Playback speed and the pause between chapters: SpeedPickerOverlay.kt, docs/spec2/2-player.md 1.3. Every change applies at once; the sheet stays open. */
import { registerSheet } from '../phone.js';
import { engine, GAP_CHOICES, SPEED } from '../engine.js';
import { createSlider, TRACK, trackPainter } from '../slider.js';
import { icon } from '../icons.js';
import { balancedColumns, onTap, render, setAttr, setDisabled, setText } from '../dom.js';
import { speedLabel, speedNumber, timeLabel } from '../format.js';
import { langTag, upper } from '../i18n.js';

const MONO_13 = 7.8; // advance of one JetBrains Mono character at 13 px

registerSheet('speed', {
  className: 'ap-speed ap-scrolls',
  label: (phone) => phone.t('root_playback_speed'),
  mount(el, phone) {
    const { t, lang } = phone;
    const tag = langTag(lang);
    const label = (x) => speedLabel(x, tag);
    const gapNames = GAP_CHOICES.map((s) => (s === 0 ? t('chapter_gap_none') : `${s}\u00a0s`));
    const ui = render(el, `
<div class="ap-scroll" data-scroll>
<span class="ap-handle"></span>
<p class="ap-sheet-eyebrow">${upper(lang, t('root_playback_speed'))}</p>
<div class="ap-sp-row"><button type="button" class="ap-btn ap-step" data-act="speed-down" data-ref="down" aria-label="${t('root_decrease_speed')}">${icon('minus', 20)}</button><span class="ap-sp-value" data-ref="value"></span><button type="button" class="ap-btn ap-step" data-act="speed-up" data-ref="up" aria-label="${t('root_increase_speed')}">${icon('plus', 20)}</button></div>
<p class="ap-sp-left" data-ref="left"></p>
<div class="ap-m3 ap-sp-slider" data-act="speed-slider" data-ref="slider" aria-label="${t('root_playback_speed')}">${TRACK}</div>
<div class="ap-sp-ends" aria-hidden="true"><span>${label(SPEED.min)}</span><span>${label(SPEED.max)}</span></div>
<div class="ap-pills ap-sp-presets" data-ref="presets">${SPEED.presets.map((s) => `<button type="button" class="ap-btn ap-pill" data-act="speed-${s}" data-speed="${s}">${label(s)}</button>`).join('')}</div>
<button type="button" class="ap-btn ap-text-btn ap-sp-default" data-act="speed-default" data-ref="usual"></button>
<p class="ap-sp-note">${t('root_speed_saved_per_book')}</p>
<p class="ap-sheet-eyebrow ap-sp-gap">${upper(lang, t('player_chapter_gap'))}</p>
<button type="button" class="ap-btn ap-pill ap-sp-same" data-act="gap-default" data-ref="same"></button>
<div class="ap-pills" data-ref="gaps">${GAP_CHOICES.map((s, i) => `<button type="button" class="ap-btn ap-pill" data-act="gap-${s}" data-gap="${s}">${gapNames[i]}</button>`).join('')}</div>
<div class="ap-sheet-end"><button type="button" class="ap-btn ap-text-btn" data-act="close" data-ref="close">${t('action_close')}</button></div>
</div>`);
    const step = (by) => engine.setSpeed(engine.state.speed + by * SPEED.step);
    onTap(ui.down, () => step(-1));
    onTap(ui.up, () => step(1));
    const presets = [...ui.presets.children];
    const gaps = [...ui.gaps.children];
    for (const b of presets) onTap(b, () => engine.setSpeed(Number(b.dataset.speed)));
    onTap(ui.usual, () => engine.setSpeed(engine.state.defaultSpeed));
    const setGap = (seconds) => {
      if (engine.state.chapterGap === seconds) return;
      engine.setChapterGap(seconds);
      engine.say('message_chapter_gap_saved'); // in the player behind
    };
    onTap(ui.same, () => setGap(null));
    for (const b of gaps) onTap(b, () => setGap(Number(b.dataset.gap)));
    onTap(ui.close, () => phone.closeSheet('speed'));
    const slider = createSlider(ui.slider, {
      min: SPEED.min, max: SPEED.max, step: SPEED.step, page: 0.25,
      value: () => engine.state.speed,
      set: (v) => engine.setSpeed(v),
      text: label,
      paint: trackPainter(ui.slider),
    });
    const observer = new ResizeObserver(() => {
      const w = ui.presets.clientWidth;
      if (!w) return;
      ui.presets.style.setProperty('--cols', balancedColumns(SPEED.presets.map(label), w, 6, MONO_13));
      ui.gaps.style.setProperty('--cols', balancedColumns(gapNames, w, 6, MONO_13));
    });
    observer.observe(ui.presets);
    const near = (a, b) => Math.abs(a - b) < 0.001;
    return {
      update(s) {
        setText(ui.value, label(s.speed));
        setText(ui.left, t('root_speed_left_at_speed', timeLabel(s.bookLeftAtSpeed)));
        slider.update();
        setDisabled(ui.down, s.speed <= SPEED.min + 0.001);
        setDisabled(ui.up, s.speed >= SPEED.max - 0.001);
        for (const b of presets) setAttr(b, 'aria-pressed', String(near(Number(b.dataset.speed), s.speed)));
        setText(ui.usual, t('listen_speed_default', speedNumber(s.defaultSpeed, tag)));
        setDisabled(ui.usual, near(s.speed, s.defaultSpeed));
        setText(ui.same, t('listen_gap_default', gapNames[GAP_CHOICES.indexOf(s.defaultGap)]));
        setAttr(ui.same, 'aria-pressed', String(s.chapterGap === null));
        for (const b of gaps) setAttr(b, 'aria-pressed', String(Number(b.dataset.gap) === s.chapterGap));
      },
      unmount() { observer.disconnect(); },
    };
  },
});
