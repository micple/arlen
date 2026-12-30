/**
 * Two languages, both in index.html by the same keys: English in the elements, Polish in #polish (pl.js).
 * A page with a library, index.html, is loaded again when the language changes (turn.js); the others change their words in place.
 * On a Polish visit the page's last inline script has put the Polish in already and left the English in arlenEnglish.
 *
 *   [data-i18n="key"]                         → the element's text (the element must hold text only)
 *   [data-i18n-attr="aria-label:key;title:key"] → attributes
 *
 *   ready        promise: the page shows the right language
 *   lang()       'en' | 'pl', the language now on the page
 *   t(x)         x = 'some.key' or { en, pl } → text in that language
 *   onLang(fn)   fn(lang) after every switch, once the page text has changed; returns unsubscribe
 *   translate(root)  applies the current language to nodes added later
 */
import polish from './pl.js';
import { prefs } from './prefs.js';
import { turnPages } from './turn.js';

const english = new Map(Object.entries(window.arlenEnglish ?? {}));
const listeners = new Set();
let current = window.arlenEnglish ? 'pl' : 'en';

/** 'content:meta.description;title:x' → [['content','meta.description'], …] */
const attrPairs = (node) => node.dataset.i18nAttr.split(';').map((pair) => pair.split(':').map((s) => s.trim()));
const squash = (text) => text.replace(/[ \n\r\t]+/g, ' ').trim(); // keeps non-breaking spaces

function capture(root) {
  for (const node of root.querySelectorAll('[data-i18n]')) {
    if (!english.has(node.dataset.i18n)) english.set(node.dataset.i18n, squash(node.textContent));
  }
  for (const node of root.querySelectorAll('[data-i18n-attr]')) {
    for (const [attr, key] of attrPairs(node)) {
      if (!english.has(key)) english.set(key, node.getAttribute(attr) ?? '');
    }
  }
}

/**
 * Non-breaking spaces in Polish: after one-letter words, between a number and its unit, before a dash.
 * Applied to { en, pl } strings, so nobody has to type them by hand.
 */
function typeset(text) {
  return text
    .replace(/(?<=^|[\s(„\u00a0])([wziouaWZIOUA]) /g, '$1\u00a0')
    .replace(/(\d) (?=\p{Ll})/gu, '$1\u00a0')
    .replace(/ (?=[—–])/g, '\u00a0');
}

/** The last two words of a sentence stay together, so no paragraph ends on a line of one word. */
const bind = (text) => (/^(\S+\s+){4,}\S+$/.test(text) ? text.replace(/ (?=[^ \u00a0]+$)/, '\u00a0') : text);

export const lang = () => current;

export function t(text) {
  if (text && typeof text === 'object') return bind(current === 'pl' ? typeset(text.pl ?? text.en) : text.en);
  const value = (current === 'pl' && polish[text]) || english.get(text);
  if (value === undefined) {
    console.warn(`[i18n] no text for "${text}"`);
    return text;
  }
  return value;
}

export function onLang(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function translate(root = document) {
  for (const node of root.querySelectorAll('[data-i18n]')) {
    const text = t(node.dataset.i18n);
    if (squash(node.textContent) !== text) node.textContent = text;
  }
  for (const node of root.querySelectorAll('[data-i18n-attr]')) {
    for (const [attr, key] of attrPairs(node)) node.setAttribute(attr, t(key));
  }
}

function markSwitch() {
  for (const link of document.querySelectorAll('[data-set-lang]')) {
    if (link.dataset.setLang === current) link.setAttribute('aria-current', 'true');
    else link.removeAttribute('aria-current');
  }
}

function show(wanted) {
  if (current === wanted) return;
  current = wanted;
  document.documentElement.lang = wanted;
  translate();
  markSwitch();
  for (const fn of [...listeners]) {
    try {
      fn(current);
    } catch (error) {
      console.error('[i18n] listener failed', error);
    }
  }
}

capture(document);

show(prefs.get().siteLang);
if (document.querySelector('meta[name="arlen-audio-base-pl"]')) turnPages();
export const ready = Promise.resolve();

prefs.subscribe((next, prev) => {
  if (next.siteLang === prev.siteLang) return;
  // An address with ?lang= would undo the choice on reload, so keep it in step.
  const url = new URL(location.href);
  if (url.searchParams.has('lang')) {
    url.searchParams.set('lang', next.siteLang);
    history.replaceState(history.state, '', url);
  }
  show(next.siteLang);
});

document.addEventListener('click', (event) => {
  const link = event.target.closest?.('[data-set-lang]');
  if (!link || event.defaultPrevented || event.metaKey || event.ctrlKey || event.shiftKey) return;
  event.preventDefault();
  prefs.set({ siteLang: link.dataset.setLang });
});
