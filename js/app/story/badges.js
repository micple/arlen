/** Pages about badges: the collection, one badge, a riddle, seals, new badges, the introduction, sharing. Reference: docs/spec2/3-queue-stats-you.md, 1.6 to 1.14. */
import { inEdition } from '../edition.js';
import { announce, icon } from '../index.js';
import { goals, sealLink } from './cards.js';
import { badgeOf, badges, badgeUrl, chapters, load, meter } from './data.js';
import { card, bar, chip, esc, eyebrow, fact, face, key, link, main, medallion, quiet, rankArt, seal, section, textButton, volumePicture } from './parts.js';
import { audiobooksOf, bookNow, FOLLOW_MAX, follow, levelAt, markSeen, openSeals, pinRiddle, recordFor } from './record.js';

import config from '../../../site.config.js';

const LINK = config.storeUrl || document.querySelector('meta[property="og:url"]')?.content || new URL('./', document.baseURI).href;
const scroll = (body, more = '') => `<div class="sy-scroll ${more}" data-scroll>${body}</div>`;
/** Does a book of the listener's answer a riddle? A download is another copy of the same title, as in the app. */
const answers = (fits, book) => fits.some((id) => id === book.id || (key(bookNow(id)?.title) === key(book.title) && key(bookNow(id)?.author) === key(book.author)));
const isSecret = (id) => badgeOf.get(id).kind === 'secret';

/* ---------- collection ---------- */

function tile(ui, s, b) {
  const { w, t } = ui;
  const award = s.awards.get(b.id);
  const secret = b.kind === 'secret';
  const percent = () => `${meter(b, s, ui.stats).percent}%`;
  let name;
  let under = '';
  let spoken;
  if (award?.claimed) {
    name = w.name(b);
    under = `<span>${t('story_earned_rank')}</span><span class="sy-accent">${w.points(b.points)}</span>`;
    spoken = [name, t('story_earned'), w.points(b.points), w.picture(b)];
  } else if (award) {
    name = t('story_seal');
    under = `<span class="sy-accent">${t('story_open')}</span>`;
    spoken = [name, t('story_open')];
  } else if (secret) {
    name = w.riddle(b);
    const followed = s.tracked.includes(b.id);
    if (followed) under = `<span>${percent()}</span>`;
    spoken = [name, w.chapter(b.chapter), t('story_mystery'), ...(followed ? [percent()] : [])];
  } else {
    name = w.name(b);
    under = `<span>${percent()}</span>`;
    spoken = [name, t('story_progress'), percent()];
  }
  return `<button type="button" class="ap-btn sy-tile" data-act="story-tile" data-id="${b.id}" aria-label="${spoken.join(', ')}">${face(b, s, ui.stats)}<span class="sy-name">${name}</span><span class="sy-under ap-t-label-medium">${under}</span></button>`;
}
const collection = {
  view(ui, { ui: at }) {
    const { t, w, story: s } = ui;
    const secrets = at.secrets ?? false;
    const filter = at.filter ?? 0;
    const has = (b) => Boolean(s.awards.get(b.id)?.claimed);
    const shown = (b) => filter === 0 || has(b) === (filter === 1);
    const tab = (label, on, n, i) => `<button type="button" role="tab" aria-selected="${on}" data-act="story-tab-${i}"><span class="ap-t-title-large">${label}</span><span class="ap-t-label-medium">${n} / 50</span></button>`;
    const groups = chapters.filter((c) => (c.kind === 'secret') === secrets).map((c) => [c, c.badges.map((id) => badgeOf.get(id)).filter(shown)]).filter(([, list]) => list.length);
    const dots = Array.from({ length: s.columns ** 2 }, (_, i) => `<circle cx="${(i % s.columns) + 0.5}" cy="${Math.floor(i / s.columns) + 0.5}" r=".34"/>`).join('');
    return {
      title: t('story_collection'),
      side: `<button type="button" class="ap-btn ap-text-btn sy-columns" data-act="story-columns" aria-label="${t('story_columns', s.columns)}"><svg width="20" height="20" viewBox="0 0 ${s.columns} ${s.columns}" fill="currentColor" aria-hidden="true">${dots}</svg>${s.columns}</button>`,
      body: scroll(`<div class="sy-tabs" role="tablist">${tab(t('story_achievements'), !secrets, s.claimed.length - s.secrets, 0)}${tab(t('story_secrets'), secrets, s.secrets, 1)}</div>
<div class="sy-chips">${['filter_all', 'story_earned', 'story_locked'].map((k, i) => chip(`story-filter-${i}`, t(k), filter === i)).join('')}</div>
${s.sealed.length ? sealLink(w, s) : ''}
${secrets && filter !== 1 && s.tracked.length ? `${section(t('story_trails'))}<div class="sy-strip" data-strip>${s.tracked.map((id) => chip('story-trail', `${w.chapter(badgeOf.get(id).chapter)} · ${w.riddle(badgeOf.get(id))}`, s.pin === id, ` data-id="${id}"`)).join('')}</div>` : ''}
${groups.length ? '' : quiet(t('story_no_matches'))}
${groups.map(([c, list]) => `<div data-key="${c.id}" class="sy-chapter">${section(w.chapter(c.id))}<div class="sy-grid" style="--n:${s.columns}">${list.map((b) => tile(ui, s, b)).join('')}</div></div>`).join('')}`, 'sy-collection'),
    };
  },
  acts: {
    ...Object.fromEntries([0, 1].map((i) => [`story-tab-${i}`, (ui, { ui: at }) => { at.secrets = i === 1; ui.draw(); }])),
    ...Object.fromEntries([0, 1, 2].map((i) => [`story-filter-${i}`, (ui, { ui: at }) => { at.filter = i; ui.draw(); }])),
    'story-columns': (ui) => recordFor(ui.phone).set({ columns: ui.story.columns === 3 ? 4 : 3 }),
    'story-tile': (ui, _, b) => ui.go('badge', { id: b.dataset.id }),
    'story-trail': (ui, _, b) => ui.go('badge', { id: b.dataset.id }),
    'story-seals': (ui) => ui.go('seals'),
  },
};

