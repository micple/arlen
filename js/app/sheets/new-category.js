/**
 * "New category" (K/ui/NewCategorySheet.kt): only a name; the colour is the first of the five. The sheet is an object, so that whoever needs it registers it:
 *   import { newCategorySheet } from '../sheets/new-category.js'; registerSheet('new-category', newCategorySheet);
 *   openSheet(…, { bookId, done(name) })    for a book: on the shelf it stands on, or on one that is chosen from several; the book is put in it
 *   openSheet(…, { shelfId, done(name) })   for a shelf, from the filter panel
 */
import { onTap, render, setAttr, setDisabled, setText } from '../index.js';
import { nameField } from '../library/organize.parts.js';
import { radioGroup } from '../library/parts.js';
import { cleanName, libraryFor, organizer, shelfName } from '../library/store.js';
import { prefs } from '../../site/prefs.js';

export const newCategorySheet = {
  className: 'ap-fixed org-form org-category-form',
  label: (phone) => phone.t('collections_new'),
  mount(el, phone, opts) {
    const { t } = phone;
    const lib = libraryFor(phone);
    const { bookId = null, done } = opts;
    const { layer } = el.closest('.ap-layer').dataset; // the name it was registered under
    const close = () => phone.closeSheet(layer);
    const shelves = bookId ? lib.shelvesOf(bookId).filter((x) => x.on).map((x) => x.shelf) : lib.allShelves().filter((x) => !x.system && x.id === opts.shelfId);
    const ui = render(el, `<div class="org-body" data-scroll><p class="ap-eyebrow" data-ref="over"></p>
<p class="org-title is-medium ap-serif">${t('collections_name_category')}</p>
<div data-ref="name"></div>
<div data-ref="choice"><p>${t('shelves_choose')}</p><div data-ref="shelves">${shelves.map(() => '<button type="button" class="ap-pick" data-act="category-shelf"><i class="ap-ring"></i><span></span></button>').join('')}</div></div>
<div class="org-pair"><button type="button" class="ap-btn ap-filled" data-act="create-category" data-ref="create">${t(bookId ? 'category_create_assign' : 'collections_create')}</button><button type="button" class="ap-btn ap-outlined" data-act="cancel-category" data-ref="cancel">${t('action_cancel')}</button></div></div>`);
    ui.choice.hidden = shelves.length < 2;
    opts.target ??= shelves.length === 1 ? shelves[0].id : null; // kept, like the name, over a change of language
    const target = () => shelves.find((x) => x.id === opts.target) ?? null;
    const mark = radioGroup(ui.shelves, t('shelves_choose'));
    const refresh = () => {
      const shelf = target();
      setText(ui.over, bookId && shelf ? shelfName(phone, shelf) : t('collections_new'));
      setAttr(ui.over, 'lang', bookId && shelf ? prefs.get().siteLang : null);
      setDisabled(ui.create, !shelf || !cleanName(field.input.value));
      mark(ui.shelves.children[shelves.indexOf(shelf)]);
      if (!shelf && ui.shelves.firstElementChild) ui.shelves.firstElementChild.tabIndex = 0;
    };
    const submit = () => {
      const text = cleanName(field.input.value);
      const shelf = target();
      if (!text || !shelf) return;
      if (organizer.createCategory({ name: text, shelfId: shelf.id, bookId: bookId ?? undefined }) === 'exists') { field.error(t('message_category_exists', text)); return; }
      close();
      done?.(text);
    };
    const field = nameField(ui.name, phone, { act: 'category-name', hint: t('collections_name_hint'), spoken: t('collections_name_category'), value: opts.name ?? '', changed(text) { opts.name = text; refresh(); }, submit });
    if (!shelves.length) field.error(t('message_shelf_unavailable'));
    [...ui.shelves.children].forEach((row, i) => {
      setText(row.lastElementChild, shelfName(phone, shelves[i]));
      setAttr(row.lastElementChild, 'lang', prefs.get().siteLang);
      onTap(row, () => { opts.target = shelves[i].id; field.error(null); refresh(); });
    });
    onTap(ui.create, submit);
    onTap(ui.cancel, close);
    refresh();
    field.input.setAttribute('data-autofocus', '');
    if (!phone.scripting) setTimeout(() => { if (el.isConnected && !phone.scripting) field.input.focus({ preventScroll: true }); }); // as in the app: it is there to be written in
    return {};
  },
};
