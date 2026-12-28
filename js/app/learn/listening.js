/** Four examples in the player (LessonListening.kt): chapters, speed, the kept place, the sleep timer. A made-up book of four ten-minute chapters. */
import { seekGlyph, timeLabel } from '../index.js';
import { ACCENT, ACCENT_TEXT, col, ease, el, glyph, HIGH, layer, MUTED, ON_ACCENT, row, WIDE } from './stage.js';

/** What the player shows at a second of an example. */
const FRAMES = {
  player: (t) => ({ seconds: 265, playing: false, whole: t >= 10.36, speed: 1 }),
  speed(t) {
    const other = t >= 8.52 && t < 10.95;
    return { seconds: other ? 81 : 265, playing: false, other, speed: t >= 5.08 && !other ? 1.25 : 1 };
  },
  resume: (t) => ({ seconds: Math.floor(262.6 + Math.min(t, 2.4) + Math.max(0, t - 9.98) + 1e-6), playing: t < 2.4 || t >= 9.98, speed: 1 }),
  // Only the last 30 seconds are quicker, after the sheet has closed.
  timer: (t) => ({ seconds: Math.min(600, t < 8.5 ? 562 + Math.floor(t) : 570 + Math.floor(((t - 8.5) * 30) / 4.6 + 1e-6)), playing: t < 13.1, timer: t >= 7.72 && t < 13.1, speed: 1 }),
};
const SPEEDS = [0.8, 1, 1.25, 1.5, 1.75, 2];
const total = (frame) => frame.seconds + 600;

/** The app's wave as one path: round bars of 3, 2 apart, inside `width` × `height`. */
function bars(width, height) {
  const count = Math.max(2, Math.min(120, Math.floor(width / 5)));
  const wide = (width - 2 * (count - 1)) / count;
  let path = '';
  for (let i = 0; i < count; i++) {
    const signal = Math.abs(Math.sin(i * 0.73) * 0.56 + Math.sin(i * 0.19) * 0.44);
    const h = Math.max(0, height * (0.22 + signal * 0.78) - wide);
    path += `M${(i * (wide + 2) + wide / 2).toFixed(2)} ${((height - h) / 2).toFixed(2)}v${h.toFixed(2)}`;
  }
  return `<svg width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" fill="none" stroke="currentColor" stroke-width="${wide.toFixed(2)}" stroke-linecap="round" focusable="false"><path d="${path}"/></svg>`;
}

function wave(d, name, frame) {
  const W = 280, H = 29;
  const rest = layer('color:var(--app-muted-28)');
  const done = layer(`color:${ACCENT_TEXT}`);
  rest.innerHTML = done.innerHTML = bars(W, H);
  const lines = layer('', rest, done);
  const thumb = el(`.ld-moves | position:absolute;top:0;inset-inline-start:-1.5px;width:3px;height:${H}px;border-radius:2px;background:${ACCENT}`);
  const dots = name === 'player' ? [1, 2, 3].map((i) => el(`position:absolute;bottom:-1.5px;inset-inline-start:${25 * i}%;margin-inline-start:-1.5px;width:3px;height:3px;border-radius:50%;background:${ACCENT_TEXT}`)) : [];
  d.on((t) => {
    const f = frame(t);
    const whole = name === 'player' ? ease(t, 10.12, 10.72) : 0;
    const chapter = f.seconds / 600;
    const at = chapter + (total(f) / 2400 - chapter) * whole;
    const volume = name === 'timer' ? Math.min(1, Math.max(0, (13.1 - t) / 4.6)) : 1;
    done.style.clipPath = d.rtl ? `inset(0 0 0 ${(100 - at * 100).toFixed(2)}%)` : `inset(0 ${(100 - at * 100).toFixed(2)}% 0 0)`;
    lines.style.transform = `scale(${d.rtl ? -1 : 1},${(0.08 + 0.78 * volume).toFixed(3)})`;
    thumb.style.transform = `translateX(${((d.rtl ? -1 : 1) * at * W).toFixed(2)}px)`;
    for (const dot of dots) dot.style.opacity = whole.toFixed(2);
  });
  return el(`height:${H}px;margin:0 3px`, lines, dots, thumb);
}

