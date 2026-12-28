/**
 * The bedtime schedule: SleepScheduleControl.kt (ScheduleEditor), docs/spec2/2-player.md 1.5. A dialog over the sleep timer; as the
 * sheet 'schedule' it opens on its own, looking the same. Android's clock is a small field for the hour and one for the minute (ruling R14).
 *   editSchedule(phone)            the dialog, over whatever is open
 *   phone.openSheet('schedule')    the same without the sleep timer behind it
 */
import { registerSheet } from '../phone.js';
import { engine } from '../engine.js';
import { onTap, render, setDisabled, setText } from '../dom.js';
import { clockLabel } from '../format.js';
import { minutesField } from './sleep.js';

let fieldId = 0;

/** Resolves the chosen time as minutes after midnight, or null. */
function askTime(phone, title, minute) {
  const { t } = phone;
  return phone.dialog({
    label: title,
    build(el, close) {
      const id = `ap-time-${fieldId++}`;
      const ui = render(el, `
<form class="ap-schedule" data-ref="form" novalidate>
<p class="ap-t-headline-small">${title}</p>
<div class="ap-time">
<div class="ap-field"><input id="${id}-h" type="text" inputmode="numeric" maxlength="2" autocomplete="off" enterkeyhint="next" data-act="time-hour" data-ref="hour"><label for="${id}-h">${t('sys_hour')}</label></div>
<b aria-hidden="true">:</b>
<div class="ap-field"><input id="${id}-m" type="text" inputmode="numeric" maxlength="2" autocomplete="off" enterkeyhint="done" data-act="time-minute" data-ref="minute"><label for="${id}-m">${t('sys_minute')}</label></div>
</div>
<div class="ap-sheet-end"><button type="button" class="ap-btn ap-text-btn" data-act="time-cancel" data-ref="cancel">${t('action_cancel')}</button><button type="submit" class="ap-btn ap-text-btn" data-act="time-ok" data-ref="ok">${t('action_ok')}</button></div>
</form>`);
      const two = (n) => String(n).padStart(2, '0');
      ui.hour.value = two(Math.floor(minute / 60));
      ui.minute.value = two(minute % 60);
      const good = () => /^\d+$/.test(ui.hour.value) && /^\d+$/.test(ui.minute.value) && Number(ui.hour.value) < 24 && Number(ui.minute.value) < 60;
      for (const input of [ui.hour, ui.minute]) {
        input.addEventListener('focus', () => input.select());
        input.addEventListener('input', () => {
          const digits = input.value.replace(/\D/g, '');
          if (digits !== input.value) input.value = digits;
          setDisabled(ui.ok, !good());
        });
      }
      onTap(ui.cancel, () => close());
      ui.form.addEventListener('submit', (event) => {
        event.preventDefault();
        if (good()) close(Number(ui.hour.value) * 60 + Number(ui.minute.value));
      });
    },
  });
}

function build(el, phone, close) {
  const { t } = phone;
  const now = engine.state.schedule;
  const draft = { start: now.start, end: now.end };
  const id = `ap-schedule-${fieldId++}`;
  const ui = render(el, `
<div class="ap-schedule">
<p class="ap-t-headline-small">${t('sleep_schedule')}</p>
<p>${t('sleep_schedule_info')}</p>
<button type="button" class="ap-btn ap-outlined" data-act="schedule-from" data-ref="from"></button>
<button type="button" class="ap-btn ap-outlined" data-act="schedule-until" data-ref="until"></button>
<p class="ap-schedule-wrong" role="alert" data-ref="wrong"></p>
<div class="ap-field"><input id="${id}" type="text" inputmode="numeric" maxlength="4" autocomplete="off" enterkeyhint="done" value="${now.minutes}" data-act="schedule-minutes" data-ref="minutes"><label for="${id}">${t('sleep_schedule_duration')}</label></div>
<button type="button" class="ap-btn ap-filled" data-act="schedule-save" data-ref="save">${t(now.enabled ? 'profile_save' : 'sleep_schedule_enable')}</button>
${now.enabled ? `<button type="button" class="ap-btn ap-text-btn" data-act="schedule-off" data-ref="off">${t('sleep_schedule_disable')}</button>` : ''}
<button type="button" class="ap-btn ap-text-btn" data-act="schedule-cancel" data-ref="cancel">${t('action_cancel')}</button>
</div>`);
  const typed = minutesField(ui.minutes, draw);
  const good = () => draft.start !== draft.end && typed() >= 1;
  function draw() {
    setText(ui.from, `${t('sleep_schedule_from')} · ${clockLabel(draft.start)}`);
    setText(ui.until, `${t('sleep_schedule_to')} · ${clockLabel(draft.end)}`);
    setText(ui.wrong, draft.start === draft.end ? t('sleep_schedule_invalid') : '');
    setDisabled(ui.save, !good());
  }
  const pick = (button, name, key) => onTap(button, async () => {
    const minute = await askTime(phone, t(key), draft[name]);
    if (minute === null) return;
    draft[name] = minute;
    draw();
  });
  pick(ui.from, 'start', 'sleep_schedule_from');
  pick(ui.until, 'end', 'sleep_schedule_to');
  ui.minutes.addEventListener('keydown', (event) => { if (event.key === 'Enter' && !event.isComposing) { event.preventDefault(); ui.save.click(); } });
  onTap(ui.save, () => { if (engine.setSchedule({ enabled: true, ...draft, minutes: typed() })) close(); });
  if (ui.off) onTap(ui.off, () => { engine.setSchedule({ enabled: false }); close(); });
  onTap(ui.cancel, () => close());
  draw();
}

let open = false;
export async function editSchedule(phone) {
  if (open) return; // two quick presses
  open = true;
  try { await phone.dialog({ label: phone.t('sleep_schedule'), build: (el, close) => build(el, phone, close) }); } finally { open = false; }
}

registerSheet('schedule', {
  className: 'ap-schedule-alone',
  label: (phone) => phone.t('sleep_schedule'),
  mount(el, phone) {
    const body = document.createElement('div');
    body.className = 'ap-scroll';
    body.dataset.scroll = '';
    el.append(body);
    build(body, phone, () => phone.closeSheet('schedule'));
  },
});
