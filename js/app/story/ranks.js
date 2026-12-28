/** Levels and ranks, and the settings of badges and reminders (StorySummary.kt, StorySettingsScreen.kt, ReminderControls.kt). */
import { clockLabel, clockMinute } from '../format.js';
import { goals, legendLine } from './cards.js';
import { bar, card, eyebrow, fact, line, quiet, rankArt, section, textButton } from './parts.js';
import { FLOORS, levelsOf, recordFor, setDisplay } from './record.js';

const levels = {
  view(ui, { ui: at }) {
    const { t, w, story: s } = ui;
    const { level } = s;
    const rules = `${line}${fact(t('story_listening'), w.points(s.points.listening))}${fact(t('story_extra'), w.points(s.points.extra))}${fact(t('story_from_badges'), w.points(s.points.badges))}
<p>${t('story_explain_points')}</p><p>${t('story_explain_book')}</p>${quiet(t('story_goal_note'))}${section(t('story_streak'), 'is-apart')}<p>${t('story_explain_day')}</p><p>${t('story_explain_gold')}</p>`;
    const rank = (n) => {
      const [from, to] = levelsOf(n);
      return card(`<div class="sy-rankrow">${rankArt(n, 72)}<span>${n === level.rank ? eyebrow(t('story_current_rank')) : n < level.rank ? eyebrow(t('story_earned_rank')) : ''}<span class="ap-t-title-large">${w.rank(n)}</span></span></div>
${Array.from({ length: to - from + 1 }, (_, i) => from + i).map((x) => fact(`${t('story_level', x)}${x === level.level ? ` · ${t('story_current_rank')}` : ''}`, w.points(FLOORS[x - 1]))).join('')}`, n === level.rank ? ' data-now' : '');
    };
    return {
      title: t('story_levels'),
      body: `<div class="sy-scroll" data-scroll>${card(`<div class="sy-status">${rankArt(level.rank, 192, level.step)}${eyebrow(t('story_your_rank'))}<p class="ap-t-headline-medium">${w.rank(level.rank)}</p><p>${t('story_level', level.level)} · ${w.points(level.points)}</p>${legendLine(w, level)}${bar(level.fraction)}${goals(w, level)}</div>
${textButton('story-points', t(at.rules ? 'award_points_hide' : 'award_points_show'), ` aria-expanded="${Boolean(at.rules)}"`)}${at.rules ? rules : ''}`)}
${section(t('story_progression'), 'is-apart')}${Array.from({ length: 11 }, (_, i) => rank(i + 1)).join('')}<p>${t('story_explain_legend')}</p></div>`,
    };
  },
  acts: { 'story-points': (ui, { ui: at }) => { at.rules = !at.rules; ui.draw(); } },
};

const HOW = [
  ['full', 'story_display_full', 'story_display_full_help'],
  ['brief', 'story_display_brief', 'award_brief_help'],
  ['quiet', 'story_display_quiet', 'award_quiet_help'],
];
const toggle = (act, on, label, help) => `<button type="button" class="sy-switch" role="switch" aria-checked="${on}" data-act="${act}"><span><span class="ap-t-title-large">${label}</span>${help ? `<span class="sy-quiet">${help}</span>` : ''}</span><i class="ap-switch"></i></button>`;
/** The hour at which the listener listens most; 19:00 without a history. */
const usual = ({ hours, total }) => (total > 0 ? hours.indexOf(Math.max(...hours)) : 19) * 60;

const settings = {
  view(ui) {
    const { t, story: s, stats } = ui;
    const at = clockLabel(usual(stats));
    const status = s.reminder === 'off' ? t('audio_status_off') : s.reminder === 'auto' ? t('story_reminder_at', at) : clockLabel(s.minute);
    const outlined = (act, label) => `<button type="button" class="ap-btn ap-outlined sy-main" data-act="${act}">${label}</button>`;
    return {
      title: t('story_visibility'),
      body: `<div class="sy-scroll" data-scroll>${card(toggle('story-show', s.shown, t('story_show_badges'), s.shown ? '' : t('story_badges_hidden')))}
${s.shown ? `${section(t('story_display_when'), 'is-near')}${card(HOW.map(([mode, label, help]) => `<button type="button" class="ap-pick sy-pick" role="radio" aria-checked="${s.mode === mode}" data-act="story-mode-${mode}"><i class="ap-ring"></i><span><span class="ap-t-title-large">${t(label)}</span><span class="sy-quiet">${t(help)}</span></span></button>`).join(line), ` role="radiogroup" aria-label="${t('story_display_when')}"`)}
${card(toggle('story-counter', s.counter, t('award_counter'), t('award_counter_help')))}` : ''}
${section(t('story_reminders'), 'is-apart')}${card(`<p class="ap-t-title-large sy-accent">${status}</p>${quiet(t('story_reminder_info'))}
${outlined('reminder-auto', `${t('story_auto')} · ${at}`)}${outlined('reminder-hour', t('story_choose_time'))}${s.reminder === 'off' ? '' : textButton('reminder-off', t('audio_status_off'))}`)}</div>`,
    };
  },
  acts: {
    'story-show': (ui) => setDisplay(ui.phone, { show: !ui.story.shown }),
    ...Object.fromEntries(HOW.map(([mode]) => [`story-mode-${mode}`, (ui) => setDisplay(ui.phone, { mode })])),
    'story-counter': (ui) => setDisplay(ui.phone, { counter: !ui.story.counter }),
    'reminder-auto': (ui) => remind(ui, { reminder: 'auto' }),
    async 'reminder-hour'(ui) {
      const minute = await askTime(ui, ui.story.minute);
      if (minute !== null) remind(ui, { reminder: 'fixed', minute });
    },
    'reminder-off': (ui) => recordFor(ui.phone).set({ reminder: 'off' }),
  },
};
/** The first reminder is where Android asks for its permission; here the line under the phone says so, and the answer is yes. */
function remind({ phone }, patch) {
  const record = recordFor(phone);
  if (!record.state.allowed) phone.handOver('notifications');
  record.set({ ...patch, allowed: true });
}
/** Android's time picker, as an hour and minute field in the app's dialog. Resolves minutes after midnight, or null. */
function askTime({ phone, t }, minute) {
  return phone.dialog({
    label: phone.t('story_choose_time'), className: 'sy-dialog',
    build(box, close) {
      const id = `sy-time-${Math.random().toString(36).slice(2, 8)}`;
      box.innerHTML = `<div class="ap-field"><input id="${id}" type="time" required value="${clockLabel(minute)}" data-act="reminder-time"><label for="${id}">${t('story_choose_time')}</label></div>
<div class="ap-dialog-actions">${textButton('dialog-cancel', t('action_cancel'))}${textButton('dialog-confirm', t('profile_save'))}</div>`;
      const input = box.querySelector('input');
      const save = () => { const at = clockMinute(input.value); if (at !== null) close(at); };
      box.querySelector('[data-act="dialog-cancel"]').addEventListener('click', () => close(null));
      box.querySelector('[data-act="dialog-confirm"]').addEventListener('click', save);
      input.addEventListener('keydown', (event) => { if (event.key === 'Enter') { event.preventDefault(); save(); } });
    },
  });
}

export const ranksPages = { levels, settings };
