/**
 * What the app hands to Android's share sheet: one line about the book, never the audio. The app's own "Share" says so under
 * the phone instead (phone.handOver('share'), ruling R12); this sheet shows the line itself, for whoever opens it by name.
 */
import { registerSheet } from '../phone.js';
import { markLang, onTap, render, setText } from '../dom.js';
import { timeLabel } from '../format.js';

registerSheet('share', {
  className: 'ap-share',
  draggable: true,
  label: (phone) => phone.t('detail_share_chooser'),
  /** opts.bookId: which book to share, with its reader, as from its page. Default: the book in the player. */
  mount(el, phone, { bookId } = {}) {
    const { t } = phone;
    const ui = render(el, `
<div class="ap-grab" data-grab data-act="sheet-handle"><span class="ap-handle ap-handle-m3"></span></div>
<p class="ap-share-title">${t('detail_share_chooser')}</p>
<div class="ap-share-row"><p data-ref="text"><span data-ref="title"></span><span data-ref="by"></span><span data-ref="author"></span><span data-ref="reader"></span><span data-ref="length"></span></p><button type="button" class="ap-btn ap-text-btn" data-act="share-copy" data-ref="copy">${t('sys_copy')}</button></div>`);
    let timer = 0;
    onTap(ui.copy, async () => {
      try { await navigator.clipboard.writeText(ui.text.textContent); } catch {
        // Clipboard refused (an old browser, or no permission): select the words, so they can be copied by hand.
        getSelection().selectAllChildren(ui.text);
        if (!document.execCommand('copy')) return;
      }
      setText(ui.copy, t('sys_copied'));
      clearTimeout(timer);
      timer = setTimeout(() => phone.closeSheet('share'), 900);
    });
    const between = (key) => ` ${t(key).trim()} `;
    return {
      update(s) {
        const book = s.books.find((b) => b.id === bookId) ?? s.book;
        const reader = bookId ? book.narrator ?? book.recording?.reader : null;
        for (const node of [ui.title, ui.author]) markLang(node, book);
        setText(ui.title, book.title);
        setText(ui.by, book.author ? between('detail_share_by') : '');
        setText(ui.author, book.author ?? '');
        setText(ui.reader, reader ? between('detail_share_narrator') + reader : '');
        setText(ui.length, ` · ${timeLabel(book.duration)}`);
      },
      unmount() { clearTimeout(timer); },
    };
  },
});
