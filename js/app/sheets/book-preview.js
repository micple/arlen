/** What a long press on a book shows (BookPresentation.kt, BookPreviewSheet): all its words, how far it was heard, its shelves. opts.bookId */
import '../screens/book.strings.js';
import { engine, icon, markLang, onTap, paintCover, registerSheet, render, setText } from '../index.js';
import { libraryFor, narratorOf, shelfName } from '../library/store.js';
import { styles } from '../styles.js';

await styles('book-preview');

registerSheet('book-preview', {
  className: 'ap-preview ap-draggable',
  draggable: true,
  label: (phone) => phone.t('book_preview_title'),
  mount(el, phone, { bookId } = {}) {
    const { t } = phone;
    const lib = libraryFor(phone);
    const ui = render(el, `
<div class="ap-grab" data-grab data-act="sheet-handle"><i class="ap-handle ap-handle-m3"></i></div>
<div class="ap-preview-head"><p class="ap-t-title-medium">${t('book_preview_title')}</p><button type="button" class="ap-btn ap-glyph-btn" data-act="close-preview" data-ref="close" aria-label="${t('action_close')}">${icon('close', 22)}</button></div>
<div class="ap-preview-scroll" data-scroll>
  <div class="ap-preview-cover" data-ref="cover" aria-hidden="true"></div>
  <p class="ap-preview-title ap-serif" data-ref="title"></p><p class="ap-preview-author" data-ref="author"></p><p class="ap-preview-reader" data-ref="reader"></p>
  <p class="ap-preview-status" data-ref="status"></p><p class="ap-preview-shelves" data-ref="shelves"></p>
</div>
<div class="ap-preview-foot"><button type="button" class="ap-btn ap-filled" data-act="open-preview-book" data-ref="open">${t('book_open_details')}</button></div>`);
    onTap(ui.close, () => phone.closeSheet('book-preview'));
    onTap(ui.open, () => {
      const from = phone.screen;
      phone.closeSheet('book-preview');
      phone.navigate('book', { bookId, from });
    });
    function draw() {
      const book = lib.bookOf(bookId);
      if (!book) return;
      paintCover(ui.cover, book);
      setText(ui.title, book.title);
      markLang(ui.title, book);
      setText(ui.author, book.author || t('unknown_author'));
      markLang(ui.author, book.author ? book : null);
      const narrator = narratorOf(book);
      setText(ui.reader, narrator ? t('book_read_by', narrator) : '');
      setText(ui.status, t(book.completed ? 'book_status_finished' : book.position > 0 ? 'detail_percent_complete' : 'book_status_not_started', book.percent));
      const names = lib.shelvesOf(bookId).filter((x) => x.on).map((x) => shelfName(phone, x.shelf));
      setText(ui.shelves, names.length ? `${t('shelves_title')} · ${names.join(', ')}` : '');
    }
    draw();
    const offs = [lib.subscribe(draw), engine.subscribe(draw)];
    return { unmount() { for (const off of offs) off(); } };
  },
});
