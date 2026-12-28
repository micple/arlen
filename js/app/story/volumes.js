/** "My story": the volumes, one of them, its binding, and the library of memories (Volumes.kt, Memories.kt). */
import { engine } from '../index.js';
import { awardButton } from './cards.js';
import { card, chip, esc, fact, jacket, key, line, link, main, paintSlots, quiet, section, textButton, volumePicture } from './parts.js';
import { bind, bookNow, NOTE_MAX, TITLE_MAX, volumeStats } from './record.js';

const scroll = (body, more = '') => `<div class="sy-scroll ${more}" data-scroll>${body}</div>`;
const design = (s, n) => s.bindings[n]?.design ?? (n - 1) % 3;
const nameOf = (book) => `<span class="ap-t-title-medium" lang="${book.lang}">${esc(book.title)}</span>`;
const author = (book) => (book.author ? `<span class="sy-quiet">${esc(book.author)}</span>` : '');
const booksIn = (s, n) => s.completions.filter((c) => c.volume === n);

const volumes = {
  view(ui) {
    const { t, w, story: s } = ui;
    const now = s.level.volume;
    return {
      title: t('story_volumes'),
      body: scroll(`${section(t('award_volumes'))}${now === 1 ? quiet(t('story_volume_intro')) : ''}
${Array.from({ length: now }, (_, i) => now - i).map((n) => card(link('story-volume', esc(s.bindings[n]?.title.trim() || '') || w.rank(n), {
    detail: `${w.volume(n)} · ${t(s.bindings[n] ? 'story_bound' : n === now ? 'story_current' : 'story_ready')}`, art: volumePicture(n, design(s, n), 80, 108), data: ` data-volume="${n}"`,
  }))).join('')}`),
    };
  },
  acts: { 'story-volume': (ui, _, b) => ui.go('volume', { volume: b.dataset.volume }) },
};

const volume = {
  view(ui, { volume: n }) {
    const { t, w, story: s, stats } = ui;
    const binding = s.bindings[n];
    const numbers = volumeStats(s, n, stats.total);
    const done = booksIn(s, n);
    const awards = s.claimed.filter((a) => a.volume === n);
    const own = binding?.title.trim();
    const favorite = done.some((c) => c.bookId === binding?.favorite) && bookNow(binding.favorite);
    const marks = (binding?.marks ?? []).filter((m) => done.some((c) => c.bookId === m.bookId));
    return {
      title: w.volume(n),
      body: scroll(`${volumePicture(n, design(s, n), 164, 220)}<p class="ap-t-headline-medium">${own ? esc(own) : w.rank(n)}</p>${own ? quiet(w.rank(n)) : ''}${binding?.note.trim() ? `<p class="sy-note">${esc(binding.note)}</p>` : ''}
${n < s.level.volume ? main('story-bind', t(binding ? 'story_edit_volume' : 'story_bind')) : ''}
${card(`${fact(t('story_wall'), w.duration(numbers.wall))}${fact(t('story_content'), w.duration(numbers.content))}${fact(t('story_finished'), done.length)}${fact(t('story_badge_count'), awards.length)}${fact(t('story_award_kind'), awards.filter((a) => a.secret).length)}${fact(t('story_best'), numbers.best)}${numbers.genre ? fact(t('story_main_genre'), numbers.genre) : ''}`)}
${favorite ? card(`${section(t('story_favorite'))}<div class="sy-book">${jacket(favorite.id, 68, 96)}<span><span class="ap-t-title-large" lang="${favorite.lang}">${esc(favorite.title)}</span>${author(favorite)}</span></div>`) : ''}
${awards.length ? `${section(t('story_badge_count'), 'is-apart')}<div class="sy-strip" data-strip>${awards.map((a) => awardButton(w, a.id, 84)).join('')}</div>` : ''}
${done.length ? card(`${section(t('story_finished'))}${[...done].reverse().map((c) => { const book = bookNow(c.bookId); return `<div class="sy-book">${jacket(c.bookId, 52, 72)}<span>${nameOf(book)}${author(book)}<span class="sy-accent">${w.date(c.day)}</span></span></div>`; }).join('')}`) : quiet(t('story_empty_volume'))}
${marks.length ? card(`${section(t('story_highlights'))}${marks.map((m) => `<div class="sy-marked"><p class="ap-t-title-medium">${w.mark(m)}</p>${quiet(`${esc(bookNow(m.bookId).title)} · ${w.duration(m.position)}`)}</div>`).join(line)}`) : ''}`, 'is-mid'),
    };
  },
  acts: {
    'story-bind': (ui, { volume: n }) => ui.go('bind', { volume: n }),
    'story-award': (ui, _, b) => ui.go('badge', { id: b.dataset.id }),
  },
};

