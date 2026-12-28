/** Chapter list: ChaptersOverlay.kt, docs/spec2/2-player.md 1.2. Not draggable in the app: the handle is a drawing. */
import { registerSheet } from '../phone.js';
import { engine } from '../engine.js';
import { togglePlay } from '../play.js';
import { icon } from '../icons.js';
import { TRACK, trackPainter } from '../slider.js';
import { clamp, markLang, onTap, reducedMotion, render, seekGlyph, setAttr, setSeekSeconds, setText } from '../dom.js';
import { timeLabel } from '../format.js';
import { isRestoring } from '../rehearsal.js';
import { playName, seekSlider } from '../screens/player.js';

registerSheet('chapters', {
  className: 'ap-chapters',
  label: (phone) => phone.t('detail_chapters'),
  mount(el, phone) {
    const { t } = phone;
    const ui = render(el, `
<span class="ap-handle"></span>
<div class="ap-ch-head"><p class="ap-eyebrow" data-ref="count"></p><button type="button" class="ap-btn ap-text-btn" data-act="seek-return" data-ref="return" hidden></button><button type="button" class="ap-btn ap-text-btn ap-mono" data-act="done" data-ref="done">${t('player_done')}</button></div>
<div class="ap-ch-body"><div class="ap-ch-list" data-ref="list" data-scroll role="list"></div><p class="ap-empty" data-ref="empty" hidden>${t('player_no_chapters')}</p><span class="ap-ch-bar" data-ref="bar" aria-hidden="true"><i></i></span></div>
<div class="ap-ch-foot">
  <div><p class="ap-serif ap-ellipsis" data-ref="title"></p><p class="ap-ch-status" data-ref="status"></p></div>
  <button type="button" class="ap-btn ap-glyph-btn" data-act="skip-back" data-ref="back">${seekGlyph(true, 31)}</button>
  <button type="button" class="ap-btn ap-play ap-play-48" data-act="play" data-ref="play">${icon('play', 20)}${icon('pause', 20)}</button>
  <button type="button" class="ap-btn ap-glyph-btn" data-act="skip-forward" data-ref="forward">${seekGlyph(false, 31)}</button>
</div>`);
    onTap(ui.done, () => phone.closeSheet('chapters'));
    onTap(ui.return, () => engine.returnFromSeek());
    onTap(ui.back, () => engine.skip(-engine.state.skipBack));
    onTap(ui.forward, () => engine.skip(engine.state.skipForward));
    onTap(ui.play, () => togglePlay(phone));

    let rows = [];
    let shown = null; // chapters drawn
    let active = -1;
    let slider = null;

    function build(chapters, book) {
      shown = chapters;
      markLang(ui.title, book);
      active = -1;
      slider = null;
      rows = chapters.map((chapter, i) => {
        const row = document.createElement('div');
        row.className = 'ap-ch-row';
        row.setAttribute('role', 'listitem');
        row.innerHTML = `<button type="button" class="ap-ch-btn" data-act="chapter" data-chapter="${i + 1}"><span class="ap-ch-num">${String(i + 1).padStart(2, '0')}</span><span class="ap-serif ap-ellipsis"></span><span class="ap-ch-time"></span></button>`;
        const button = row.firstElementChild;
        button.children[1].textContent = chapter.title;
        markLang(button.children[1], book);
        button.children[2].textContent = timeLabel(chapter.end - chapter.start);
        onTap(button, () => engine.gotoChapter(i));
        return row;
      });
      ui.list.replaceChildren(...rows);
      ui.empty.hidden = rows.length > 0;
    }

    function activate(index, first) {
      const old = rows[active];
      if (old) {
        old.classList.remove('is-active');
        old.querySelector('.ap-ch-slider')?.remove();
        const button = old.firstElementChild;
        setAttr(button, 'aria-current', null);
        button.firstElementChild.textContent = String(active + 1).padStart(2, '0');
        button.children[2].textContent = timeLabel(shown[active].end - shown[active].start);
      }
      active = index;
      const row = rows[index];
      if (!row) return;
      row.classList.add('is-active');
      const button = row.firstElementChild;
      setAttr(button, 'aria-current', 'true');
      button.firstElementChild.innerHTML = icon('play', 9);
      const track = document.createElement('div');
      track.className = 'ap-ch-slider ap-m3';
      track.dataset.act = 'chapter-progress';
      track.innerHTML = TRACK;
      setAttr(track, 'aria-label', shown[index].title);
      markLang(track, engine.state.book);
      row.append(track);
      const length = shown[index].end - shown[index].start;
      const { bookId } = engine.state;
      slider = seekSlider(track, {
        step: 5,
        page: 60,
        begin: () => index,
        max: () => length,
        value: () => clamp(engine.state.position - shown[index].start, 0, length),
        go: (seconds) => { if (engine.state.bookId === bookId) engine.gotoChapter(index, seconds); },
        show: () => slider.update({ quiet: true }), // only the thumb moves, as in the app
        text: (seconds) => `${timeLabel(seconds)} / ${timeLabel(length)}`,
        paint: trackPainter(track),
      });
      // Two rows of context stay above the chapter that is playing.
      const top = rows[Math.max(0, index - 2)].offsetTop;
      ui.list.scrollTo({ top, behavior: first || reducedMotion() || isRestoring() ? 'instant' : 'smooth' });
    }

    function paintBar() {
      const { scrollHeight, clientHeight, scrollTop } = ui.list;
      const all = scrollHeight - clientHeight;
      ui.bar.hidden = all <= 1;
      if (all <= 1) return;
      const track = ui.bar.clientHeight;
      const thumb = Math.max(28, (track * clientHeight) / scrollHeight);
      const i = ui.bar.firstElementChild;
      i.style.height = `${thumb.toFixed(1)}px`;
      i.style.transform = `translateY(${((track - thumb) * clamp(scrollTop / all, 0, 1)).toFixed(1)}px)`;
    }
    ui.list.addEventListener('scroll', paintBar, { passive: true });
    const observer = new ResizeObserver(paintBar);
    observer.observe(ui.list);

    return {
      update(s, prev) {
        const first = shown !== s.chapters;
        if (first) { build(s.chapters, s.book); setText(ui.count, t('player_chapters_count', s.chapterCount)); }
        if (first || active !== s.chapterIndex) { activate(s.chapterIndex, first); paintBar(); }
        const row = rows[active];
        if (row) setText(row.firstElementChild.children[2], `${timeLabel(s.chapterPosition)} / ${timeLabel(s.chapterDuration)}`);
        slider?.update({ quiet: Boolean(prev?.playing && s.playing) });
        ui.count.hidden = Boolean(s.seekReturn); // the way back after a long jump stands in its place
        ui.return.hidden = !s.seekReturn;
        if (s.seekReturn) setText(ui.return, t('seek_return_to', timeLabel(s.seekReturn.position)));
        setText(ui.title, s.title);
        setText(ui.status, t(s.playing ? 'player_playing' : 'player_paused'));
        setAttr(ui.play, 'data-playing', s.playing);
        setAttr(ui.play, 'aria-label', t(playName(s)));
        setSeekSeconds(ui.back, s.skipBack, t('player_back_seconds', s.skipBack));
        setSeekSeconds(ui.forward, s.skipForward, t('player_forward_seconds', s.skipForward));
      },
      unmount() { observer.disconnect(); },
    };
  },
});