/* ---------- one badge ---------- */

function badgeBody(ui, b, lazy) {
  const { t, w, story: s } = ui;
  const award = s.awards.get(b.id);
  const m = meter(b, s, ui.stats);
  return `${face(b, s, ui.stats, { large: true, lazy, alt: w.picture(b) })}<p class="ap-eyebrow">${w.chapter(b.chapter)}</p><p class="ap-t-headline-large">${w.name(b)}</p>
<p class="ap-t-headline-small sy-accent">${w.points(b.points)}</p><p>${w.rule(b)}</p>
${award ? (award.day === null ? '' : quiet(t('story_when', w.date(award.day)))) : `<p>${w.progress(b, m)}</p>${bar(m.fraction)}${b.chapter === 'returns' ? quiet(t('story_reread_detail')) : ''}`}`;
}
const wired = new WeakSet(); // galleries that listen to their scrolling
const badge = {
  view(ui, entry) {
    const { t, story: s } = ui;
    if (!s.awards.get(entry.id)?.claimed) return { title: t('story_achievements'), body: scroll(badgeBody(ui, badgeOf.get(entry.id), false), 'is-mid') };
    const at = entry.ui;
    at.ids ??= badges.filter((b) => s.awards.get(b.id)?.claimed).map((b) => b.id); // a badge that is new meanwhile must not move the page
    at.i ??= at.ids.indexOf(entry.id);
    const many = at.ids.length > 1;
    const step = (act, name, label, off) => (many ? `<button type="button" class="ap-btn ap-circle" data-act="${act}" aria-label="${t(label)}"${off ? ' aria-disabled="true"' : ''}>${icon(name, 24)}</button>` : '');
    return {
      title: t('story_earned'),
      side: many ? `<span class="ap-t-label-medium sy-quiet sy-place">${at.i + 1} / ${at.ids.length}</span>` : '',
      body: `<div class="sy-gallery">${at.ids.map((id, i) => `<div class="sy-scroll is-mid" data-key="page${id}"${i === at.i ? ' data-scroll' : ' inert'}>${Math.abs(i - at.i) > 1 ? '' : badgeBody(ui, badgeOf.get(id), false)}</div>`).join('')}</div>`,
      foot: `<div class="sy-foot">${step('story-previous', 'back', 'story_previous', at.i === 0)}${main('story-share', t('story_share'))}${step('story-next', 'chevron-right', 'story_following', at.i === at.ids.length - 1)}</div>`,
    };
  },
  after(ui, { ui: at }, el) {
    const strip = el.querySelector('.sy-gallery');
    if (!strip) return;
    if (strip.children[at.i] && !at.settling) strip.scrollLeft = strip.children[at.i].offsetLeft;
    if (!wired.has(strip)) {
      wired.add(strip);
      strip.addEventListener('scroll', () => { // a finger turns the pages
        const i = Math.round(strip.scrollLeft / strip.clientWidth);
        if (i === at.i || !at.ids[i]) return;
        at.i = i;
        at.settling = true;
        ui.draw();
        at.settling = false;
      }, { passive: true });
    }
    queueMicrotask(() => markSeen(ui.phone, at.ids[at.i]));
  },
  acts: {
    'story-previous': (ui, { ui: at }) => { at.i--; ui.draw(); },
    'story-next': (ui, { ui: at }) => { at.i++; ui.draw(); },
    'story-share': (ui, { ui: at }) => ui.go('share', { id: at.ids[at.i] }),
  },
};