const editor = {
  view(ui, entry) {
    const { t, w, story: s } = ui;
    const { volume: n } = entry;
    const old = s.bindings[n];
    const at = entry.ui;
    at.draft ??= old ? { ...old } : { design: design(s, n), title: '', note: '', favorite: null, marks: [] };
    const { draft } = at;
    const books = [...new Set(booksIn(s, n).map((c) => c.bookId))];
    // Chosen passages are copies: they stay when the bookmark is gone.
    at.offered = [...draft.marks, ...engine.state.allBookmarks.filter((m) => books.includes(m.bookId) && !draft.marks.some((x) => x.id === m.id)).map(({ id, bookId, label, position }) => ({ id, bookId, label, position }))]
      .sort((a, b) => books.indexOf(a.bookId) - books.indexOf(b.bookId) || a.position - b.position);
    const save = t('profile_save');
    return {
      title: t(old ? 'story_edit_volume' : 'story_bind'), side: textButton('story-save-volume', save),
      body: scroll(`<div class="sy-status">${volumePicture(n, draft.design, 136, 184)}<p class="ap-t-title-large">${w.volume(n)} · ${w.rank(n)}</p><div class="sy-chips">${['story_forest', 'story_wine', 'story_midnight'].map((k, i) => chip(`story-binding-${i}`, t(k), draft.design === i)).join('')}</div></div>
<div class="ap-field" data-keep="title"><input id="sy-title-${n}" type="text" maxlength="${TITLE_MAX}" autocomplete="off" enterkeyhint="done" placeholder="${w.rank(n)}" value="${esc(draft.title)}" data-act="story-title"><label for="sy-title-${n}">${t('story_title')}</label></div>
<div class="ap-field" data-keep="note"><textarea id="sy-note-${n}" rows="3" maxlength="${NOTE_MAX}" data-act="story-note">${esc(draft.note)}</textarea><label for="sy-note-${n}">${t('story_note')}</label></div>
${books.length ? `${section(t('story_favorite'))}<div class="sy-picks" role="radiogroup" aria-label="${t('story_favorite')}">${books.map((id) => { const book = bookNow(id); return `<button type="button" class="ap-pick" role="radio" aria-checked="${draft.favorite === id}" data-act="story-favorite" data-id="${id}"><i class="ap-ring"></i><span>${[book.title, book.author].filter(Boolean).map(esc).join(' · ')}</span></button>`; }).join('')}</div>
${section(t('story_highlights'))}${at.offered.length ? at.offered.map((m) => `<button type="button" class="ap-pick" role="checkbox" aria-checked="${draft.marks.some((x) => x.id === m.id)}" data-act="story-mark" data-id="${esc(m.id)}"><i class="ap-box"></i><span>${w.mark(m)}<span class="sy-quiet">${esc(bookNow(m.bookId).title)} · ${w.duration(m.position)}</span></span></button>`).join('') : quiet(t('story_no_bookmarks'))}` : ''}`),
    };
  },
  typed(ui, { ui: at }, field) {
    if (field.dataset.act === 'story-title') at.draft.title = field.value;
    if (field.dataset.act === 'story-note') at.draft.note = field.value;
  },
  acts: {
    ...Object.fromEntries([0, 1, 2].map((i) => [`story-binding-${i}`, (ui, { ui: at }) => { at.draft.design = i; ui.draw(); }])),
    'story-favorite': (ui, { ui: at }, b) => { at.draft.favorite = at.draft.favorite === b.dataset.id ? null : b.dataset.id; ui.draw(); },
    'story-mark': (ui, { ui: at }, b) => {
      const { marks } = at.draft;
      const { id } = b.dataset;
      at.draft.marks = marks.some((m) => m.id === id) ? marks.filter((m) => m.id !== id) : [...marks, at.offered.find((m) => m.id === id)];
      ui.draw();
    },
    'story-save-volume': (ui, { volume: n, ui: at }) => { const { draft } = at; bind(ui.phone, n, { ...draft, title: draft.title.trim(), note: draft.note.trim() }); ui.back(); },
  },
};

