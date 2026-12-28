/** Sleep timer: SleepTimerDialog.kt, SleepScheduleControl.kt, docs/spec2/2-player.md 1.4. A choice starts the timer and closes the sheet. */
import { registerSheet } from '../phone.js';
import { engine, SLEEP_CHOICES } from '../engine.js';
import { onTap, render, setAttr, setDisabled, setText } from '../dom.js';
import { clockLabel, timeLabel } from '../format.js';
import { upper } from '../i18n.js';

const MOST = 999; // minutes
let optionId = 0;

/** Digits only, and nothing above 999: the app's digitsWithinLimit. */
export function minutesField(input, changed) {
  input.addEventListener('input', () => {
    const digits = input.value.replace(/\D/g, '');
    const next = digits === '' ? '' : String(Math.min(MOST, Number(digits)));
    if (next !== input.value) input.value = next;
    changed();
  });
  return () => Number(input.value) || 0;
}

registerSheet('sleep', {
  className: 'ap-sleep ap-scrolls',
  label: (phone) => phone.t('root_sleep_timer'),
  mount(el, phone) {
    const { t, lang } = phone;
    const n = optionId++;
    const option = (act, title, detail) => `<button type="button" class="ap-switch-row" role="switch" data-act="${act}" data-ref="${act}" aria-labelledby="ap-${act}-${n}" aria-describedby="ap-${act}-d-${n}"><span><b id="ap-${act}-${n}">${title}</b><span id="ap-${act}-d-${n}">${detail}</span></span><i class="ap-switch" aria-hidden="true"></i></button>`;
    const ui = render(el, `
<div class="ap-scroll" data-scroll>
<span class="ap-handle"></span>
<p class="ap-sheet-eyebrow">${upper(lang, t('root_sleep_timer'))}</p>
<p class="ap-sl-title ap-serif" data-ref="title"></p>
<p class="ap-sl-source" data-ref="source" hidden>${t('listen_sleep_scheduled')}</p>
<button type="button" class="ap-btn ap-filled" data-act="sleep-extend" data-ref="extend" hidden>${t('sleep_extend')}</button>
<p class="ap-sl-hint" data-ref="hint" hidden>${t('root_shake_timer')}</p>
<div class="ap-sl-grid" data-ref="grid">${SLEEP_CHOICES.map((m) => `<button type="button" class="ap-btn ap-choice" data-act="sleep-${m}" data-minutes="${m}">${t('root_minutes', m)}</button>`).join('')}</div>
<button type="button" class="ap-btn ap-choice ap-sl-end" data-act="sleep-chapter" data-ref="end">${t('root_end_chapter')}</button>
<button type="button" class="ap-btn ap-outlined ap-sl-schedule" data-act="sleep-schedule" data-ref="schedule"><span data-ref="scheduleName"></span><span class="ap-t-body-medium" data-ref="scheduleHours"></span></button>
<button type="button" class="ap-btn ap-text-btn" data-act="sleep-mute" data-ref="mute" hidden>${t('sleep_schedule_skip')}</button>
<p class="ap-sl-muted ap-t-body-medium" data-ref="muted" hidden>${t('sleep_schedule_skipped')}</p>
<div class="ap-sl-options">${option('sleep-shake', t('root_shake_to_restart'), t('root_shake_to_restart_detail'))}${option('sleep-fade', t('root_fade_out'), t('root_fade_out_detail'))}</div>
<button type="button" class="ap-btn ap-text-btn ap-sl-custom" data-act="sleep-custom" data-ref="custom">${t('root_custom_minutes')}</button>
<form class="ap-sl-form" data-ref="form" hidden novalidate><div class="ap-field"><input id="ap-minutes-${n}" type="text" inputmode="numeric" pattern="[0-9]*" maxlength="4" autocomplete="off" enterkeyhint="go" data-act="sleep-minutes" data-ref="minutes"><label for="ap-minutes-${n}">${t('root_custom_minutes')}</label></div><button type="submit" class="ap-btn ap-filled" data-act="sleep-start" data-ref="start">${t('root_start')}</button></form>
<div class="ap-sheet-end"><button type="button" class="ap-btn ap-text-btn" data-act="close" data-ref="close">${t('action_close')}</button><button type="button" class="ap-btn ap-text-btn is-danger" data-act="sleep-cancel" data-ref="cancel" hidden>${t('root_cancel_timer')}</button></div>
</div>`);

    let leaving = false; // on its way out the sheet keeps its shape: the lines of a timer that has just begun would make it jump
    const done = () => phone.closeSheet('sleep');
    const choose = (fn) => () => { leaving = true; fn(); done(); };
    const choices = [...ui.grid.children];
    for (const b of choices) onTap(b, choose(() => engine.startSleep({ minutes: Number(b.dataset.minutes) })));
    onTap(ui.end, choose(() => engine.startSleep({ endOfChapter: true })));
    onTap(ui.extend, choose(() => engine.extendSleep()));
    onTap(ui.cancel, choose(() => engine.cancelSleep()));
    onTap(ui.close, done);
    onTap(ui.schedule, () => { // over this sheet, as in the app; loaded with the first press
      import('./schedule.js').then(({ editSchedule }) => { if (phone.sheet === 'sleep') editSchedule(phone); }, (error) => console.info('[arlen kit] schedule.js is not available', error));
    });
    onTap(ui.mute, () => engine.muteTonight());
    onTap(ui['sleep-shake'], () => engine.setSleepOption('shake', !engine.state.sleep.shake));
    onTap(ui['sleep-fade'], () => engine.setSleepOption('fade', !engine.state.sleep.fade));
    onTap(ui.custom, () => {
      ui.custom.hidden = true;
      ui.form.hidden = false;
      ui.form.scrollIntoView?.({ block: 'nearest', inline: 'nearest', behavior: 'instant' });
      if (!phone.scripting) ui.minutes.focus({ preventScroll: true });
    });
    const typed = minutesField(ui.minutes, () => setDisabled(ui.start, typed() < 1));
    setDisabled(ui.start, true);
    ui.form.addEventListener('submit', (event) => {
      event.preventDefault();
      if (typed() >= 1) choose(() => engine.startSleep({ minutes: typed() }))();
    });

    function draw({ sleep, schedule, canMuteTonight, mutedTonight }) {
      if (leaving) return;
      const fixed = sleep.mode === 'fixed';
      setText(ui.title, !sleep.active ? t('root_pause_after') : fixed ? t('listen_sleep_stops', timeLabel(sleep.remaining)) : t('root_end_chapter'));
      ui.source.hidden = !sleep.automatic;
      ui.extend.hidden = !sleep.canExtend;
      ui.hint.hidden = !sleep.canShake;
      for (const b of choices) setAttr(b, 'aria-pressed', String(fixed && Number(b.dataset.minutes) === sleep.minutes));
      setAttr(ui.end, 'aria-pressed', String(sleep.mode === 'chapter'));
      setText(ui.scheduleName, t(schedule.enabled ? 'listen_edit_hours' : 'sleep_schedule'));
      setText(ui.scheduleHours, schedule.enabled ? `${clockLabel(schedule.start)} - ${clockLabel(schedule.end)} · ${t('root_minutes', schedule.minutes)}` : t('sleep_schedule_set'));
      ui.mute.hidden = !canMuteTonight;
      ui.muted.hidden = !mutedTonight;
      setAttr(ui['sleep-shake'], 'aria-checked', String(sleep.shake));
      setAttr(ui['sleep-fade'], 'aria-checked', String(sleep.fade));
      ui.cancel.hidden = !sleep.active;
    }
    // Opened again while it was still leaving, it is the same sheet.
    const off = phone.on('sheet', ({ name, open }) => { if (name === 'sleep' && open) { leaving = false; draw(engine.state); } });
    return { update: draw, unmount: off };
  },
});