/* ---------- a riddle ---------- */

const riddle = {
  view(ui, entry) {
    const { t, w, story: s } = ui;
    const { id, ui: at } = entry;
    const b = badgeOf.get(id);
    const followed = s.tracked.includes(id);
    const full = s.tracked.length >= FOLLOW_MAX && !followed;
    const m = meter(b, s, ui.stats);
    const books = audiobooksOf(ui.phone);
    const fits = at.hunch?.[id] ?? [];
    const guessed = books.find((x) => x.id === at.guess);
    return {
      title: t('story_secrets'),
      body: scroll(`${face(b, s, ui.stats, { size: 156 })}<p class="ap-t-headline-medium">${w.chapter(b.chapter)}</p><p class="sy-accent">${w.riddle(b)}</p>
${followed ? `<p>${t('story_progress')} · ${m.percent}%</p>${bar(m.fraction)}` : ''}
${card(`${textButton('story-hint', t(at.hint ? 'story_hide_hint' : 'story_hint'), ` aria-expanded="${Boolean(at.hint)}"`)}${at.hint ? `<p class="ap-t-title-large">${w.hint(b)}</p>` : ''}
${at.hunch ? fact(t('story_in_library'), books.filter((x) => answers(fits, x)).length) : ''}
${guessed ? (answers(fits, guessed) ? `<p class="sy-accent">${t('story_right')}</p><p>${w.reply(b)}</p>` : `<p>${t('story_try_again')}</p>`) : ''}
${books.length ? main('story-guess', t('story_guess'), { off: !at.hunch }) : quiet(t('story_no_books'))}`)}
${quiet(t(full ? 'story_tracking_full' : 'story_tracking_info'))}
<button type="button" class="ap-btn ap-outlined sy-main" data-act="story-track"${full ? ' aria-disabled="true"' : ''}>${t(followed ? 'story_stop' : 'story_track')}</button>
${followed ? textButton('story-pin', t(s.pin === id ? 'story_unpin' : 'story_pin')) : ''}`, 'is-mid'),
    };
  },
  after(ui, { ui: at }) {
    if (at.hunch || at.asked) return;
    at.asked = true;
    load(inEdition({ en: 'hunch', pl: 'hunch.pl' })).then((fits) => { at.hunch = fits; ui.draw(); }, () => { at.asked = false; });
  },
  acts: {
    'story-hint': (ui, { ui: at }) => { at.hint = !at.hint; ui.draw(); },
    'story-track': (ui, { id }) => follow(ui.phone, id),
    'story-pin': (ui, { id }) => pinRiddle(ui.phone, id),
    async 'story-guess'(ui, { id, ui: at }) {
      const answer = await askBook(ui);
      if (!answer) return;
      at.guess = answer;
      ui.draw();
      const right = answers(at.hunch[id] ?? [], audiobooksOf(ui.phone).find((b) => b.id === answer));
      announce({ text: ui.phone.t(right ? 'story_right' : 'story_try_again'), lang: ui.phone.lang });
    },
  },
};
/** GuessBook: the listener's own audiobooks, with a search. Resolves the id of the chosen one. */
function askBook({ phone, t }) {
  const books = audiobooksOf(phone);
  return phone.dialog({
    label: phone.t('story_guess'), className: 'sy-dialog',
    build(box, close) {
      const field = `sy-guess-${Math.random().toString(36).slice(2, 8)}`;
      box.innerHTML = `${section(t('story_guess'))}<div class="ap-field"><input id="${field}" type="text" autocomplete="off" enterkeyhint="search" data-act="story-guess-search"><label for="${field}">${t('story_search')}</label></div>
${quiet(t('story_chapter_rule'))}<div class="sy-guesses"></div><div class="ap-dialog-actions">${textButton('dialog-cancel', t('action_close'))}</div>`;
      const list = box.querySelector('.sy-guesses');
      const input = box.querySelector('input');
      const draw = () => {
        const wanted = key(input.value);
        list.innerHTML = books.filter((b) => key(b.title).includes(wanted) || key(b.author).includes(wanted))
          .map((b) => `<button type="button" class="ap-btn" data-act="story-guess-book" data-book="${b.id}"><span class="ap-t-title-medium" lang="${b.lang}">${esc(b.title)}</span><span class="sy-quiet">${esc(b.author ?? '')}</span></button>`).join('');
      };
      input.addEventListener('input', draw);
      box.addEventListener('click', (event) => {
        const button = event.target.closest('button');
        if (button) close(button.dataset.book ?? null);
      });
      draw();
    },
  });
}

