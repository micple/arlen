/** The full player: PlayerScreen.kt, PlayerHeader.kt, PlayerLayout.kt, PlayerTransport.kt. Rules and sizes: docs/spec2/2-player.md, 1.1. How to drive it: docs/spec2/api-player.md. */
import { registerScreen } from '../phone.js';
import { engine } from '../engine.js';
import { mayPlay, togglePlay } from '../play.js';
import { paintBackdrop, paintCover } from '../covers/paint.js';
import { createSlider } from '../slider.js';
import { icon } from '../icons.js';
import { clamp, heartIcons, markLang, onTap, render, seekGlyph, setAttr, setDisabled, setSeekSeconds, setText } from '../dom.js';
import { speedLabel, speedNumber, timeLabel } from '../format.js';
import { langTag } from '../i18n.js';
import { HOOKS } from '../registry-names.js';

const plain = (act, glyph, label, more = '') => `<button type="button" class="ap-btn ap-circle ap-plain" data-act="${act}" data-ref="${act}" aria-label="${label}" ${more}>${icon(glyph, 20)}</button>`;
const cell = (act, glyph, label) => `<button type="button" class="ap-btn" data-act="${act}" data-ref="${act}"><span class="ap-rail-top">${glyph}</span><span>${label}</span></button>`;

const markup = (t) => `
<div class="ap-player" data-ref="root">
  <header class="ap-player-head">
    <button type="button" class="ap-btn ap-library-btn" data-act="library" data-ref="library" aria-label="${t('tab_library')}">${icon('back', 18)}<span>${t('tab_library')}</span></button>
    <div class="ap-medal" data-ref="medal"></div>
    ${plain('car', 'car', t('profile_car_mode'))}
    <button type="button" class="ap-btn ap-circle ap-plain ap-heart" data-act="favorite" data-ref="favorite">${heartIcons(20)}</button>
    ${plain('more', 'more', t('player_more_actions'), 'aria-haspopup="menu" aria-expanded="false"')}
  </header>
  <div class="ap-scene" data-ref="scene"><div class="ap-cover" data-ref="cover" aria-hidden="true"></div></div>
  <div class="ap-slot">
    <p class="ap-message" data-ref="message"></p>
    <button type="button" class="ap-btn ap-text-btn" data-act="message-undo" data-ref="undo" hidden>${t('action_undo')}</button>
    <button type="button" class="ap-btn ap-text-btn" data-act="seek-return" data-ref="return" hidden></button>
    <div data-tip-place="player" data-ref="tip"></div>
  </div>
  <div class="ap-credits">
    <button type="button" class="ap-title-btn" data-act="title-details" data-ref="details"><span class="ap-serif" data-ref="title"></span></button>
    <p class="ap-byline" data-ref="byline"><span data-ref="author"></span><span data-ref="dot"></span><span data-ref="reader"></span></p>
    <div class="ap-ended" data-ref="ended" hidden>
      <p class="ap-ended-word">${t('ux_player_end')}</p>
      <button type="button" class="ap-btn ap-text-btn" data-act="play-again" data-ref="again">${t('listen_replay')}</button>
      <div class="ap-ended-next" data-ref="next"></div>
    </div>
  </div>
  <div class="ap-deck">
    <div class="ap-timeline">
      <div class="ap-chapter-row">
        <button type="button" class="ap-btn ap-chapter-open" data-act="all-chapters" data-ref="open"><span class="ap-chapter-words"><span class="ap-ellipsis" data-ref="chapter"></span><span class="ap-chapter-count" data-ref="count"></span></span>${icon('down', 17)}</button>
        <div class="ap-switcher" data-ref="scope" role="group" aria-label="${t('waveform_setting_title')}"><button type="button" data-act="scope-chapter" data-ref="byChapter">${t('player_chapter_short')}</button><button type="button" data-act="scope-book" data-ref="byBook">${t('player_book_short')}</button></div>
      </div>
      <div class="ap-wave" data-act="wave" data-ref="wave"><svg data-ref="waveSvg" aria-hidden="true"><path class="ap-wave-rest"/><path class="ap-wave-on"/><path class="ap-wave-dots"/></svg><span class="ap-thumb-rail"><i class="ap-thumb"></i></span></div>
      <div class="ap-chapter-times" data-ref="chapterTimes"><span class="ap-clocks"><span class="ap-clock-now" data-ref="elapsed"></span><span data-ref="length"></span></span><span class="ap-chapter-left" data-ref="left"></span></div>
      <div class="ap-book-times"><div><span data-ref="percent"></span><span class="ap-clocks"><b class="ap-clock-now" data-ref="position"></b><span data-ref="total"></span></span></div><p data-ref="remaining"></p></div>
    </div>
    <div class="ap-transport">
      ${plain('prev-chapter', 'previous-chapter', t('player_previous_chapter'))}
      <button type="button" class="ap-btn ap-skip" data-act="skip-back" data-ref="back">${seekGlyph(true, 36)}</button>
      <button type="button" class="ap-btn ap-play" data-act="play" data-ref="play">${icon('play', 32)}${icon('pause', 32)}</button>
      <button type="button" class="ap-btn ap-skip" data-act="skip-forward" data-ref="forward">${seekGlyph(false, 36)}</button>
      ${plain('next-chapter', 'next-chapter', t('player_next_chapter'))}
    </div>
    <div class="ap-rail">
      ${cell('speed', '', t('player_speed_short'))}
      ${cell('sleep', icon('sleep', 22), t('player_sleep_short'))}
      ${cell('bookmark', icon('add-bookmark', 22), t('root_mark'))}
      ${cell('chapters', icon('list', 22), t('detail_chapters'))}
    </div>
  </div>
  <p class="ap-sleep-note" data-ref="note"></p>
</div>`;

