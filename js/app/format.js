/** The app's number formats (app-ui-spec A4). Seconds in, text out; always rounded down. */
export function timeLabel(seconds) {
  const total = Math.max(0, Math.floor(seconds + 1e-6));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = String(total % 60).padStart(2, '0');
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${s}` : `${m}:${s}`;
}

const marks = new Map();
/** 1.25 → "1.25", 1.5 → "1.5", 1 → "1". Add "×" yourself. With a language ('pl', 'pt-BR'), its decimal mark: "1,25". */
export function speedNumber(speed, lang = 'en') {
  if (!marks.has(lang)) {
    let mark = '.';
    try { mark = new Intl.NumberFormat(lang).formatToParts(1.5).find((p) => p.type === 'decimal')?.value ?? mark; } catch { /* a language the browser does not know */ }
    marks.set(lang, mark);
  }
  return String(Number(speed.toFixed(2))).replace('.', marks.get(lang));
}
export const speedLabel = (speed, lang) => `${speedNumber(speed, lang)}×`;

/** Minutes after midnight → "22:00", and back; null for what is no time of day. Also the value of <input type="time">. */
export const clockLabel = (minute) => `${String(Math.floor(minute / 60)).padStart(2, '0')}:${String(minute % 60).padStart(2, '0')}`;
export function clockMinute(text) {
  const [, h, m] = /^(\d{1,2}):(\d{2})$/.exec(text) ?? [];
  return h !== undefined && h < 24 && m < 60 ? h * 60 + Number(m) : null;
}