/* ---------- seals ---------- */

function discovery(ui, award) {
  const { t, w } = ui;
  const b = badgeOf.get(award.id);
  const rare = b.points >= 500;
  return `<p class="ap-eyebrow">${t(rare ? 'story_rare' : b.kind === 'secret' ? 'story_secret_award' : 'story_new_badge')}</p>
<div class="sy-found${rare ? ' is-rare' : ''}">${medallion(b.id, { large: true, lazy: false, alt: w.picture(b) })}</div>
<p class="ap-t-headline-large">${w.name(b)}</p><p class="ap-t-headline-small sy-accent">+${w.points(b.points)}</p><p>${w.rule(b)}</p>${award.day === null ? '' : quiet(t('story_when', w.date(award.day)))}`;
}
const seals = {
  view(ui, entry) {
    const { t, w, story: s } = ui;
    const at = entry.ui;
    at.start ??= s.level.points;
    at.ids ??= s.sealed.map((a) => a.id); // only the seals that waited when the page was opened
    const waiting = s.sealed.filter((a) => at.ids.includes(a.id));
    const opened = at.ids.map((id) => s.awards.get(id)).filter((a) => a?.claimed);
    const current = waiting.find((a) => a.id === (at.selected ?? entry.id)) ?? waiting[0];
    const just = opened.find((a) => a.id === at.revealed);
    const later = textButton('story-back', t('start_later'));
    if (current && just) return { title: t('story_seals'), body: scroll(`${discovery(ui, just)}${main('story-next-seal', t('story_next_seal'))}${later}`, 'is-mid') };
    if (current) {
      const more = waiting.length > 1;
      const number = (a) => at.ids.indexOf(a.id) + 1;
      return {
        title: t('story_seals'),
        body: scroll(`<div class="sy-wax">${seal()}</div>
${more ? `<p class="ap-t-title-large">${t('story_choose')}</p><div class="sy-strip" data-strip role="radiogroup" aria-label="${t('story_choose')}">${waiting.map((a) => `<button type="button" class="ap-btn sy-choose" role="radio" aria-checked="${a === current}" data-act="story-choose-seal" data-id="${a.id}" aria-label="${t('story_numbered_seal', number(a))}">${seal(48)}<span>${number(a)}</span></button>`).join('')}</div>` : ''}
${quiet(t('story_reward_note'))}
${s.level.points + waiting.reduce((sum, a) => sum + a.points, 0) >= s.level.next ? `<p class="sy-accent">${t('story_ahead')}</p>` : ''}
${main('story-open-seal', t('story_open'), { data: ` data-id="${current.id}"` })}${more ? textButton('story-open-all', t('story_open_all')) : ''}${later}`, 'is-mid'),
      };
    }
    const first = just ?? [...opened].sort((a, b) => b.points - a.points)[0];
    const before = levelAt(at.start);
    const { level } = s;
    const volumes = Array.from({ length: level.volume - before.volume }, (_, i) => before.volume + i).filter((n) => !s.bindings[n]);
    const up = level.start > before.start ? `${eyebrow(t(level.rank > before.rank ? 'story_new_rank' : level.legend ? 'story_stars' : 'story_progression'))}
<p class="ap-t-headline-medium">${t('story_level_up', level.level)}</p>${level.volume > before.volume ? `<p class="sy-accent">${w.rank(level.rank)}</p>` : ''}
${volumes.map((n) => card(link('story-bind', `${t('story_bind')} · ${w.volume(n)}`, { detail: t('story_ready_cta'), art: volumePicture(n, 0, 56, 72), data: ` data-volume="${n}"` }))).join('')}` : '';
    return {
      title: t('story_summary'),
      body: scroll(`${first ? discovery(ui, first) : ''}${opened.filter((a) => a !== first).map((a) => link('story-found', w.name(badgeOf.get(a.id)), { detail: `+${w.points(a.points)}`, art: medallion(a.id, { size: 64 }), data: ` data-id="${a.id}"` })).join('')}
${opened.length > 1 ? fact(t('story_bonus'), `+${w.points(opened.reduce((sum, a) => sum + a.points, 0))}`) : ''}${up}${main('story-done', t('story_done'))}`, 'is-mid'),
    };
  },
  acts: {
    'story-open-seal': (ui, { ui: at }, b) => {
      const id = Number(b.dataset.id);
      at.revealed = id;
      openSeals(ui.phone, [id]);
      announce({ text: ui.phone.t(isSecret(id) ? 'story_secret_award' : 'story_new_badge'), lang: ui.phone.lang }, ', ', { text: ui.phone.t(`story_badge_names:${id - 1}`), lang: ui.phone.lang });
    },
    'story-open-all': (ui, { ui: at }) => { at.revealed = null; openSeals(ui.phone, at.ids); },
    'story-next-seal': (ui, { ui: at }) => { at.revealed = null; ui.draw(); },
    'story-choose-seal': (ui, { ui: at }, b) => { at.selected = Number(b.dataset.id); ui.draw(); },
    'story-found': (ui, _, b) => ui.go('badge', { id: b.dataset.id }),
    'story-bind': (ui, _, b) => ui.go('bind', { volume: b.dataset.volume }),
    'story-done': (ui) => ui.back(),
  },
};

