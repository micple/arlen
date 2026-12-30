/**
 * "New shelf" (K/ui/ShelvesUi.kt, ShelfCreatorSheet): its folders, then its name, type and colour.
 *   phone.openSheet('new-shelf', {})
 * The editor of a shelf that is there: shelf-editor.js, which the sheet 'edit-shelf' loads by itself.
 */
import { onTap, registerSheet, render, setAttr, setDisabled, setText } from '../index.js';
import { chooseFolder, leavingCard, shelfFields } from './organize.parts.js';
import { folderLang } from './folders.js';
import { cleanName, libraryFor } from './store.js';

registerSheet('new-shelf', {
  className: 'ap-fixed org-form',
  label: (phone) => phone.t('shelves_name_title'),
  /** opts.draft survives a trip to Android's folder chooser and a change of language. */
  mount(el, phone, opts) {
    const { t } = phone;
    const lib = libraryFor(phone, opts);
    const draft = (opts.draft ??= { step: 1, folders: [], name: '', touched: false, kind: 'books', color: lib.freeColor(), wrong: null });
    el.innerHTML = '<div class="org-body" data-scroll></div>';
    const box = el.firstElementChild;
    let paint = () => {};
    const close = () => phone.closeSheet('new-shelf');
    const go = (step) => { draft.step = step; draft.wrong = null; draw(); };

    function folders() {
      const chosen = draft.folders.length;
      const ui = render(box, `<p class="org-mono">${t('shelves_new_step', 1)}</p>
<p class="org-title ap-serif">${t('shelves_pick_folders')}</p>
<p class="org-wrong" role="alert">${draft.wrong ? t(draft.wrong) : ''}</p>
<p class="org-help">${t('shelves_folder_help')}</p>
<div data-ref="leaving"></div><div data-ref="list"></div>
<button type="button" class="ap-btn ap-outlined org-wide" data-act="creator-add-folder" data-ref="add">${t(chosen ? 'shelves_add_another_folder' : 'shelves_choose_folder')}</button>
<button type="button" class="ap-btn ${chosen ? 'ap-filled' : 'ap-text-btn'} org-wide org-next" data-act="${chosen ? 'creator-continue' : 'creator-skip'}" data-ref="next">${chosen ? `${t('start_next')} (${chosen})` : t('shelves_skip_folders')}</button>
<button type="button" class="ap-btn ap-text-btn org-wide" data-act="creator-cancel" data-ref="cancel">${t('action_cancel')}</button>`);
      for (const folder of draft.folders) {
        const row = document.createElement('div');
        row.className = 'org-folder org-draft';
        const r = render(row, `<span><span class="ap-serif" data-ref="name" lang="${folderLang(folder)}"></span><span class="ap-ellipsis" dir="ltr" lang="${folderLang(folder)}" data-ref="where"></span><span class="org-known" data-ref="known">${t('shelves_already_scanned')}</span></span><button type="button" class="ap-btn ap-text-btn" data-act="creator-remove" data-ref="remove">${t('action_remove')}</button>`);
        setText(r.name, folder);
        setText(r.where, lib.pathOf(folder));
        r.known.hidden = !lib.foldersOf('all').some((x) => x.name === folder);
        setAttr(r.remove, 'aria-label', `${t('action_remove')}: ${folder}`);
        onTap(r.remove, () => { draft.folders = draft.folders.filter((name) => name !== folder); nameIt(); go(1); });
        ui.list.append(row);
      }
      const leaving = leavingCard(ui.leaving, phone, lib);
      paint = () => setDisabled(ui.add, leaving());
      onTap(ui.add, () => chooseFolder(phone, {
        chosen(folder) { if (!draft.folders.includes(folder)) draft.folders = [...draft.folders, folder]; nameIt(); },
        after(wrong) { draft.wrong = wrong; phone.openSheet('new-shelf', opts); },
      }));
      onTap(ui.next, () => go(2));
      onTap(ui.cancel, close);
    }
    /** Until the visitor writes a name, the shelf is called like its first folder. */
    function nameIt() { if (!draft.touched && draft.folders.length) draft.name = cleanName(draft.folders[0]); }

    function name() {
      const chosen = draft.folders.length;
      const ui = render(box, `<p class="org-mono">${t('shelves_new_step', 2)}</p>
<p class="org-title ap-serif">${t('shelves_name_title')}</p>
${chosen ? `<p class="org-count">${t('shelves_folder_selected', chosen)}</p>` : ''}
<div class="org-fields" data-ref="fields"></div>
<div class="org-pair"><button type="button" class="ap-btn ap-outlined" data-act="creator-back" data-ref="back">${t('account_back')}</button>
<button type="button" class="ap-btn ap-filled" data-act="create-shelf" data-ref="create">${t(chosen ? 'shelves_create_scan' : 'shelves_create')}</button></div>`);
      const create = () => {
        close();
        lib.createShelf({ name: cleanName(draft.name), kind: draft.kind, color: draft.color, folders: draft.folders });
        if (phone.screen !== 'library') phone.show('library');
      };
      shelfFields(ui.fields, phone, lib, draft, { label: 'shelves_name', changed: (ok) => setDisabled(ui.create, !ok), submit: create });
      paint = () => {};
      onTap(ui.back, () => go(1));
      onTap(ui.create, create);
    }

    function draw() {
      box.scrollTop = 0;
      if (draft.step === 1) folders(); else name();
      paint();
    }
    draw();
    const off = lib.subscribe(() => paint());
    return {
      dismiss() { if (draft.step === 1) return false; go(1); return true; }, // Back, Escape and the scrim: from the second step to the first
      unmount() { off(); },
    };
  },
});
