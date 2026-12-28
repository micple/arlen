/**
 * The shelves of one book (BookShelvesSheet.kt; docs/spec2/1-library.md, 1.19): a tick for every shelf of the visitor's, saved at once,
 * and a shelf made for this book. phone.openSheet('book-shelves', { bookId })
 */
import '../screens/book.strings.js';
import { announce, icon, markLang, onTap, registerSheet, render, setAttr, setDisabled, setText } from '../index.js';
import { cleanName, libraryFor, ORGANIZER_NAME_MAX, shelfName, shelfTint } from '../library/store.js';
import { styles } from '../styles.js';

await styles('book-preview');

let fieldId = 0;

registerSheet('book-shelves', {
  className: 'ap-fixed ap-on-bg',
  label: (phone) => phone.t('catalog_shelves'),
  mount(el, phone, { bookId }) {
    const { t, lang } = phone;
    const lib = libraryFor(phone);
    const book = lib.bookOf(bookId);
    const close = () => phone.closeSheet('book-shelves');
    let off = () => {};
    let stepBack = null; // in "Create shelf": what Back does there

    function list() {
      stepBack = null;
      const ui = render(el, `
<div class="ap-bs-head"><p class="ap-heading" style="--size:23">${t('catalog_shelves')}</p><button type="button" class="ap-btn ap-circle ap-plain is-surface" data-act="close-shelves" data-ref="close" aria-label="${t('action_close')}">${icon('close', 20)}</button></div>
<div class="ap-bs-about"><p class="ap-bs-title ap-clamp-2" data-ref="title"></p><p class="ap-hint" data-ref="count"></p></div>
<div class="ap-bs-list" data-scroll>
  <button type="button" class="ap-btn ap-text-btn ap-with-icon" data-act="new-shelf-for-book" data-ref="add">${icon('plus', 18)}${t('shelves_create')}</button>
  <div data-ref="rows"></div>
  <p class="ap-hint">${t('catalog_auto')}</p>${book?.downloaded ? `<p class="ap-hint">${t('catalog_kept')}</p>` : ''}
</div>
<div class="ap-bs-foot"><button type="button" class="ap-btn ap-wide" data-act="shelves-done" data-ref="done">${t('catalog_done')}</button></div>`);
      setText(ui.title, book?.title ?? '');
      markLang(ui.title, book);
      onTap(ui.close, close);
      onTap(ui.done, close);
      onTap(ui.add, create);
      let drawn = '';
      function draw() {
        const all = lib.shelvesOf(bookId);
        setText(ui.count, `${t('catalog_selected')} · ${all.filter((x) => x.on).length} / ${all.length}`);
        const now = all.map(({ shelf }) => `${shelf.id}|${shelfName(phone, shelf)}|${shelfTint(shelf)}`).join('\n');
        if (now !== drawn) {
          drawn = now;
          ui.rows.replaceChildren(...all.map(({ shelf }) => {
            const row = document.createElement('button');
            row.type = 'button';
            row.className = 'ap-bs-row';
            row.dataset.act = 'assign-shelf';
            row.dataset.shelf = shelf.id;
            row.setAttribute('role', 'checkbox');
            row.innerHTML = '<i class="ap-bs-bar"></i><span></span><i class="ap-box"></i>';
            row.firstElementChild.style.background = shelfTint(shelf);
            row.children[1].textContent = shelfName(phone, shelf);
            onTap(row, () => lib.putOnShelf(bookId, shelf.id, row.getAttribute('aria-checked') !== 'true'));
            return row;
          }));
        }
        all.forEach(({ on }, i) => setAttr(ui.rows.children[i], 'aria-checked', String(on)));
      }
      off();
      off = lib.subscribe(draw);
      draw();
      return ui;
    }

    /** "Create shelf": the same panel with one field. Cancel, Back, Escape and a press beside the sheet go back to the list, as in the app. */
    function create() {
      off();
      off = () => {};
      const id = `ap-bs-${fieldId++}`;
      const ui = render(el, `
<div class="ap-bs-form" data-scroll><p class="ap-heading" style="--size:23">${t('shelves_create')}</p>
<div class="ap-field"><input id="${id}" type="text" maxlength="${ORGANIZER_NAME_MAX}" autocomplete="off" enterkeyhint="done" data-act="book-shelf-name" data-ref="input"><label for="${id}">${t('catalog_new_name')}</label></div>
<p class="ap-hint is-error" data-ref="error" hidden></p>
<div class="ap-bs-pair"><button type="button" class="ap-btn ap-text-btn" data-act="cancel-shelf-for-book" data-ref="cancel">${t('action_cancel')}</button><button type="button" class="ap-btn ap-text-btn" data-act="create-shelf-for-book" data-ref="create">${t('catalog_new_shelf')}</button></div></div>`);
      const back = stepBack = () => { const { add } = list(); if (!phone.scripting) add.focus({ preventScroll: true }); };
      const refresh = () => { ui.error.hidden = true; setDisabled(ui.create, !cleanName(ui.input.value)); };
      function submit() {
        if (!cleanName(ui.input.value)) return;
        const problem = lib.createShelfFor(bookId, ui.input.value);
        if (!problem) { back(); return; }
        setText(ui.error, t(...problem));
        ui.error.hidden = false;
        announce({ text: ui.error.textContent, lang });
      }
      ui.input.addEventListener('input', refresh);
      ui.input.addEventListener('keydown', (event) => {
        if (event.key === 'Enter' && !event.isComposing) { event.preventDefault(); submit(); }
      });
      onTap(ui.cancel, back);
      onTap(ui.create, submit);
      refresh();
      if (!phone.scripting) ui.input.focus({ preventScroll: true });
    }

    list();
    return {
      dismiss() { if (!stepBack) return false; stepBack(); return true; },
      unmount() { off(); },
    };
  },
});
