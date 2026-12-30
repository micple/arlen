/**
 * The editor of a shelf (K/ui/ShelvesUi.kt, ShelfEditorSheet): name, type and colour; its folders and its categories on pages of their own.
 *   phone.openSheet('edit-shelf', { edit, section? })   edit: a shelf's id, else the open one · section: 'folders' | 'categories'
 * Name, type and colour wait for "Save shelf"; folders and categories change at once. Undo stands under the form, outside what scrolls.
 */
import { icon, onTap, registerSheet, render, setAttr, setDisabled, setText, upper } from '../index.js';
import { followFocus } from '../focus.js';
import * as settings from '../screens/settings.js';
import { prefs } from '../../site/prefs.js';
import { ask, askDiscard, categoryCards, chooseFolder, leavingCard, nameField, newId, shelfFields } from './organize.parts.js';
import { folderLang } from './folders.js';
import { cleanName, libraryFor, organizer, shelfName } from './store.js';

const scansOnOpen = () => settings.SETTINGS?.find((x) => x.id === 'scan')?.get() ?? true;

registerSheet('edit-shelf', {
  className: 'ap-fixed org-form org-editor',
  label: (phone) => phone.t('shelves_edit'),
  /** opts keeps the draft, the page and its place over a trip to Android's chooser, to the import window and over a change of language. */
  mount(el, phone, opts) {
    const { t } = phone;
    const lib = libraryFor(phone, opts);
    const own = () => lib.allShelves().filter((x) => !x.system && x.id !== lib.state.removing?.id);
    const first = own().find((x) => x.id === (opts.edit ?? lib.activeShelf().id)) ?? (opts.edit ? null : own()[0]);
    if (!first) { queueMicrotask(() => phone.closeSheet('edit-shelf')); return {}; }
    const { id } = first;
    opts.edit = id;
    const now = () => own().find((x) => x.id === id) ?? first;
    const draft = (opts.draft ??= { name: shelfName(phone, first), kind: first.kind, color: first.color });
    const drafts = (opts.drafts ??= {}); // categories being changed
    opts.section ??= null;
    const ui = render(el, `<div class="org-body" data-scroll data-ref="scroll">
  <div class="org-form-head"><button type="button" class="ap-btn ap-circle ap-plain" data-act="editor-back" data-ref="back" aria-label="${t('account_back')}">${icon('back', 20)}</button><p class="ap-t-title-large" data-ref="title"></p></div>
  <div data-ref="page"></div>
</div>
<div class="org-undos" data-ref="undos">
  <div class="org-undo" data-ref="undoFolder" hidden><span data-ref="undoFolderText"></span><button type="button" class="ap-btn ap-text-btn" data-act="undo-detach" data-ref="keepFolder">${upper(phone.lang, t('action_undo'))}</button></div>
  <div class="org-undo" data-ref="undoCategory" hidden><span data-ref="undoCategoryText"></span><button type="button" class="ap-btn ap-text-btn" data-act="undo-category" data-ref="keepCategory">${upper(phone.lang, t('action_undo'))}</button></div>
</div>`);
    const close = () => phone.closeSheet('edit-shelf');
    const summary = () => t('shelves_count_summary', t('shelves_book_count', now().bookIds.length), t('shelves_folder_count', lib.foldersOf(id).length));
    let page = null; // { paint(), dirty?() }

    /* ---- the first page ---- */

    const canSave = () => { const name = cleanName(draft.name); return Boolean(name) && !lib.nameInUse(name, id); };
    const changed = () => cleanName(draft.name) !== cleanName(shelfName(phone, now())) || draft.kind !== now().kind || draft.color !== now().color;
    function save() {
      lib.updateShelf(id, { name: cleanName(draft.name), kind: draft.kind, color: draft.color });
      close();
      lib.tell('message_shelf_updated');
    }
    const entry = (act, ref, title) => `<button type="button" class="org-entry" data-act="${act}" data-ref="${ref}"><span><span>${title}</span><span data-ref="${ref}Value"></span></span>${icon('down', 22)}</button>`;
    function main() {
      const r = render(ui.page, `<p class="org-mono">${t('shelves_edit')}</p><p class="org-count" data-ref="summary"></p>
<div class="org-fields" data-ref="fields"></div>
<button type="button" class="ap-btn ap-filled org-wide org-save" data-act="save-shelf" data-ref="save">${t('shelves_save')}</button>
${entry('editor-folders', 'folders', t('sources_title'))}${entry('editor-categories', 'categories', t('shelves_categories'))}
<div class="org-danger"><p>${t('shelves_delete_warning')}</p><button type="button" class="ap-btn ap-outlined" data-act="delete-shelf" data-ref="remove">${t('shelves_delete')}</button><p data-ref="why">${t('message_need_one_shelf')}</p></div>`);
      shelfFields(r.fields, phone, lib, draft, { label: 'shelves_name_short', exceptId: id, changed: (ok) => setDisabled(r.save, !ok), submit: save });
      onTap(r.save, save);
      onTap(r.folders, () => go('folders'));
      onTap(r.categories, () => go('categories'));
      onTap(r.remove, async () => {
        const yes = await phone.confirm({ title: t('shelves_delete_title', shelfName(phone, now())), detail: t('shelves_delete_detail'), confirmLabel: t('profile_delete'), filled: false });
        if (!yes || !el.isConnected) return;
        close();
        lib.deleteShelf(id);
      });
      return {
        paint() {
          setText(r.summary, summary());
          setText(r.foldersValue, t('shelves_folder_count', lib.foldersOf(id).length));
          setText(r.categoriesValue, String(organizer.categoriesOn(id).length));
          r.categories.hidden = now().kind === 'shows';
          const only = own().length < 2;
          setDisabled(r.remove, only);
          r.why.hidden = !only;
        },
      };
    }

    /* ---- its folders ---- */

    function folderRow(name) {
      const row = document.createElement('div');
      row.className = 'org-folder';
      const at = newId();
      const r = render(row, `<div class="org-folder-head"><span><span class="ap-serif" id="${at}-n" data-ref="name" lang="${folderLang(name)}"></span><span class="ap-ellipsis" dir="ltr" lang="${folderLang(name)}" data-ref="where"></span></span><span class="org-count" data-ref="count"></span></div>
<div data-ref="more"><p class="org-off" data-ref="off" hidden>${t('sources_summary', t('scan_on_open'), t('audio_status_off'))}</p>
<button type="button" class="ap-switch-row is-simple org-watch" role="switch" data-act="editor-watch" data-ref="watch" aria-labelledby="${at}-n ${at}-l" aria-describedby="${at}-d"><span><span id="${at}-l">${t('scan_folder_auto')}</span><span id="${at}-d" data-ref="detail">${t('scan_folder_auto_detail')}</span></span><i class="ap-switch" aria-hidden="true"></i></button>
<div class="org-folder-acts"><button type="button" class="ap-btn ap-text-btn" data-act="editor-rescan" data-ref="rescan">${t('source_rescan')}</button><button type="button" class="ap-btn ap-text-btn" data-act="editor-split" data-ref="split">${t('import_split')}</button><button type="button" class="ap-btn ap-text-btn is-danger" data-act="editor-detach" data-ref="detach">${t('shelves_detach')}</button></div></div>`);
      setText(r.name, name);
      setText(r.where, lib.pathOf(name));
      for (const [button, key] of [[r.rescan, 'source_rescan'], [r.split, 'import_split'], [r.detach, 'shelves_detach']]) setAttr(button, 'aria-label', `${t(key)}: ${name}`);
      onTap(r.watch, () => settings.folderWatch?.set(name, !settings.folderWatch.get(name)));
      onTap(r.rescan, () => lib.check([name]));
      onTap(r.split, () => {
        const from = phone.screen;
        opts.scroll = ui.scroll.scrollTop;
        phone.closeSheet();
        phone.show('import', { folder: name, organize: true, onBack() { phone.show(from); phone.openSheet('edit-shelf', opts); } });
      });
      onTap(r.detach, async () => {
        const yes = await phone.confirm({ title: t('shelves_detach_title'), detail: t('shelves_detach_detail', name, shelfName(phone, now())), confirmLabel: t('shelves_detach'), filled: false });
        if (yes && el.isConnected) lib.detachForUndo(id, name);
      });
      return { row, ...r };
    }
    function folders() {
      const r = render(ui.page, `<p class="org-mono org-section">${t('shelves_folders_section')}</p>
<p class="org-wrong" role="alert">${opts.wrong ? t(opts.wrong) : ''}</p>
<div data-ref="leaving"></div><p class="org-none" data-ref="none"></p><div data-ref="list"></div>
<button type="button" class="ap-btn ap-outlined ap-with-icon org-wide" data-act="editor-add-folder" data-ref="add">${icon('plus', 18)}${t('shelves_add_folder_action')}</button>`);
      opts.wrong = null;
      const leaving = leavingCard(r.leaving, phone, lib);
      const rows = new Map();
      onTap(r.add, () => {
        opts.scroll = ui.scroll.scrollTop;
        chooseFolder(phone, { chosen: (folder) => lib.addFolder(id, folder), after(wrong) { opts.wrong = wrong; phone.openSheet('edit-shelf', opts); } });
      });
      return {
        paint() {
          const list = lib.foldersOf(id);
          const waits = leaving();
          for (const [name, { row }] of rows) if (!list.some((f) => f.name === name)) { row.remove(); rows.delete(name); }
          r.none.hidden = list.length > 0;
          setText(r.none, now().bookIds.length ? summary() : t('shelves_no_folders'));
          setDisabled(r.add, waits);
          list.forEach(({ name, bookIds }, i) => {
            if (!rows.has(name)) rows.set(name, folderRow(name));
            const f = rows.get(name);
            if (r.list.children[i] !== f.row) r.list.insertBefore(f.row, r.list.children[i] ?? null);
            // The app's editor says nothing while it reads: its library, behind this sheet, does. See docs/spec2/api-shelves.md.
            setText(f.count, upper(phone.lang, lib.state.scanning?.includes(name) ? t('root_status_scanning') : t('book_count', bookIds.length)));
            f.more.hidden = waits;
            f.off.hidden = scansOnOpen();
            f.detail.hidden = !scansOnOpen();
            setAttr(f.watch, 'aria-checked', String(settings.folderWatch?.get(name) ?? true));
            f.split.hidden = Boolean(lib.state.pieces[name]) || lib.booksIn(name).length < 2; // a part cannot be divided again, and one book makes no shelves
            setDisabled(f.detach, Boolean(lib.state.detached));
          });
        },
      };
    }

    /* ---- its categories ---- */

    function categories() {
      const r = render(ui.page, `<p class="org-mono org-section">${t('shelves_categories')}</p><div class="org-cards" data-ref="cards"></div>
<div class="org-new"><div data-ref="name"></div><button type="button" class="ap-btn ap-filled" data-act="add-shelf-category" data-ref="add">${t('shelves_add')}</button></div>`);
      const cards = categoryCards(r.cards, phone, {
        drafts, removeAct: 'delete-shelf-category', saved: () => lib.tell('queue_category_saved'),
        async remove(c) {
          const yes = await phone.confirm({ title: t('confirm_delete_category_title', c.name), detail: t('confirm_delete_category_detail'), confirmLabel: t('action_delete') });
          if (yes && el.isConnected && !organizer.removeCategory(c.id, (name) => lib.tell('message_category_removed', name))) lib.tell('message_finish_category_removal');
        },
      });
      const refresh = () => setDisabled(r.add, !cleanName(field.input.value));
      const add = () => {
        const name = cleanName(field.input.value);
        if (!name) return;
        if (organizer.createCategory({ name, shelfId: id }) === 'exists') { field.error(t('message_category_exists', name)); return; }
        field.input.value = opts.category = '';
        refresh();
        lib.tell('message_category_created', name);
        followFocus(field.input); // the new card has pushed it down
      };
      const field = nameField(r.name, phone, { act: 'editor-category-name', hint: t('shelves_new_category'), spoken: t('shelves_new_category'), value: opts.category ?? '', changed(text) { opts.category = text; refresh(); }, submit: add });
      field.input.lang = prefs.get().siteLang;
      onTap(r.add, add);
      refresh();
      return {
        paint: () => cards.draw(organizer.categoriesOn(id)),
        dirty: () => Boolean(opts.category?.trim()) || cards.changed(),
        drop() { opts.category = ''; cards.drop(); },
      };
    }

    /* ---- pages, second thoughts, leaving ---- */

    function go(section, at = 0) {
      opts.section = section;
      page = { folders, categories }[section]?.() ?? main();
      paint();
      ui.scroll.scrollTop = at;
    }
    onTap(ui.keepFolder, () => lib.undoDetach());
    onTap(ui.keepCategory, () => {
      const { name } = organizer.removing ?? {};
      organizer.undoRemoveCategory();
      if (name) lib.tell('message_kept_named', name);
    });
    function paint() {
      if (!el.isConnected) return;
      if (!own().some((x) => x.id === id)) { queueMicrotask(close); return; }
      setText(ui.title, shelfName(phone, now()));
      page.paint();
      const { detached } = lib.state;
      const { removing } = organizer;
      ui.undoFolder.hidden = !detached;
      if (detached) setText(ui.undoFolderText, t('shelves_detached_name', detached.name));
      ui.undoCategory.hidden = !removing;
      if (removing) setText(ui.undoCategoryText, t('shelves_removing_category', removing.name));
      ui.undos.hidden = !detached && !removing;
    }
    /** What Back does here instead of closing the editor; false when there is nothing to do first. */
    function leave() {
      if (opts.section) {
        const { dirty, drop } = page;
        if (dirty?.()) askDiscard(phone).then((yes) => { if (yes && el.isConnected) { drop(); go(null); } });
        else { drop?.(); go(null); }
        return true;
      }
      if (!changed()) return false;
      ask(phone, {
        title: t('queue_shelf_unsaved', shelfName(phone, now())), detail: t('queue_shelf_save_detail'),
        answers: [
          { value: null, act: 'dialog-cancel', label: t('queue_shelf_return') },
          { value: 'discard', act: 'dialog-discard', label: t('queue_shelf_discard'), danger: true },
          { value: 'save', act: 'dialog-confirm', label: t('shelves_save'), off: !canSave() },
        ],
      }).then((answer) => { if (!el.isConnected) return; if (answer === 'save') save(); else if (answer === 'discard') close(); });
      return true;
    }
    onTap(ui.back, () => { if (!leave()) close(); });
    const at = opts.scroll ?? 0;
    opts.scroll = 0;
    go(opts.section, at);
    if (at) requestAnimationFrame(() => { ui.scroll.scrollTop = at; });
    const offs = [lib.subscribe(paint), organizer.subscribe(paint), settings.onSettings?.(paint) ?? (() => {})];
    return { dismiss: leave, unmount() { for (const off of offs) off(); } };
  },
});
