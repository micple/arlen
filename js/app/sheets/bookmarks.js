/** Bookmarks: BookmarksSheet.kt, docs/spec2/2-player.md 1.6. A fixed form: no handle, no drag. */
import { registerSheet } from '../phone.js';
import { BOOKMARK_NAME_MAX, engine } from '../engine.js';
import { mayPlay } from '../play.js';
import { icon } from '../icons.js';
import { messageLine, onTap, render, setAttr, setDisabled, setText } from '../dom.js';
import { timeLabel } from '../format.js';
import { messageText } from '../screens/player.js';

let fieldId = 0;

/** A bookmark's name, or the app's default one in the given language. */
export const bookmarkName = (phone, mark) => mark.label ?? phone.t('bookmark_default_label', timeLabel(mark.position));

registerSheet('bookmarks', {
  className: 'ap-bm ap-fixed',
  label: (phone) => phone.t('detail_tab_bookmarks'),
  /** opts.bookId: whose bookmarks to show. Default: the book in the player. */
  mount(el, phone, { bookId } = {}) {
    const { t } = phone;
    const ui = render(el, `
<div class="ap-bm-head" data-ref="head"><p class="ap-t-title-medium" data-ref="count"></p><button type="button" class="ap-btn ap-circle ap-plain" data-act="close" data-ref="close" aria-label="${t('action_close')}">${icon('close', 20)}</button></div>
<div class="ap-bm-list" data-ref="list" data-scroll role="list"></div>
<p class="ap-empty-left" data-ref="empty">${t('detail_bookmarks_empty')}</p>`);
    onTap(ui.close, () => phone.closeSheet('bookmarks'));
    const line = messageLine(phone); // "Bookmark deleted." with its Undo stands above the list
    line.el.removeAttribute('role'); // announce.js says it already
    ui.head.before(line.el);
    let said = null;
    const rows = new Map(); // id → { el, mark, name }
    let editing = null;

    /** As in the app: from the player it only moves; from a book's own screen it opens the player and plays. */
    function choose(mark) {
      if (!bookId || (bookId === engine.state.bookId && phone.screen === 'player')) { engine.gotoBookmark(mark.id); return; }
      if (!mayPlay(phone, mark.bookId)) return;
      engine.playFrom(mark.bookId, { position: mark.position });
      phone.library?.played(mark.bookId);
      phone.show('player');
    }

    let all = null;
    let of = null;
    let own = [];
    function marksOf(s) {
      const id = bookId ?? s.bookId;
      if (!phone.library && id === s.bookId) return s.bookmarks;
      const list = phone.library?.marksOf(s.allBookmarks) ?? s.allBookmarks; // a phone with a library of its own has only the ones made on it
      if (all !== list || of !== id) { all = list; of = id; own = all.filter((b) => b.bookId === id).sort((a, b) => a.position - b.position); }
      return own;
    }

    function showRow(row) {
      row.mode = 'read';
      const r = render(row.el, `
<button type="button" class="ap-bm-open" data-act="bookmark-open"><span class="ap-bm-name" data-ref="name"></span><span class="ap-bm-time" data-ref="time"></span></button>
<div class="ap-bm-actions"><button type="button" class="ap-btn ap-text-btn" data-act="bookmark-rename" data-ref="rename">${t('collections_rename')}</button>
<button type="button" class="ap-btn ap-text-btn is-danger" data-act="bookmark-delete" data-ref="remove">${t('profile_delete')}</button></div>`);
      const name = bookmarkName(phone, row.mark);
      setText(r.name, name);
      setText(r.time, timeLabel(row.mark.position));
      // The visible word stays first in the spoken name; the bookmark tells the rows apart.
      setAttr(r.rename, 'aria-label', `${t('collections_rename')}: ${name}`);
      setAttr(r.remove, 'aria-label', `${t('profile_delete')}: ${name}`);
      onTap(row.el.firstElementChild, () => { phone.closeSheet('bookmarks'); choose(row.mark); });
      onTap(r.rename, () => edit(row));
      onTap(r.remove, async () => {
        const next = row.el.nextElementSibling ?? row.el.previousElementSibling;
        const yes = await phone.confirm({
          title: t('confirm_delete_bookmark_title'), detail: t('confirm_delete_bookmark_detail'), confirmLabel: t('action_delete'),
        });
        if (!yes) return;
        engine.removeBookmark(row.mark.id);
        if (!phone.scripting) (next?.querySelector('[data-act="bookmark-delete"]') ?? next?.querySelector('button') ?? ui.close).focus({ preventScroll: true });
      });
    }

    function edit(row) {
      if (editing && editing !== row) showRow(editing);
      editing = row;
      row.mode = 'edit';
      const id = `ap-bm-${fieldId++}`;
      const r = render(row.el, `
<div class="ap-field"><input id="${id}" type="text" maxlength="${BOOKMARK_NAME_MAX}" autocomplete="off" enterkeyhint="done" data-act="bookmark-name" data-ref="input"><label for="${id}">${t('detail_bookmark_name')}</label></div>
<div class="ap-bm-actions"><button type="button" class="ap-btn ap-text-btn" data-act="bookmark-save" data-ref="save">${t('profile_save')}</button>
<button type="button" class="ap-btn ap-text-btn" data-act="bookmark-cancel" data-ref="cancel">${t('action_cancel')}</button></div>`);
      r.input.value = bookmarkName(phone, row.mark);
      const check = () => setDisabled(r.save, !r.input.value.trim());
      const leave = () => {
        editing = null;
        showRow(row);
        if (!phone.scripting) row.el.querySelector('[data-act="bookmark-rename"]').focus({ preventScroll: true });
      };
      const save = () => {
        const name = r.input.value.trim();
        if (!name) return;
        if (name !== bookmarkName(phone, row.mark)) engine.renameBookmark(row.mark.id, name);
        leave();
      };
      r.input.addEventListener('input', check);
      r.input.addEventListener('keydown', (event) => {
        if (event.key === 'Enter' && !event.isComposing) { event.preventDefault(); save(); }
        if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); leave(); }
      });
      onTap(r.save, save);
      onTap(r.cancel, leave);
      if (!phone.scripting) { r.input.focus({ preventScroll: true }); r.input.select(); }
    }

    let drawn = null;
    const fits = () => setAttr(ui.list, 'data-fits', ui.list.scrollHeight <= ui.list.clientHeight + 1);
    const observer = new ResizeObserver(fits);
    observer.observe(ui.list);
    return {
      update(s) {
        if (s.message !== said) {
          said = s.message;
          const text = messageText(phone, s);
          if (text) line.show({ text, error: said.error, onUndo: said.undo ? () => engine.undo(said?.id) : null }); else line.clear();
        }
        const marks = marksOf(s);
        if (marks === drawn) return;
        drawn = marks;
        setText(ui.count, t('detail_bookmarks_count', marks.length));
        ui.empty.hidden = marks.length > 0;
        ui.list.hidden = marks.length === 0;
        const keep = new Set(marks.map((b) => b.id));
        for (const [id, row] of rows) if (!keep.has(id)) { if (editing === row) editing = null; row.el.remove(); rows.delete(id); }
        marks.forEach((mark, i) => {
          let row = rows.get(mark.id);
          if (!row) {
            row = { el: document.createElement('div'), mark };
            row.el.className = 'ap-bm-row';
            row.el.setAttribute('role', 'listitem');
            row.el.dataset.bookmark = mark.id;
            rows.set(mark.id, row);
            showRow(row);
          } else if (row.mark !== mark) { row.mark = mark; if (row.mode === 'read') showRow(row); }
          if (ui.list.children[i] !== row.el) ui.list.insertBefore(row.el, ui.list.children[i] ?? null);
        });
        fits();
      },
      unmount() { observer.disconnect(); },
    };
  },
});