const waveSignal = (i) => 0.22 + 0.78 * Math.abs(Math.sin(i * 0.73) * 0.56 + Math.sin(i * 0.19) * 0.44);

/** The running timer in the app's words: "Sleep 29:58" or "End of chapter". */
export function sleepLabel(t, sleep) {
  return sleep.mode === 'chapter' ? t('root_end_chapter') : t('root_sleep_remaining', timeLabel(sleep.remaining));
}
/** What is left of the book, divided by the speed: "1:04:48 left at 1.25× speed", at 1× "… left in this book". */
export function bookLeftLabel(phone, seconds, speed) {
  const time = timeLabel(seconds / speed);
  return speed === 1 ? phone.t('waveform_left_in_book', time) : phone.t('player_remaining_at_speed', time, speedNumber(speed, langTag(phone.lang)));
}
/** The words of state.message on this phone; '' when there is none, or when it is meant for another phone. */
export function messageText(phone, { message }) {
  if (!message || (message.owner && message.owner !== phone)) return '';
  return phone.t(message.key, ...message.args.map((a) => (a?.time === undefined ? a : timeLabel(a.time))));
}
/** The button's name: a finished book starts again. */
export const playName = (s) => (s.playing ? 'action_pause' : s.completed ? 'listen_replay' : 'action_play');

/**
 * A slider along the book. While a finger is on it everything only shows where it would go; the book moves once, when the
 * finger lifts. A key moves at once.
 *   begin()            what the drag is about; it stays that until the end, also when the book plays on
 *   max(about), value(about), text(value, about), paint(0…1)
 *   go(value, about)   the one move          show()   draw again: `preview` has changed
 * Returns { update, preview }: preview is { value, about } while a finger is on it, else null.
 */
