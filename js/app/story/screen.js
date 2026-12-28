/**
 * The screen 'story' (StoryHost.kt): every badge page, one above the other. Open it with openStory() of hooks.js.
 * A page is { title, side?, body, ... } made from the record; it is drawn again, by patching, whenever the record changes.
 */
import { icon, registerScreen, setAttr } from '../index.js';
import { byKeyboard, firstControl } from '../focus.js';
import { styles } from '../styles.js';
import { listening } from '../screens/stats.js';
import './story.strings.js';
import './hooks.strings.js';
import { badgePages } from './badges.js';
import { badgeOf } from './data.js';
import { patch, watchPictures, wire, words } from './parts.js';
import { ranksPages } from './ranks.js';
import { recordFor, storyOf } from './record.js';
import { volumePages } from './volumes.js';

await styles('story');

const PAGES = { ...badgePages, ...ranksPages, ...volumePages };
const sessions = new WeakMap(); // the options of a screen → its pages, so that another language finds them as they were
const latest = new WeakMap(); // a phone → its last session, for a screen that is going one page further

/** What openStory() may ask for → a page of the stack. `null`: nothing to show there. */
function entryOf(phone, page, args = {}) {
  const s = storyOf(phone);
  const id = Number(args.id);
  switch (page) {
    case 'secrets': return { page: 'collection', ui: { secrets: true } };
    case 'riddle':
    case 'badge': {
      const badge = badgeOf.get(id);
      if (!badge) return { page: 'collection' };
      const award = s.awards.get(id);
      if (award && !award.claimed) return { page: 'seals', id };
      return { page: !award && badge.kind === 'secret' ? 'riddle' : 'badge', id };
    }
    case 'seals': return s.sealed.length ? { page: 'seals', id } : { page: 'collection' };
    case 'new':
      if (s.pending.length === 1) return entryOf(phone, 'badge', { id: s.pending[0].id });
      return s.pending.length ? { page: 'new', ids: s.pending.map((a) => a.id) } : { page: 'collection' };
    case 'intro': {
      const award = s.awards.get(id) ?? [...s.awards.values()].sort((a, b) => a.day - b.day || a.id - b.id)[0];
      return award ? { page: 'intro', id: award.id } : { page: 'collection' };
    }
    case 'volume': return { page: 'volume', volume: Math.min(Math.max(1, Number(args.volume) || 1), s.level.volume) };
    case 'bind': return s.level.volume > (Number(args.volume) || 1) ? { page: 'bind', volume: Number(args.volume) || 1 } : { page: 'volumes' };
    case 'share': return s.awards.get(id)?.claimed ? { page: 'share', id } : { page: 'collection' };
    default: return { page: PAGES[page] ? page : 'collection' };
  }
}

registerScreen('story', {
  mount(el, phone, opts) {
    let session = sessions.get(opts);
    if (!session) {
      if (opts.onward && latest.has(phone)) { session = latest.get(phone); session.stack.push(entryOf(phone, opts.page, opts.args)); }
      else session = { from: opts.from ?? 'stats', back: opts.back ?? {}, scroll: opts.scroll ?? 0, stack: [entryOf(phone, opts.page, opts.args)] };
      sessions.set(opts, session);
    }
    latest.set(phone, session);
    const w = words(phone);
    const box = document.createElement('div');
    box.className = 'sy sy-screen';
    // The sepia of a badge that is not earned: the rows of the app's colour matrix, offsets as parts of one.
    box.innerHTML = `<svg width="0" height="0" aria-hidden="true"><filter id="story-sepia" color-interpolation-filters="sRGB"><feColorMatrix values=".3 .59 .11 0 .0275 .22 .45 .09 0 .0235 .14 .27 .06 0 .0314 0 0 0 1 0"/></filter></svg><div class="sy-page"></div>`;
    el.append(box);
    const pageEl = box.lastElementChild;
    const top = () => session.stack.at(-1);
    let gone = false;

    /** What a page gets: the words, the record and the ways out. */
    const ui = {
      phone, w, t: w.t,
      get story() { return storyOf(phone); },
      get stats() { return listening.statsFor(phone); },
      get previous() { return session.stack.at(-2)?.page ?? null; },
      get from() { return session.from; },
      go(page, args) { leave(); session.stack.push(entryOf(phone, page, args)); arrive(); },
      back() {
        leave();
        if (session.stack.length > 1) { session.stack.pop(); arrive(true); return; }
        const { from, back, scroll } = session;
        if (from === 'story' || !from) { phone.navigate('stats'); return; }
        phone.show(from, back);
        // The screen is drawn anew: put its list back where it was, also when a part of it arrives a little later.
        const list = () => phone.screen === from && phone.el.querySelector(`.ap-view[data-screen="${from}"] [data-scroll]`);
        const restore = () => { const at = list(); if (at && at.scrollTop < scroll) at.scrollTop = scroll; };
        if (scroll) { restore(); requestAnimationFrame(restore); }
      },
      draw,
    };

    function draw() {
      if (gone) return;
      const entry = top();
      const page = PAGES[entry.page];
      entry.ui ??= {};
      const { title, side = '', body, bare = false, foot = '' } = page.view(ui, entry);
      pageEl.dataset.page = entry.page;
      setAttr(pageEl, 'aria-label', title.replace(/&amp;/g, '&'));
      patch(pageEl, `${bare ? '' : `<div class="sy-head"><button type="button" class="ap-btn ap-circle ap-plain" data-act="story-back" aria-label="${w.t('onboarding_back')}">${icon('back', 24)}</button><p class="ap-t-headline-medium">${title}</p>${side}</div>`}${body}${foot}`);
      page.after?.(ui, entry, pageEl);
    }
    const scroller = () => pageEl.querySelector('[data-scroll]');
    function leave() { const at = scroller(); if (at) top().scroll = at.scrollTop; }
    function arrive(back = false) {
      const inside = pageEl.contains(document.activeElement);
      pageEl.textContent = ''; // nothing of the page before may stay, not even for a moment
      draw();
      const at = scroller();
      if (at) at.scrollTop = back ? top().scroll ?? 0 : 0;
      if (inside) (byKeyboard() ? firstControl(pageEl) ?? pageEl : pageEl).focus({ preventScroll: true });
    }
    pageEl.tabIndex = -1;
    pageEl.setAttribute('role', 'group');

    const acts = { 'story-back': () => (PAGES[top().page].back ?? ui.back)(ui, top()) };
    for (const page of Object.values(PAGES)) {
      for (const [act, run] of Object.entries(page.acts ?? {})) acts[act] ??= (button) => (PAGES[top().page].acts?.[act] ?? run)(ui, top(), button);
    }
    const unwire = wire(pageEl, acts);
    const typed = (event) => PAGES[top().page].typed?.(ui, top(), event.target);
    pageEl.addEventListener('input', typed);
    const offs = [recordFor(phone).subscribe(draw), watchPictures(pageEl), unwire];
    draw();
    if (scroller()) scroller().scrollTop = top().scroll ?? 0;
    return {
      update() {},
      back() { acts['story-back'](); return true; },
      unmount() { leave(); gone = true; for (const off of offs) off(); pageEl.removeEventListener('input', typed); },
    };
  },
});