/** The player with one book in it. */
function page(d, name, item, chapter, frame) {
  const { t } = d;
  const explain = name === 'player';
  const chapters = row('flex:1;min-width:0;height:100%;margin-inline-end:4px;padding:0 3px',
    col('min-width:0;flex:0 1 auto', d.label(chapter, 13), d.label(t('player_chapter_of', 2, 4), 11, { color: MUTED })), glyph('down', 15, `margin-inline-start:4px;color:${ACCENT_TEXT}`));
  if (explain) d.tap(chapters, 3.35, 0.66);
  const scope = ['player_chapter_short', 'player_book_short'].map((key, i) => {
    const half = el('.ld-row.ld-half', d.label(t(key), 12, { color: 'inherit' }));
    d.toggle(half, 'is-on', (time) => (i === 1) === Boolean(frame(time).whole));
    if (explain && i) d.tap(half, 10.1, 0.52, { pill: true });
    return half;
  });
  const times = col('margin:0 3px',
    d.flow(row('justify-content:space-between;gap:8px', d.label((x) => timeLabel(frame(x).seconds), 11, { color: MUTED, css: 'flex:none' }),
      d.label((x) => t('player_left_in_chapter', timeLabel(600 - frame(x).seconds)), 11, { color: ACCENT_TEXT })), (x) => !frame(x).whole),
    row('justify-content:space-between;gap:8px', d.label((x) => t('player_book_percent', Math.round(total(frame(x)) / 24)), 12, { color: MUTED, grow: true }),
      d.toggle(d.label((x) => `${timeLabel(total(frame(x)))} / ${timeLabel(2400)}`, 12, { color: '', css: 'flex:none' }), 'is-accent', (x) => Boolean(frame(x).whole))));
  const seek = (back) => {
    const box = el('');
    box.innerHTML = seekGlyph(back, 24);
    box.querySelector('b').textContent = '30';
    return box;
  };
  const play = el(`width:42px;height:42px;display:grid;place-items:center;border-radius:50%;background:${ACCENT};color:${ON_ACCENT}`,
    ['play', 'pause'].map((which) => d.show(layer('display:grid;place-items:center', glyph(which, 19)), (x) => frame(x).playing === (which === 'pause'))));
  if (name === 'resume') d.tap(play, 2.4, 0.5, { pill: true });
  const rail = [['player_speed_short', null], ['player_sleep_short', 'sleep'], ['root_mark', 'add-bookmark'], ['detail_chapters', 'list']].map(([key, sign], i) => {
    const cell = el('.ld-col.ld-cell', sign ? glyph(sign, 17) : d.label((x) => d.speed(frame(x).speed), 16, { color: ACCENT_TEXT }), d.label(t(key), 11));
    cell.style.flexGrow = i < 2 ? 0.92 : 1.08;
    d.toggle(cell, 'is-on', (x) => (i === 1 && Boolean(frame(x).timer)) || (i === 0 && name === 'speed'));
    if (!i && name === 'speed') d.tap(cell, 2.25, 0.5);
    if (i === 1 && name === 'timer') d.tap(cell, 2.3, 0.5);
    return cell;
  });
  return el('.ld-layer.ld-col | align-items:center',
    el(`width:100%;height:100px;display:grid;place-items:center`, d.landscape(item, 'position:absolute;inset:0', { behind: true }),
      layer('bottom:-1px;background:linear-gradient(transparent 55%, var(--app-bg) 98%)'), d.jacket(item, 66, 92)),
    d.label(item.title, 19, { heading: true, css: 'max-width:304px' }), d.label(item.author, 12, { color: MUTED }),
    col('flex:1;width:306px;margin:7px 9px;padding:5px 10px;justify-content:space-evenly;border-radius:15px;background:var(--app-surface);box-shadow:inset 0 0 0 1px var(--app-divider)',
      row('height:35px', chapters, row('width:151px;height:32px;padding:2px;border-radius:99px;background:var(--app-bg)', scope)),
      wave(d, name, frame), times,
      row('height:47px;justify-content:space-evenly', glyph('previous-chapter', 17), seek(true), play, seek(false), glyph('next-chapter', 17)),
      el('height:1px;background:var(--app-divider)'), row('height:40px', rail)));
}

/** A sheet of the player that comes up at `open` and goes at `close`. */
function sheet(d, open, close, ...kids) {
  const part = (t) => ease(t, open, open + 0.58) - ease(t, close, close + 0.58);
  const dim = d.move(layer('background:#000'), (t) => ({ o: 0.58 * part(t) }));
  const panel = col('position:absolute;inset:auto 0 0;gap:7px;padding:10px 16px 17px;border-radius:22px 22px 0 0;background:var(--app-surface)',
    el(`align-self:center;width:36px;height:4px;border-radius:2px;background:${MUTED}`), kids);
  d.on((t) => { panel.style.transform = `translateY(${((1 - part(t)) * 100).toFixed(2)}%)`; });
  panel.classList.add('ld-moves');
  return d.show(layer('z-index:5;overflow:hidden', dim, panel), (t) => t >= open && t <= close + 0.58);
}

