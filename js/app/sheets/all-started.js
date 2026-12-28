/** "All started" (StartedBooksSheet in LibraryScreen.kt): every started book of the open shelf, the latest first. Opened from the library when there are two or more. */
import '../library/strings.js';
import { engine, icon, onTap, registerSheet, render, setAttr, setText } from '../index.js';
import { bookRow, follow, isPlayingHere, playBook } from '../library/parts.js';
import { libraryFor } from '../library/store.js';

registerSheet('all-started', {
  className: 'ap-on-bg ap-draggable lib-all-started',
  draggable: true,
  label: (phone) => phone.t('ux_home_all_started', libraryFor(phone).view(engine.state).started.length),
  mount(el, phone, opts) {
    const { t } = phone;
    const lib = libraryFor(phone, opts);
    const ui = render(el, `
<div class="ap-grab" data-grab data-act="sheet-handle"><span class="ap-handle ap-handle-m3"></span></div>
<div class="lib-sheet-head"><p class="ap-heading" style="--size:23" data-ref="title"></p><button type="button" class="ap-btn ap-circle ap-plain" data-act="close-started" data-ref="close" aria-label="${t('action_close')}">${icon('close', 20)}</button></div>
<div class="ap-scroll lib-started-list" data-scroll data-ref="list"></div>`);
    const close = () => phone.closeSheet('all-started');
    onTap(ui.close, close);
    const rows = new Map();
    // The rows keep their order and their number while the sheet is open or goes down: playing a book makes it the latest one.
    const ids = lib.view(engine.state).started.map((book) => book.id);
    function refresh() {
      const s = engine.state;
      const books = ids.map((id) => lib.bookOf(id)).filter((book) => book && lib.has(book.id));
      setText(ui.title, t('ux_home_all_started', books.length));
      for (const [id, row] of rows) if (!books.some((b) => b.id === id)) { row.el.remove(); rows.delete(id); }
      for (const book of books) {
        let row = rows.get(book.id);
        if (!row) {
          row = bookRow(phone, book, {
            tag: 'started',
            open() { close(); phone.navigate('book', { bookId: book.id, from: 'library' }); },
            play() { const pausing = isPlayingHere(phone, book.id); if (playBook(phone, book.id) && !pausing) close(); },
          });
          rows.set(book.id, row);
          ui.list.append(row.el);
        }
        row.update(book, isPlayingHere(phone, book.id, s));
      }
      setAttr(ui.list, 'data-fits', ui.list.scrollHeight <= ui.list.clientHeight + 1);
    }
    const off = follow(lib, refresh);
    return { update: refresh, unmount: off };
  },
});