/* ---------- new badges ---------- */

const fresh = {
  view(ui, { ids }) {
    const { t, w, story: s } = ui;
    const left = ids.filter((id) => s.awards.get(id)?.seen === false).length;
    return {
      title: left ? t('story_new_badge_count', String(left)) : t('story_new_badges'),
      body: scroll(ids.map((id) => s.awards.get(id)).filter(Boolean).map((a) => card(link('story-new', a.claimed ? w.name(badgeOf.get(a.id)) : t('story_seal'), {
        detail: t(!a.claimed ? 'story_break_info' : a.seen ? 'award_seen' : 'story_new_badge'), art: face(badgeOf.get(a.id), s, ui.stats, { size: 64 }), data: ` data-id="${a.id}"`,
      }))).join('')),
    };
  },
  acts: { 'story-new': (ui, _, b) => ui.go('badge', { id: b.dataset.id }) },
};

/* ---------- the introduction ---------- */

const intro = {
  view(ui, entry) {
    const { t, w, story: s } = ui;
    const scene = (entry.ui.scene ??= 0);
    const award = s.awards.get(entry.id);
    const b = badgeOf.get(entry.id);
    const { level } = s;
    const scenes = [
      () => [t('story_first_badge'), face(b, s, ui.stats, { large: true, lazy: false, alt: award.claimed ? w.picture(b) : t('story_seal') }), award.claimed
        ? `<p class="ap-t-headline-large">${w.name(b)}</p><p class="ap-t-headline-small sy-accent">+${w.points(b.points)}</p><p>${w.rule(b)}</p>${quiet(t('story_first_badge_info'))}`
        : `<p class="ap-t-headline-large">${t('story_seal')}</p>${quiet(t('story_reward_note'))}${main('story-intro-seal', t('award_visit_seal'))}`],
      () => [t('story_books_authors'), rankArt(12), `<p class="ap-t-headline-large">${t('story_seal_title')}</p><p class="sy-accent">${t('story_special_badges')}</p>${quiet(t('story_special_info'))}`],
      () => [t('story_level', level.level), rankArt(level.rank, 0, level.step), `${eyebrow(t('story_your_rank'))}<p class="ap-t-headline-large">${w.rank(level.rank)}</p><p class="ap-t-headline-small sy-accent">${w.points(level.points)}</p>
<div class="sy-facts">${fact(t('story_listening'), w.points(s.points.listening))}${fact(t('story_from_badges'), w.points(s.points.badges))}</div>${goals(w, level)}${quiet(t('story_rank_location'))}`],
    ];
    const [heading, art, text] = scenes[scene]();
    const end = ui.previous ? 'award_back_list' : ['player', 'book'].includes(ui.from) ? 'story_back_to_book' : 'story_back_to_stats';
    return {
      title: t('story_badge_guide'), bare: true,
      body: `<div class="sy-intro" data-key="scene${scene}"><div class="sy-steps">${[0, 1, 2].map((n) => `<i${n <= scene ? ' data-done' : ''}></i>`).join('')}${scene < 2 ? textButton('story-intro-skip', t('ux_skip')) : ''}</div>
<div class="sy-scene is-${scene}" data-scroll><div>${eyebrow(heading)}<div class="sy-turn">${art}</div>${text}</div></div>
${scene ? textButton('story-back', t('onboarding_back')) : ''}${main('story-intro-next', t(scene < 2 ? 'start_next' : end))}</div>`,
    };
  },
  back(ui, { ui: at }) { if (at.scene > 0) { at.scene--; ui.draw(); } else ui.back(); },
  after(ui, { id }) { queueMicrotask(() => markSeen(ui.phone, id)); },
  acts: {
    'story-intro-skip': (ui) => ui.back(),
    'story-intro-next': (ui, { ui: at }) => { if (at.scene < 2) { at.scene++; ui.draw(); } else ui.back(); },
    'story-intro-seal': (ui, { id }) => ui.go('seals', { id }),
  },
};