function chapterSheet(d) {
  const { t } = d;
  const names = ['I · Oslo', 'II · Skagen', 'III · Bergen', 'IV · Tromsø'];
  return sheet(d, 3.42, 6.34,
    row('height:36px', d.label(t('player_chapters_count', 4), 12, { color: ACCENT_TEXT, grow: true }),
      d.tap(row('max-width:125px;height:100%;padding:0 9px;justify-content:center', d.label(t('player_done'), 13, { color: ACCENT_TEXT })), 6.25, 0.5)),
    names.map((name, i) => {
      const here = i === 1;
      return row(`height:${here ? 56 : 35}px;padding:0 10px;border-radius:11px;${here ? 'background:var(--app-bg)' : ''}`,
        here ? row(`width:26px;color:${ACCENT_TEXT}`, glyph('play', 12)) : d.label(String(i + 1), 12, { color: MUTED, css: 'flex:none;width:26px' }),
        col('flex:1;min-width:0;gap:6px',
          row('', d.label(name, 16, { heading: true, grow: true }), d.label(`${here ? `${timeLabel(265)} / ` : ''}${timeLabel(600)}`, 12, { color: MUTED, css: 'flex:none' })),
          here && el('height:5px;border-radius:3px;background:var(--app-divider)', el(`width:${(265 / 6).toFixed(1)}%;height:100%;border-radius:3px;background:${ACCENT}`))));
    }));
}

const OUTLINE = 'box-shadow:inset 0 0 0 1px var(--app-outline)';

function speedSheet(d, frame) {
  const { t } = d;
  const rail = el('.ld-moves | position:absolute;top:7.5px;height:8px;inset-inline-start:-4px;border-radius:4px');
  rail.style.background = ACCENT;
  const thumb = el('position:absolute;top:0;width:4px;height:23px;margin-inline-start:-2px;border-radius:2px;background:var(--app-ink)');
  d.on((x) => {
    const at = (20 + 10 * ease(x, 5, 5.41)).toFixed(2);
    rail.style.width = `calc(${at}% + 4px)`;
    thumb.style.insetInlineStart = `${at}%`;
  });
  const step = (name) => el(`padding:10px;border-radius:50%;${OUTLINE}`, glyph(name, 18));
  return sheet(d, 2.32, 6.46,
    d.label(t('root_playback_speed'), 14, { color: MUTED }),
    row('height:54px;justify-content:space-between', step('minus'), d.label((x) => d.speed(frame(x).speed), 32, { color: ACCENT_TEXT }), step('plus')),
    d.label((x) => t('root_speed_left_at_speed', timeLabel((2400 - 865) / (x >= 5.08 ? 1.25 : 1))), 12, { color: MUTED, css: 'align-self:center' }),
    el('height:23px;margin:0 5px', el('position:absolute;inset:7.5px -4px;border-radius:4px;background:rgb(from var(--app-outline) r g b / .26)'), rail, thumb),
    row('height:53px;gap:4px', SPEEDS.map((preset) => {
      const pill = el('.ld-row.ld-choice | flex:1;height:40px', d.label(d.speed(preset), 12, { color: 'inherit' }));
      d.toggle(pill, 'is-on', (x) => preset === (x >= 5.08 ? 1.25 : 1));
      if (preset === 1.25) d.tap(pill, 5, 0.5, { pill: true });
      return pill;
    })));
}

function sleepSheet(d) {
  const { t } = d;
  const box = `border-radius:10px;${OUTLINE}`;
  return sheet(d, 2.37, 7.76,
    d.label(t('root_sleep_timer'), 12, { color: MUTED }), d.label(t('root_pause_after'), 20, { heading: true }),
    [[5, 10, 15], [30, 45, 60]].map((line) => row('gap:6px', line.map((n) => row(`flex:1;height:32px;justify-content:center;${box}`, d.label(t('root_minutes', n), 12))))),
    d.tap(row(`height:34px;justify-content:center;${box}`, d.label(t('root_end_chapter'), 13)), 7.64, 0.76),
    col(`padding:5px;${box}`, ['root_shake_to_restart', 'root_fade_out'].map((key, i) => {
      // The fade is on by default: the setting is pointed out, without a finger that would seem to switch it off.
      const line = row('height:37px;padding:0 8px', d.label(t(key), 13, { grow: true, css: 'margin-inline-end:8px' }),
        row(`width:36px;height:21px;padding:3px;border-radius:99px;justify-content:${i ? 'flex-end' : 'flex-start'};background:${i ? ACCENT : 'var(--app-divider)'}`,
          el(`width:15px;height:15px;border-radius:50%;background:${i ? ON_ACCENT : MUTED}`)));
      return i ? d.tap(line, 5.05, 0.5, { only: true }) : line;
    })));
}

