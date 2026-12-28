/**
 * "Categories" (K/ui/CollectionsScreen.kt): the categories of the shelf that is open. Make, rename, recolour, delete.
 * phone.show('categories', { from })   from: the screen to go back to; the library unless given
 */
import { announce, engine, icon, onTap, registerScreen, registerSheet, render, setDisabled, setText } from '../index.js';
import { askDiscard, categoryCards, nameField, palette } from '../library/organize.parts.js';
import { follow } from '../library/parts.js';
import { CATEGORY_COLORS, cleanName, libraryFor, organizer } from '../library/store.js';

const SAID_MS = 7000; // AppViewModel.CONFIRMATION_MESSAGE_MS

registerScreen('categories', {
  mount(el, phone, opts) {
    const { t } = phone;
    const lib = libraryFor(phone);
    const drafts = (opts.drafts ??= {}); // over a change of language
    const fresh = (opts.fresh ??= { name: '', color: 0 }); // of the sheet "New", which may be closed and opened again
    const ui = render(el, `<div class="org-screen">
<div class="org-head"><button type="button" class="ap-btn ap-circle" data-act="close-categories" data-ref="close" aria-label="${t('account_back')}">${icon('back', 20)}</button>
<div class="org-head-text"><p class="ap-t-title-large">${t('library_collections')}</p><p data-ref="count"></p></div>
<button type="button" class="ap-btn ap-filled ap-with-icon" data-act="new-collection" data-ref="add">${icon('plus', 18)}${t('collections_new_action')}</button></div>
<p class="org-message" data-ref="message"></p>
<div class="org-empty" data-ref="none"><p class="ap-t-title-large">${t('collections_empty_title')}</p><p>${t('collections_empty_detail')}</p></div>
<div class="org-list" data-scroll data-ref="list"><div class="org-cards" data-ref="cards"></div></div></div>`);
    let timer = 0;
    const say = (key, ...args) => {
      setText(ui.message, t(key, ...args));
      announce({ text: ui.message.textContent, lang: phone.el.lang });
      clearTimeout(timer);
      timer = setTimeout(() => setText(ui.message, ''), SAID_MS);
    };
    const add = () => phone.openSheet('new-collection', { shelfId: lib.activeShelf(engine.state).id, draft: fresh, made: (name) => say('message_category_created', name) });
    const cards = categoryCards(ui.cards, phone, {
      drafts, removeAct: 'delete-category', saved: () => say('queue_category_saved'),
      async remove(c) {
        const yes = await phone.confirm({ title: t('collections_delete_title', c.name), detail: t('confirm_delete_category_detail'), confirmLabel: t('profile_delete') });
        if (!yes || !el.isConnected) return;
        organizer.deleteCategory(c.id);
        say('message_collection_deleted', c.name);
      },
    });
    function back() {
      const leave = () => phone.show(opts.from ?? 'library');
      if (!fresh.name.trim() && !fresh.color && !cards.changed()) { leave(); return true; }
      askDiscard(phone).then((yes) => {
        if (!el.isConnected) return;
        if (yes) leave(); else if (!cards.changed()) add();
      });
      return true;
    }
    onTap(ui.close, back);
    onTap(ui.add, add);
    ui.list.addEventListener('keydown', (event) => { // Back from a card that is open as a form; elsewhere on a screen Escape is the page's
      if (event.key !== 'Escape' || event.isComposing || !Object.keys(drafts).length) return;
      event.preventDefault();
      event.stopPropagation();
      back();
    });
    function draw() {
      const list = organizer.categoriesOn(lib.activeShelf(engine.state).id).filter((c) => c.id !== organizer.removing?.id);
      setText(ui.count, `${list.length} · ${t('collections_eyebrow')}`);
      ui.none.hidden = list.length > 0;
      ui.list.hidden = !list.length;
      cards.draw(list);
    }
    draw();
    const off = follow(lib, draw);
    return { back, unmount() { clearTimeout(timer); off(); } };
  },
});

registerSheet('new-collection', {
  className: 'ap-draggable org-new-sheet',
  draggable: true,
  label: (phone) => phone.t('collections_new'),
  mount(el, phone, opts) {
    const { t } = phone;
    const draft = (opts.draft ??= { name: '', color: 0 });
    const ui = render(el, `<div class="ap-grab" data-grab data-act="sheet-handle"><i class="ap-handle ap-handle-m3"></i></div>
<div class="org-new-body" data-scroll><p class="ap-eyebrow">${t('collections_new')}</p>
<p class="ap-t-headline-small">${t('collections_name_it')}</p>
<div data-ref="name"></div>
<p class="ap-eyebrow">${t('collections_color')}</p>
<div data-ref="colors"></div>
<div class="org-pair"><button type="button" class="ap-btn ap-outlined" data-act="cancel-collection" data-ref="cancel">${t('action_cancel')}</button><button type="button" class="ap-btn ap-filled" data-act="create-collection" data-ref="create">${t('collections_create')}</button></div></div>`);
    const mark = palette(ui.colors, phone, { colors: CATEGORY_COLORS, act: 'collection-color', label: t('collections_color'), pick(i) { draft.color = i; mark(i); } });
    const refresh = () => setDisabled(ui.create, !cleanName(draft.name));
    const create = () => {
      const name = cleanName(draft.name);
      if (!name) return;
      if (!libraryFor(phone).allShelves().some((x) => x.id === opts.shelfId && !x.system)) { field.error(t('message_shelf_unavailable')); return; }
      if (organizer.createCategory({ name, shelfId: opts.shelfId, color: draft.color }) === 'exists') { field.error(t('message_category_exists', name)); return; }
      Object.assign(draft, { name: '', color: 0 });
      phone.closeSheet('new-collection');
      opts.made?.(name);
    };
    const field = nameField(ui.name, phone, { act: 'new-collection-name', label: t('collections_name'), value: draft.name, changed(text) { draft.name = text; refresh(); }, submit: create });
    onTap(ui.cancel, () => phone.closeSheet('new-collection'));
    onTap(ui.create, create);
    mark(draft.color);
    refresh();
    return {};
  },
});
