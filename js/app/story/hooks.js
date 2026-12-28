/**
 * What the other screens call: docs/spec2/CONTRACT.md, section 3, and docs/spec2/api-badges.md. Small: it may load together with the player.
 * The cards, the pages, the catalogue of badges and every picture are loaded when they are first drawn.
 */
import { icon, onTap, setAttr } from '../index.js';
import { clearRecord, recordFor, storyOf } from './record.js';
import './hooks.strings.js';

const MODE_KEYS = { full: 'story_display_full', brief: 'story_display_brief', quiet: 'story_display_quiet', hidden: 'story_mode_hidden' };
/** Where Back leads from a screen that was opened by another one, when nobody says it. */
const PARENTS = { book: 'library', settings: 'profile' };

let cards = null; // cards.js, once it is there
let listening = null; // of the Stats screen, once a card or a page needed it
const loadCards = () => import('./cards.js').then((module) => { cards = module; listening = module.listening; return module; });

/** `today`: seconds of audio heard today, null until a card or a page was drawn; `gold`: golden bookmarks held. */
export function storyState(phone) {
  const s = storyOf(phone);
  const { level, rank, points, next } = s.level;
  const stats = listening?.statsFor(phone);
  return {
    shown: s.shown, mode: s.mode, counter: s.counter, level, rank: { n: rank, name: phone.t(`story_ranks:${rank - 1}`) }, points, toNext: next - points,
    newCount: s.pending.length, seals: s.sealed.length, claimed: s.claimed.length, secrets: s.secrets, latest: s.claimed.slice(0, 4).map((a) => a.id),
    volume: s.level.volume, pinned: s.pin, today: stats ? cards.heardToday(stats) : null, gold: s.gold,
  };
}

/** Draws a card of cards.js into `host`, at once when that module is there. `room`: the height kept until then. */
function later(host, phone, name, room) {
  let card = null;
  let gone = false;
  const start = (module) => { if (!gone) { host.style.minHeight = ''; card = module[name](host, phone); } };
  if (cards) start(cards);
  else {
    if (storyOf(phone).shown) host.style.minHeight = `${room}px`;
    loadCards().then(start, (error) => { host.style.minHeight = ''; console.info('[arlen kit] ./story/cards.js is not available', error); });
  }
  return { update() { card?.update(); }, destroy() { gone = true; card?.destroy(); } };
}
/** Part 2 of Stats: new badges, level and goal, seals, latest badges, display, times. */
export const statsCards = (host, phone) => later(host, phone, 'statsCards', storyOf(phone).unlocked ? 980 : 480);
/** The rank under the name on "You". */
export const profileRank = (host, phone) => later(host, phone, 'profileRank', 60);
/** The badge card of "You". */
export const profileCard = (host, phone) => later(host, phone, 'profileCard', storyOf(phone).unlocked ? 372 : 100);

/** The medal in the top row of the player and of a book's page; the host is hidden while there is nothing new. `back`: options the screen gets on the way back. */
export function medalPill(host, phone, back = {}) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'ap-btn';
  button.dataset.act = 'story-medal';
  button.style.cssText = 'display:flex;align-items:center;justify-content:center;min-width:48px;height:48px;border-radius:24px;color:var(--app-accent-text)';
  button.innerHTML = `<span style="display:flex;align-items:center;gap:6px;height:36px;padding:0 11px;border:1px solid rgb(from var(--app-accent-text) r g b / .3);border-radius:18px;background:rgb(from var(--app-accent-text) r g b / .09)">${icon('award-medal', 23)}<b style="font:700 15px/18px Inter,sans-serif"></b></span>`;
  const count = button.querySelector('b');
  onTap(button, () => openStory(phone, 'new', { back }));
  host.append(button);
  const update = () => {
    const s = storyOf(phone);
    const n = s.mode === 'full' || s.mode === 'brief' ? s.pending.length : 0;
    host.hidden = !n;
    if (count.textContent !== String(n)) count.textContent = String(n);
    setAttr(button, 'aria-label', phone.t('story_new_badge_count', String(n)));
  };
  const off = recordFor(phone).subscribe(update);
  update();
  return { update, destroy() { off(); button.remove(); } };
}

/** The line under "Badges and reminders" in Settings. */
export const settingsDetail = (phone) => phone.t(MODE_KEYS[storyOf(phone).mode]);

/**
 * page: 'collection' | 'secrets' | 'badge' { id } | 'seals' { id? } | 'levels' | 'new' | 'intro' { id? } | 'settings' | 'volumes' | 'volume' { volume } |
 * 'bind' { volume } | 'memories' | 'share' { id }. Over an open badge page it goes one page further; from any other screen Back returns to that screen,
 * with `args.back` as its options.
 */
export function openStory(phone, page = 'collection', args = {}) {
  const { back = {}, ...rest } = args;
  if (phone.screen === 'story') { phone.show('story', { page, args: rest, onward: true, force: true }); return phone; }
  const from = phone.screen;
  const options = { ...back };
  const view = from && phone.el.querySelector(`.ap-view[data-screen="${from}"]`);
  if (from === 'book') options.bookId ??= view.querySelector('[data-book]')?.dataset.book;
  if (PARENTS[from]) options.from ??= PARENTS[from];
  const scroll = view?.querySelector('[data-scroll]')?.scrollTop ?? 0;
  phone.navigate('story', { page, args: rest, from, back: options, scroll });
  return phone;
}

/** For "Clear listening history": with `badges` they go too, otherwise they stay without dates. What "My story" would lose first: journal(). */
export const clearHistory = (phone, { badges = true } = {}) => clearRecord(phone, { badges });
/** { entries, titles } written into the volumes of "My story", or null when nothing was. */
export function journal(phone) {
  const all = Object.values(recordFor(phone).state.bindings);
  return all.length ? { entries: all.filter((b) => b.note.trim()).length, titles: all.filter((b) => b.title.trim()).length } : null;
}