/** The library that slides over the player, and in it another book's page. */
function comeBack(d) {
  const { t, books } = d;
  const { north, orbit, fantasy } = books;
  const card = col(`padding:11px;gap:5px;border-radius:15px;background:var(--app-surface);box-shadow:inset 0 0 0 1px var(--app-divider)`,
    d.label(t('library_continue_listening'), 11, { color: ACCENT_TEXT }),
    row('', col('flex:1;min-width:0;margin-inline-end:8px;align-items:flex-start', d.label(north.title, 18, { heading: true }), d.label(north.author, 12, { color: MUTED }),
      d.label(`II · Skagen · ${timeLabel(265)}`, 12, { color: MUTED, css: 'margin:7px 0' }), d.tap(d.action(t('detail_resume'), 'play', 'height:32px'), 9.9, 0.64, { pill: true })),
    d.jacket(north, 74, 104)));
  const first = d.tap(layer('width:62px;inset:0 auto 0 0;inset-inline:0 auto'), 5.3, 0.5);
  const home = d.move(layer('z-index:5;padding:14px;background:var(--app-bg)',
    d.label(t('start_fantasy'), 22, { heading: true }), el('height:9px'), card, d.label(d.count(fantasy.length), 13, { color: MUTED, css: 'margin:10px 0' }),
    el('height:86px', d.strip(fantasy, 62, 'height:86px', () => 0), first)),
  (x) => ({ y: HIGH * (1 - ease(x, 2.98, 3.52) + ease(x, 10.03, 10.6)) }));
  home.classList.add('ld-col');
  const back = d.tap(el('position:absolute;top:10px;inset-inline-start:10px;width:34px;height:34px;display:grid;place-items:center;border-radius:50%;background:var(--app-surface)', glyph('back', 18)), 7.41, 0.5, { pill: true });
  const other = d.move(el('.ld-layer.ld-col | z-index:5;align-items:center;background:var(--app-bg)',
    el('width:100%;height:192px;display:grid;place-items:center', d.landscape(orbit, 'position:absolute;inset:0', { behind: true }), layer('bottom:-1px;background:linear-gradient(transparent 67%, var(--app-bg) 98%)'), d.jacket(orbit, 113, 160), back),
    d.label(orbit.title, 22, { heading: true, css: 'max-width:300px' }), d.label(orbit.author, 15, { color: MUTED, css: 'margin-top:5px' }),
    d.action(t('action_play'), 'play', 'margin-top:24px;width:182px;height:43px')),
  (x) => ({ x: WIDE * (1 - ease(x, 5.42, 5.91) + ease(x, 7.5, 8.05)) }));
  return [d.show(home, (x) => x >= 2.98 && x <= 10.6), d.show(other, (x) => x >= 5.42 && x <= 8.05)];
}

function listening(name) {
  return (d) => {
    const frame = FRAMES[name];
    const { north, coffee } = d.books;
    const root = layer('overflow:hidden');
    if (name === 'speed') {
      const slide = (item, chapter, other) => {
        const mine = (x) => Boolean(frame(x).other) === other;
        return d.show(d.move(page(d, name, item, chapter, (x) => ({ ...frame(x), ...(!mine(x) && { seconds: other ? 81 : 265, speed: other ? 1 : 1.25 }) })), (x) => {
          const travel = ease(x, 8.18, 8.86) - ease(x, 10.61, 11.29);
          const shift = other ? 1 - travel : -travel;
          return { x: WIDE * shift * 0.44, o: Math.min(1, Math.max(0, 1 - 2 * Math.abs(shift))) };
        }), mine);
      };
      root.append(slide(north, 'II · Skagen', false), slide(coffee, 'II · Lima', true), speedSheet(d, frame));
      return root;
    }
    root.append(page(d, name, north, 'II · Skagen', frame));
    if (name === 'player') root.append(chapterSheet(d));
    if (name === 'timer') root.append(sleepSheet(d));
    if (name === 'resume') root.append(...comeBack(d));
    return root;
  };
}

export const player = listening('player');
export const speed = listening('speed');
export const resume = listening('resume');
export const timer = listening('timer');