export function seekSlider(el, { begin, max, value, text, go, show, ...rest }) {
  let preview = null;
  const about = () => preview?.about ?? begin();
  const slider = createSlider(el, {
    ...rest,
    begin,
    max: () => max(about()),
    value: () => preview?.value ?? value(about()),
    text: (seconds) => text(seconds, about()),
    set(seconds, context) {
      if (!slider.dragging) { go(seconds, context); return; }
      preview = { value: seconds, about: context };
      show();
    },
  });
  const drop = (seek) => () => {
    if (!preview) return;
    const { value: seconds, about: context } = preview;
    preview = null;
    if (seek) go(seconds, context);
    show();
  };
  // After the slider's own listeners, which have by then taken the last place.
  el.addEventListener('pointerup', drop(true));
  el.addEventListener('pointercancel', drop(false));
  return { update: slider.update, get preview() { return preview; } };
}

const origins = new WeakMap(); // phone → the screen the player was opened from: Android's Back returns there

registerScreen('player', {
  mount(el, phone) {
    const { t } = phone;
    const tag = langTag(phone.lang);
    const ui = render(el, markup(t));
    const rail = ui.wave.querySelector('.ap-thumb-rail');
    const speedValue = ui.speed.firstElementChild;
    const [rest, on, dots] = ui.waveSvg.children;
    const wave = { width: 0, height: 0, bars: 0, pitch: 0 };
    let alive = true;
    let book = null;
    let dotted = null; // the chapters whose starts are drawn
    let pill = null;
    let upNext = null; // { lib, queue, ALL, off }, once a finished book has asked for it
    let asking = false;

    /* ---- what the buttons do ---- */

    const details = () => phone.navigate('book', { bookId: engine.state.bookId });
    onTap(ui.library, () => phone.navigate('library'));
    onTap(ui.car, () => phone.navigate('car'));
    onTap(ui.favorite, () => {
      const id = engine.state.bookId;
      if (phone.library) phone.library.toggleFavorite(id); else engine.toggleFavorite(id);
      engine.say(isFavorite(engine.state) ? 'message_added_favorites' : 'message_removed_favorites');
    });
    onTap(ui.more, () => {
      const { sleepPoint } = engine.state;
      phone.openMenu(ui.more, [
        { act: 'menu-bookmarks', label: t('detail_tab_bookmarks'), onSelect: () => phone.openSheet('bookmarks') },
        ...(sleepPoint ? [{
          act: 'menu-sleep-point', label: t('sleep_point'), detail: timeLabel(sleepPoint.position), onSelect: () => engine.gotoSleepPoint(),
          side: { act: 'sleep-point-remove', label: t('sleep_point_remove'), icon: 'delete', onSelect: () => engine.removeSleepPoint() },
        }] : []),
        { act: 'menu-details', label: t('root_book_details'), onSelect: details },
        { act: 'menu-share', label: t('stats_share'), onSelect: () => phone.handOver('share') },
      ]);
    });
    onTap(ui.details, details);
    onTap(ui.undo, () => engine.undo(Number(ui.undo.dataset.message)));
    onTap(ui.return, () => engine.returnFromSeek());
    onTap(ui.again, () => togglePlay(phone));
    onTap(ui.open, () => phone.openSheet('chapters'));
    onTap(ui.byChapter, () => engine.setProgressScope('chapter'));
    onTap(ui.byBook, () => engine.setProgressScope('book'));
    onTap(ui['prev-chapter'], () => engine.prevChapter());
    onTap(ui['next-chapter'], () => engine.nextChapter());
    onTap(ui.back, () => engine.skip(-engine.state.skipBack));
    onTap(ui.forward, () => engine.skip(engine.state.skipForward));
    onTap(ui.play, () => togglePlay(phone));
    onTap(ui.speed, () => phone.openSheet('speed'));
    onTap(ui.sleep, () => phone.openSheet('sleep'));
    onTap(ui.bookmark, () => { const mark = engine.addBookmark(); phone.library?.keepMark(mark); });
    onTap(ui.chapters, () => phone.openSheet('chapters'));

    const isFavorite = (s) => (phone.library?.bookOf(s.bookId) ?? s).favorite;

    /* ---- the wave: the chapter that plays, or the whole book ---- */

    const wholeBook = (s) => s.progressScope === 'book' || s.chapterCount < 2;
    const startOf = ({ chapter }) => (chapter === null ? 0 : engine.state.chapters[chapter]?.start ?? 0);
    const slider = seekSlider(ui.wave, {
      step: 5,
      page: 60,
      begin: () => ({ bookId: engine.state.bookId, chapter: wholeBook(engine.state) ? null : engine.state.chapterIndex }),
      max(about) {
        const s = engine.state;
        const chapter = about.chapter === null ? null : s.chapters[about.chapter];
        return chapter ? chapter.end - chapter.start : s.duration;
      },
      value: (about) => clamp(placeNow(engine.state) - startOf(about), 0, engine.state.duration),
      text: (seconds, about) => `${timeLabel(seconds)} / ${timeLabel(about.chapter === null ? engine.state.duration : engine.state.chapters[about.chapter].end - startOf(about))}`,
      go(seconds, about) {
        if (about.bookId !== engine.state.bookId) return;
        if (about.chapter === null) engine.seek(seconds); else engine.gotoChapter(about.chapter, seconds); // the very end is the next chapter's start
      },
      show: () => drawPlace(engine.state, true),
      paint(p) {
        rail.style.transform = `translateX(${(p * 100).toFixed(4)}%)`;
        paintBars(p);
      },
    });
    function paintBars(p) {
      if (!wave.bars) return;
      const lit = Math.floor(p * (wave.bars - 1) + 1e-9) + 1; // a bar is lit when i / (bars - 1) <= p
      on.style.clipPath = lit >= wave.bars ? 'none' : `inset(-2px ${(wave.width - lit * wave.pitch + 1).toFixed(2)}px -2px -2px)`;
    }
    function drawWave() {
      const { width, height } = wave;
      if (!width) return;
      wave.bars = clamp(Math.floor(width / 5), 2, 120);
      const thick = Math.max(1, (width - 2 * (wave.bars - 1)) / wave.bars);
      wave.pitch = thick + 2;
      let d = '';
      for (let i = 0; i < wave.bars; i++) {
        const h = height * waveSignal(i);
        d += `M${(i * wave.pitch + thick / 2).toFixed(2)} ${((height - h + thick) / 2).toFixed(2)}V${((height + h - thick) / 2).toFixed(2)}`;
      }
      setAttr(ui.waveSvg, 'viewBox', `0 0 ${width} ${height}`);
      for (const path of [rest, on]) { path.setAttribute('d', d); path.setAttribute('stroke-width', thick.toFixed(3)); }
      paintBars(ui.wave.apFraction ?? 0);
      dotted = null;
    }
    /** In Book mode a dot under the wave at every chapter's start. */
    function drawDots(s) {
      const chapters = wholeBook(s) && s.chapterCount > 1 ? s.chapters : [];
      if (dotted === chapters || (dotted && !dotted.length && !chapters.length) || !wave.width) return;
      dotted = chapters;
      let d = '';
      let last = 0;
      for (const { start } of chapters.slice(1)) {
        const x = (start / s.duration) * wave.width;
        if (x - last >= 5.2 && x <= wave.width - 5.2) { d += `M${x.toFixed(2)} ${(wave.height + 6.4).toFixed(1)}h.01`; last = x; }
      }
      dots.setAttribute('d', d);
    }
    const observer = new ResizeObserver(() => {
      const { clientWidth: w, clientHeight: h } = ui.waveSvg;
      if (!w || (w === wave.width && h === wave.height)) return;
      Object.assign(wave, { width: w, height: h });
      drawWave();
      drawDots(engine.state);
    });
    observer.observe(ui.waveSvg);

    /* ---- drawing ---- */

    const ended = (s) => s.completed && !s.playing && !s.waiting;
    /** A recording may stop a moment before the end: a finished book then still stands at its end. */
    const placeNow = (s) => (ended(s) && s.duration - s.position < 1 ? s.duration : s.position);
    /** A clock that keeps the width of the longest time it will show, so that nothing beside it moves. */
    function clock(now, all, seconds, total) {
      const whole = timeLabel(total);
      setText(now, timeLabel(seconds));
      setText(all, `/ ${whole}`);
      if (now.dataset.width !== String(whole.length)) { now.dataset.width = whole.length; now.style.minWidth = `${whole.length}ch`; }
    }
    /** Everything that says where the book is; with a finger on the wave, where it would be. */
    function drawPlace(s, quiet) {
      const { preview } = slider;
      const at = preview ? startOf(preview.about) + preview.value : placeNow(s);
      let index = preview?.about.chapter ?? s.chapterIndex;
      if (preview && preview.about.chapter === null) index = Math.max(0, s.chapters.findLastIndex((c) => c.start <= at));
      const chapter = s.chapters[index] ?? s.chapter;
      const length = Math.max(0, chapter.end - chapter.start);
      const heard = clamp(at - chapter.start, 0, length);
      setText(ui.chapter, chapter.title || t('player_chapter_unavailable'));
      setAttr(ui.chapter, 'title', chapter.title);
      setText(ui.count, t('player_chapter_of', index + 1, s.chapterCount));
      clock(ui.elapsed, ui.length, heard, length);
      setText(ui.left, t('player_left_in_chapter', timeLabel(length - heard)));
      const percent = !preview ? s.percent : at <= 0 ? 0 : at >= s.duration ? 100 : clamp(Math.round((at * 100) / s.duration), 1, 99);
      setText(ui.percent, t('player_book_percent', at >= s.duration ? 100 : percent));
      clock(ui.position, ui.total, at, s.duration);
      setText(ui.remaining, bookLeftLabel(phone, Math.max(0, s.duration - at), s.speed));
      slider.update({ quiet });
    }

    /** Between the cover and the title: a message, or under the title the way back after a long jump. */
    function drawSlot(s) {
      const text = phone.sheet === 'bookmarks' ? '' : messageText(phone, s); // that sheet shows it itself
      setText(ui.message, text);
      setAttr(ui.message, 'data-error', Boolean(text && s.message.error));
      ui.undo.hidden = !(text && s.message.undo);
      if (text) setAttr(ui.undo, 'data-message', s.message.id);
      const back = !text && s.seekReturn && phone.sheet !== 'chapters'; // so does that one
      ui.return.hidden = !back;
      ui.tip.hidden = Boolean(text || s.seekReturn); // one thing at a time; the first-use tips (js/app/guide.js) fill it
      if (back) setText(ui.return, t('seek_return_to', timeLabel(s.seekReturn.position)));
      setAttr(ui.root, 'data-return', Boolean(!text && s.seekReturn));
    }

    /** What comes after a finished book: the next one of the queue, or the library. The queue is loaded only now. */
    function drawNext(s) {
      if (!ended(s)) return;
      if (!upNext) {
        if (asking) return;
        asking = true;
        Promise.all([import('./whatnext/queue.js'), import('../library/store.js')]).then(([{ queueFor }, { ALL, libraryFor }]) => {
          if (!alive) return;
          const lib = libraryFor(phone);
          const queue = queueFor(lib);
          upNext = { lib, queue, ALL, off: queue.subscribe(() => drawNext(engine.state)) };
          drawNext(engine.state);
        }, () => { asking = false; });
        return;
      }
      const { lib, queue, ALL } = upNext;
      const next = queue.view().entries.find((e) => e.id !== s.bookId && !lib.isLeaving(e.id)) ?? null;
      const key = next ? `${next.id} ${next.book.title}` : 'none';
      if (ui.next.dataset.shown === key) return;
      ui.next.dataset.shown = key;
      if (!next) {
        const r = render(ui.next, `<button type="button" class="ap-btn ap-outlined" data-act="choose-next" data-ref="choose">${t('ux_player_choose')}</button>`);
        onTap(r.choose, () => { lib.selectShelf(ALL); lib.clearFilters(); phone.navigate('library'); });
        return;
      }
      const r = render(ui.next, `<p>${t('ux_player_next')}</p><button type="button" class="ap-btn ap-filled ap-with-icon" data-act="play-next" data-ref="play">${icon('play', 18)}<span class="ap-clamp-2" data-ref="title"></span></button>`);
      setText(r.title, next.book.title);
      markLang(r.title, next.book);
      setAttr(r.play, 'aria-label', `${t('ux_player_next')}, ${next.book.title}`);
      onTap(r.play, () => { if (mayPlay(phone, next.id)) queue.play(next.id); });
    }

    function draw(s, prev) {
      if (s.book !== book) {
        book = s.book;
        const reader = book.narrator ?? book.recording?.reader ?? null;
        setText(ui.title, s.title || t('car_no_book'));
        setAttr(ui.details, 'title', s.title);
        setAttr(ui.details, 'aria-description', t('root_book_details'));
        setText(ui.author, s.author ?? '');
        setText(ui.dot, s.author && reader ? ' · ' : '');
        setText(ui.reader, reader ? t('book_read_by', reader) : '');
        ui.byline.hidden = !s.author && !reader;
        for (const node of [ui.title, ui.chapter]) markLang(node, book);
        markLang(ui.author, s.author ? book : null);
        paintCover(ui.cover, book);
        paintBackdrop(ui.scene, book, { place: 'player' });
      }
      const favorite = isFavorite(s);
      setAttr(ui.favorite, 'aria-pressed', String(Boolean(favorite)));
      setAttr(ui.favorite, 'aria-label', t(favorite ? 'detail_favorited' : 'detail_favorite'));

      const several = s.chapterCount > 1;
      const whole = wholeBook(s);
      ui.scope.hidden = !several;
      ui.chapterTimes.hidden = !several;
      setAttr(ui.byChapter, 'aria-pressed', String(!whole));
      setAttr(ui.byBook, 'aria-pressed', String(whole));
      setAttr(ui.wave, 'aria-label', t(whole ? 'waveform_scope_book' : 'waveform_scope_chapter'));
      drawDots(s);
      // A plain tick of the clock is not worth announcing; anything the visitor did is.
      drawPlace(s, Boolean(prev && prev.playing && s.playing && prev.chapterIndex === s.chapterIndex && prev.book === s.book));

      setDisabled(ui['prev-chapter'], s.chapterIndex <= 0);
      setDisabled(ui['next-chapter'], s.chapterIndex >= s.chapterCount - 1);
      setAttr(ui.play, 'data-playing', s.playing);
      setAttr(ui.play, 'aria-label', t(playName(s)));
      setSeekSeconds(ui.back, s.skipBack, t('player_back_seconds', s.skipBack));
      setSeekSeconds(ui.forward, s.skipForward, t('player_forward_seconds', s.skipForward));
      setText(speedValue, speedLabel(s.speed, tag));
      ui.sleep.classList.toggle('is-accent', s.sleep.active);
      setText(ui.note, s.sleep.active ? sleepLabel(t, s.sleep) : '');
      ui.ended.hidden = !ended(s);
      drawNext(s);
      drawSlot(s);
    }

    const offs = [
      phone.on('screen', ({ name, from }) => { if (name === 'player') origins.set(phone, from); }),
      phone.on('sheet', () => drawSlot(engine.state)),
    ];
    // The pill with new badges (js/app/story/hooks.js). Listed in HOOKS once the file is there, so that nothing is asked for in vain.
    if (HOOKS.includes('story')) import('../story/hooks.js').then((story) => { if (alive) pill = story.medalPill?.(ui.medal, phone) ?? null; }).catch(() => {});

    return {
      update: draw,
      unmount() {
        alive = false;
        observer.disconnect();
        pill?.destroy?.();
        upNext?.off();
        for (const off of offs) off();
      },
      /** To the book's page or to search when the player was opened there, else to the library. */
      back() {
        const from = origins.get(phone);
        if (from === 'book') details(); else phone.navigate(from === 'search' ? 'search' : 'library');
        return true;
      },
    };
  },
});