/* ---------- sharing ---------- */

const share = {
  view(ui, { id, ui: at }) {
    const { t, w } = ui;
    const name = w.name(badgeOf.get(id));
    const tall = Boolean(at.tall);
    return {
      title: t('story_share'),
      body: scroll(`<div class="sy-chips">${chip('share-post', t('story_post'), !tall)}${chip('share-story', t('story_story'), tall)}</div>${quiet(t('award_share_preview'))}
<canvas class="sy-print" width="1080" height="${tall ? 1920 : 1350}" data-key="${tall}" data-keep="${id}${tall}" role="img" aria-label="${t('story_preview')}, ${name}"></canvas>
${at.failed ? `<p>${t('story_share_failed')}</p>` : ''}${main('share-send', t('story_share'))}${textButton('share-copy', t(at.copied ? 'story_copied' : 'story_copy'))}`, 'is-mid'),
    };
  },
  after(ui, { id, ui: at }, el) {
    const canvas = el.querySelector('canvas');
    if (canvas.dataset.drawn !== undefined) return;
    canvas.dataset.drawn = '';
    print(canvas, id, ui.phone.t(`story_badge_names:${id - 1}`)).catch(() => { at.failed = true; ui.draw(); });
  },
  acts: {
    'share-post': (ui, { ui: at }) => { at.tall = false; ui.draw(); },
    'share-story': (ui, { ui: at }) => { at.tall = true; ui.draw(); },
    'share-send': (ui) => ui.phone.handOver('share'),
    async 'share-copy'(ui, { ui: at }) {
      try { await navigator.clipboard.writeText(LINK); } catch { // refused: the old way
        const field = Object.assign(document.createElement('textarea'), { value: LINK });
        document.body.append(field);
        field.select();
        const done = document.execCommand('copy');
        field.remove();
        if (!done) return;
      }
      at.copied = true;
      ui.draw();
      setTimeout(() => { at.copied = false; ui.draw(); }, 2000);
    },
  },
};
/** renderBadgeCard: the picture that is shared. No name, book or number of the listener is on it. */
async function print(canvas, id, name) {
  const art = new Image();
  art.src = badgeUrl(id, 640);
  await Promise.all([art.decode(), document.fonts.load('900 84px Fraunces', name)]);
  const g = canvas.getContext('2d');
  const { width, height } = canvas;
  const tall = height > 1500;
  const middle = tall ? 805 : 516;
  const night = g.createRadialGradient(540, middle, 0, 540, middle, 980);
  night.addColorStop(0, '#24504D');
  night.addColorStop(1, '#0C1726');
  g.fillStyle = night;
  g.fillRect(0, 0, width, height);
  const gold = g.createLinearGradient(0, 0, width, height);
  ['#FFDE97', '#BD813F', '#FFD98A'].forEach((c, i) => gold.addColorStop(i / 2, c));
  g.strokeStyle = g.fillStyle = gold;
  for (const [inset, thick] of [[34, 3], [48, 1.5]]) {
    g.lineWidth = thick;
    g.beginPath();
    g.roundRect(inset, inset, width - 2 * inset, height - 2 * inset, 30);
    g.stroke();
  }
  for (const y of [48, height - 48]) {
    for (let step = -2; step <= 2; step++) {
      const r = step ? 6 : 12;
      g.save();
      g.translate(540 + step * 38, y);
      g.rotate(Math.PI / 4);
      g.fillRect(-r, -r, 2 * r, 2 * r);
      g.restore();
    }
  }
  const r = tall ? 470 : 427;
  g.drawImage(art, 540 - r, middle - r, 2 * r, 2 * r);
  g.fillStyle = '#FFE6B4';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  let size = 84;
  let rows;
  for (; ; size -= 2) {
    g.font = `900 ${size}px Fraunces, Georgia, serif`;
    rows = [''];
    for (const word of name.split(' ')) {
      const longer = `${rows.at(-1)} ${word}`.trim();
      if (g.measureText(longer).width <= 904 || !rows.at(-1)) rows[rows.length - 1] = longer; else rows.push(word);
    }
    if (rows.length * size * 1.24 <= 218 || size <= 24) break;
  }
  const centre = middle + r + (tall ? 164 : 125);
  rows.forEach((row, i) => g.fillText(row, 540, centre + (i - (rows.length - 1) / 2) * size * 1.24));
  const foot = tall ? 1630 : 1230;
  g.textAlign = 'left';
  g.textBaseline = 'alphabetic';
  g.font = '900 48px Fraunces, Georgia, serif';
  const start = (width - g.measureText('Arlen').width - 70) / 2;
  g.fillText('Arlen', start + 70, foot + 16);
  g.strokeStyle = '#E8734C';
  g.lineWidth = 9;
  g.lineCap = 'round';
  [11, 23, 11].forEach((h, i) => { g.beginPath(); g.moveTo(start + i * 17, foot - h); g.lineTo(start + i * 17, foot + h); g.stroke(); });
}

export const badgePages = { collection, badge, riddle, seals, new: fresh, intro, share };
