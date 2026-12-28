/**
 * Strings of the replicas. Keys are the app's Android resource names, so any of its languages
 * can be registered from its own strings.xml without a mapping table.
 */
import { prefs } from '../site/prefs.js';
import en from './strings/en.js';
import pl from './strings/pl.js';

/** Android's own words, not the app's: only for the launcher and the system share sheet. */
const SYSTEM = {
  en: { sys_home: 'Home screen', sys_phone: 'Phone', sys_messages: 'Messages', sys_camera: 'Camera', sys_calendar: 'Calendar', sys_clock: 'Clock', sys_files: 'Files', sys_photos: 'Photos', sys_copy: 'Copy', sys_copied: 'Copied', sys_replica: 'Arlen, interactive preview' },
  pl: { sys_home: 'Ekran główny', sys_phone: 'Telefon', sys_messages: 'Wiadomości', sys_camera: 'Aparat', sys_calendar: 'Kalendarz', sys_clock: 'Zegar', sys_files: 'Pliki', sys_photos: 'Zdjęcia', sys_copy: 'Kopiuj', sys_copied: 'Skopiowano', sys_replica: 'Arlen, interaktywny podgląd' },
};

const languages = new Map([
  ['en', { dict: { ...en, ...SYSTEM.en }, rtl: false }],
  ['pl', { dict: { ...pl, ...SYSTEM.pl }, rtl: false }],
]);
const listeners = new Set();
const borrowed = new Set(); // 'pl:key' → a phone has shown the English text for want of its own

/**
 * Adds a language, or adds strings to one that exists. Missing keys fall back to English.
 * Phones already showing that language redraw themselves.
 */
export function registerAppLanguage(code, dict, { rtl } = {}) {
  const old = languages.get(code);
  languages.set(code, { dict: { ...old?.dict, ...dict }, rtl: rtl ?? old?.rtl ?? false });
  // New keys belong to screens that are not drawn yet. Redraw only when a text already in use changes.
  const changed = !old || Object.entries(dict).some(([key, text]) => {
    const shown = old.dict[key];
    return shown === undefined ? borrowed.delete(`${code}:${key}`) : JSON.stringify(shown) !== JSON.stringify(text);
  });
  if (changed) for (const fn of [...listeners]) fn(code);
}
export const hasAppLanguage = (code) => languages.has(code);
export const isRtl = (code) => Boolean(languages.get(code)?.rtl);
export const onAppLanguage = (fn) => { listeners.add(fn); return () => listeners.delete(fn); };

/** The language a phone with lang:'follow' shows: the visitor's app language, else the site's. */
export function followLang() {
  const { appLang, siteLang } = prefs.get();
  if (appLang && languages.has(appLang)) return appLang;
  return languages.has(siteLang) ? siteLang : 'en';
}

/** Android's folder suffix → a language tag: 'b+zh+Hans' → 'zh-Hans', 'pt-rBR' → 'pt-BR'. */
export const langTag = (code) => code.replace(/-r([A-Z]{2})$/, '-$1').replace(/^b\+/, '').replaceAll('+', '-');

const plurals = new Map();
function pluralForm(code, count) {
  const tag = langTag(code);
  if (!plurals.has(tag)) {
    let rules;
    try { rules = new Intl.PluralRules(tag); } catch { rules = new Intl.PluralRules('en'); }
    plurals.set(tag, rules);
  }
  return plurals.get(tag).select(count);
}

/** tIn('pl', 'player_chapter_of', 2, 4) → "Rozdział 2 z 4". Plurals use the first number given. */
export function tIn(code, key, ...args) {
  let lang = code;
  let text = languages.get(code)?.dict[key];
  if (text === undefined) { borrowed.add(`${code}:${key}`); lang = 'en'; text = languages.get('en').dict[key]; }
  if (text === undefined) {
    console.warn(`[arlen kit] missing app string: ${key}`);
    return key;
  }
  if (typeof text === 'object') {
    const count = args.find((a) => typeof a === 'number') ?? 0;
    text = text[pluralForm(lang, count)] ?? text.other;
  }
  let next = 0;
  return text.replace(/%(?:(\d+)\$)?([sd%])/g, (_, index, type) => (
    type === '%' ? '%' : String(args[index ? index - 1 : next++] ?? '')
  ));
}

/** Same, in the language replicas currently follow. */
export const t = (key, ...args) => tIn(followLang(), key, ...args);

/** Kotlin's localizedUppercase. */
export const upper = (code, text) => text.toLocaleUpperCase(langTag(code));
