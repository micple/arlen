/**
 * The page's one polite live region, and the player's news in it: chapter, sleep timer, bookmarks, speed.
 * One message per event however many phones show it, in the site's language. Silent during a rehearsal:
 * then the showcase's caption is the one voice.
 *
 *   announce('Saved.');                                   // plain text
 *   announce('Chapter 12 of 34, ', { text: 'Council of War', lang: 'en' });
 */
import { prefs } from '../site/prefs.js';
import { engine } from './engine.js';
import { speedLabel, timeLabel } from './format.js';
import { tIn } from './i18n.js';
import { isRehearsing } from './rehearsal.js';

const SETTLE_MS = 500; // a held arrow key or a drag is one change: the last one is said
const WORDS = {
  en: { minutes: { one: '%1$d minute', other: '%1$d minutes' }, off: 'Sleep timer canceled.', ended: 'The timer has ended. The book is paused.' },
  pl: { minutes: { one: '%1$d minuta', few: '%1$d minuty', many: '%1$d minut', other: '%1$d minuty' }, off: 'Wyłącznik czasowy anulowany.', ended: 'Wyłącznik czasowy zadziałał. Książka jest wstrzymana.' },
};

let region = null;
function make() {
  region = document.createElement('div');
  region.className = 'ap-live';
  region.setAttribute('role', 'status');
  region.setAttribute('aria-live', 'polite');
  region.setAttribute('aria-atomic', 'true');
  region.style.cssText = 'position:fixed;top:0;left:0;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap;pointer-events:none';
  document.body.append(region);
}

let clearing = 0;
export function announce(...parts) {
  if (isRehearsing()) return;
  if (!region?.isConnected) make();
  region.lang = prefs.get().siteLang;
  // A new node each time, so that the same words are news again.
  const line = document.createElement('p');
  for (const part of parts) {
    const span = document.createElement('span');
    span.textContent = typeof part === 'string' ? part : part.text;
    if (part.lang) span.lang = part.lang;
    line.append(span);
  }
  region.replaceChildren(line);
  clearTimeout(clearing);
  clearing = setTimeout(() => region.replaceChildren(), 6000); // not left for someone reading the page line by line
}

const say = (key, ...args) => tIn(prefs.get().siteLang, key, ...args);
const words = () => WORDS[prefs.get().siteLang] ?? WORDS.en;

const waiting = new Map();
/** Says it once the value has stopped changing. A rehearsal that begins meanwhile drops it. */
function settled(kind, tell) {
  clearTimeout(waiting.get(kind));
  if (isRehearsing()) return;
  waiting.set(kind, setTimeout(tell, SETTLE_MS));
}

engine.on('chapter', () => settled('chapter', () => {
  const s = engine.state;
  announce(`${say('player_chapter_of', s.chapterIndex + 1, s.chapterCount)}, `, { text: s.chapterTitle, lang: s.book.lang });
}));
engine.on('speed', () => settled('speed', () => announce(`${say('root_playback_speed')}: ${speedLabel(engine.state.speed)}`)));
engine.on('sleep-set', ({ mode, minutes }) => {
  const { siteLang } = prefs.get();
  const forms = words().minutes;
  const length = mode === 'chapter' ? say('root_end_chapter')
    : (forms[new Intl.PluralRules(siteLang).select(minutes)] ?? forms.other).replace('%1$d', minutes);
  announce(`${say('root_sleep_timer')}: ${length}`);
});
engine.on('sleep-cancel', () => announce(words().off));
engine.on('sleep-end', () => announce(words().ended));
engine.on('message', ({ key, args }) => announce(say(key, ...args.map((a) => (a?.time === undefined ? a : timeLabel(a.time))))));

// Made as soon as the kit loads: screen readers only watch a region that already exists.
if (document.body) make(); else addEventListener('DOMContentLoaded', make, { once: true });