/* ---------- memories ---------- */

/** One entry for a title: { bookId, days }, the latest first. */
function archive(completions) {
  const all = new Map();
  for (const { bookId, day } of completions) all.set(bookId, [...(all.get(bookId) ?? []), day].sort((a, b) => b - a));
  return [...all].map(([bookId, days]) => ({ bookId, days, book: bookNow(bookId) })).filter((m) => m.book).sort((a, b) => b.days[0] - a.days[0]);
}
const yearOf = (day) => new Date(day * 86_400_000).getUTCFullYear();

const memories = {
  view(ui, { ui: at }) {
    const { t, story: s } = ui;
    const years = [...new Set(s.completions.map((c) => yearOf(c.day)))].sort((a, b) => b - a);
    const year = years.includes(at.year) ? at.year : null;
    const all = archive(s.completions.filter((c) => !year || yearOf(c.day) === year));
    const finishes = all.reduce((sum, m) => sum + m.days.length, 0);
    const wanted = key(at.query);
    const found = all.filter((m) => key(m.book.title).includes(wanted) || key(m.book.author).includes(wanted));
    const by = (field) => (a, b) => (key(a.book[field]) < key(b.book[field]) ? -1 : 1);
    if (at.order === 1) found.sort(by('title'));
    if (at.order === 2) found.sort(by('author'));
    const facts = card(`${fact(t('story_titles'), all.length)}${fact(t('story_finished'), finishes)}${fact(t('story_returns'), finishes - all.length)}`);
    const rest = `<div>${quiet(t('story_archive_info'))}<div class="ap-field" data-keep="search"><input id="sy-search" type="text" autocomplete="off" enterkeyhint="search" value="${esc(at.query ?? '')}" data-act="memories-search"><label for="sy-search">${t('story_search')}</label></div>
<div class="sy-strip" data-strip>${chip('memories-all', t('story_all_years'), !year)}${years.map((y) => chip('memories-year', y, year === y, ` data-id="${y}"`)).join('')}</div>
<div class="sy-strip" data-strip>${chip('memories-title', t('sort_title'), at.order === 1)}${chip('memories-author', t('sort_author'), at.order === 2)}</div></div>
<div class="sy-shelf">${found.map((m) => `<button type="button" class="ap-btn sy-memory" data-act="memory" data-id="${m.bookId}">${jacket(m.bookId)}${m.days.length > 1 ? `<b class="ap-t-label-large">×${m.days.length}</b>` : ''}${nameOf(m.book)}${author(m.book)}</button>`).join('')}</div>`;
    return { title: t('story_memories'), body: scroll(`${section(t('stats_books_finished'))}${facts}${years.length ? rest : quiet(t('story_empty_memories'))}`, 'is-airy') };
  },
  typed(ui, { ui: at }, field) { if (field.dataset.act === 'memories-search') { at.query = field.value; ui.draw(); } },
  acts: {
    'memories-all': (ui, { ui: at }) => { at.year = null; ui.draw(); },
    'memories-year': (ui, { ui: at }, b) => { at.year = Number(b.dataset.id); ui.draw(); },
    'memories-title': (ui, { ui: at }) => { at.order = at.order === 1 ? 0 : 1; ui.draw(); },
    'memories-author': (ui, { ui: at }) => { at.order = at.order === 2 ? 0 : 2; ui.draw(); },
    memory(ui, _, b) {
      const { phone, t, w, story: s } = ui;
      const m = archive(s.completions).find((x) => x.bookId === b.dataset.id);
      if (!m) return;
      phone.dialog({
        label: m.book.title, className: 'sy-dialog',
        build(box, close) {
          box.innerHTML = `<div class="sy-status">${jacket(m.bookId, 124, 172)}<p class="ap-t-headline-small" lang="${m.book.lang}">${esc(m.book.title)}</p>${author(m.book)}${section(t('story_dates'), 'is-apart')}${m.days.map((d) => `<p>${w.date(d)}</p>`).join('')}</div><div class="ap-dialog-actions">${textButton('dialog-cancel', t('action_close'))}</div>`;
          paintSlots(box);
          box.querySelector('button').addEventListener('click', () => close());
        },
      });
    },
  },
};

export const volumePages = { volumes, volume, bind: editor, memories };
