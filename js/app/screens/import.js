/**
 * "How would you like to organize your books?" (CollectionImportSheet.kt): what becomes of a folder that was just chosen.
 *   phone.show('import', { folder, onBack, organize })
 *   folder     its name on the phone's storage
 *   onBack()   the window is left without importing: where it was opened. The library, or the empty one, unless given
 *   organize   true: opened to divide a folder of the library ("Create shelves from subfolders")
 * After the import it shows the library, which knows what to say about it (lib.importInfo()).
 */
import './start.strings.js';
import { announce, icon, onTap, registerScreen, render, setAttr, setDisabled, setText } from '../index.js';
import { styles } from '../styles.js';
import { radioGroup } from '../library/parts.js';
import { libraryFor, ORGANIZER_NAME_MAX, shelfName } from '../library/store.js';
import { coverNote, paintNotes } from './start.parts.js';

await styles('start');
const READ_MS = 600; // a real folder takes longer; long enough to be seen

registerScreen('import', {
  mount(el, phone, opts) {
    const { t } = phone;
    const lib = libraryFor(phone, opts);
    opts.folder ??= lib.storage[0];
    const leave = () => { (opts.onBack ?? (() => phone.show('empty')))(); return true; };
    const speak = (text) => announce({ text, lang: phone.el.lang });
    /** Names of folders are as they are on the storage; "Other recordings" is the app's own word. */
    const folderName = (node, name) => { setText(node, name); setAttr(node, 'lang', lib.tree.has(name) ? 'en' : null); };
    const ui = render(el, `
<div class="sg sg-import">
  <div class="sg-top"><button type="button" class="ap-btn ap-circle ap-plain" data-act="import-back" data-ref="back" aria-label="${t('onboarding_back')}">${icon('back', 20)}</button><p class="ap-ellipsis" data-ref="folder"></p></div>
  <div class="sg-import-body" data-ref="body"></div>
</div>`);
    folderName(ui.folder, opts.folder);
    onTap(ui.back, leave);

    let shown = null; // 'reading' | 'waiting' | 'nothing' | 'choice'
    let timer = 0;
    function draw() {
      const begin = () => lib.startImport(opts.folder, t('import_others'), { organize: opts.organize });
      if (shown === 'waiting' && !opts.choices.waiting) opts.choices = begin(); // the library is another one now
      const imp = opts.read ? (opts.choices ??= begin()) : null;
      const next = !imp ? 'reading' : imp.waiting ? 'waiting' : imp.empty ? 'nothing' : 'choice';
      if (next === shown) return;
      shown = next;
      ({ reading, waiting, nothing, choice })[next](imp);
    }

    /* ---------- before there is something to choose ---------- */

    const CANCEL = `<button type="button" class="ap-btn ap-text-btn" data-act="import-cancel" data-ref="cancel">${t('action_cancel')}</button>`;
    function message(html) {
      const parts = render(ui.body, `<div class="sg-scroll sg-message" data-scroll>${html}${CANCEL}</div>`);
      onTap(parts.cancel, leave);
      return parts;
    }
    function reading() {
      message(`<span class="ap-spinner sg-spinner" style="--size:40px"></span><p role="status">${t('root_scanning_folder')}</p>`);
      timer = setTimeout(() => { opts.read = true; draw(); }, READ_MS);
    }
    function waiting(imp) {
      const parts = message(`<div class="sg-leaving"><p><b data-ref="what"></b><span>${t('source_undo_detail')}</span></p><button type="button" class="ap-btn ap-outlined" data-act="undo-remove-folder" data-ref="undo">${t('action_undo')}</button></div><p class="ap-hint">${t('history_disconnect_pending')}</p>`);
      setText(parts.what, t('history_disconnecting', imp.waiting.name));
      onTap(parts.undo, () => lib.undoRemoveFolder());
    }
    function nothing() {
      const again = () => phone.show('import', opts);
      const parts = message(`<span class="sg-message-icon">${icon('folder', 38)}</span><p class="ap-t-headline-medium">${t('ux_scanui_none')}</p><p class="ap-hint">${t('ux_scanui_none_hint')}</p>
<button type="button" class="ap-btn ap-wide is-tall is-primary" data-act="import-again" data-ref="other">${t('root_try_another_folder')}</button><button type="button" class="ap-btn ap-text-btn" data-act="import-replay" data-ref="replay">${t('ux_scanui_replay')}</button>`);
      onTap(parts.other, () => phone.show('picker', { onBack: again, onChoose: (folder) => phone.show('import', { folder, onBack: opts.onBack }) }));
      onTap(parts.replay, () => phone.show('folder-demo', { onBack: again }));
      speak(t('ux_scanui_none'));
    }

    /* ---------- the choice ---------- */

    function choice(imp) {
      const card = (many) => `<button type="button" class="sg-card" data-act="import-${many ? 'many' : 'one'}" data-ref="${many ? 'many' : 'one'}"><i class="sg-card-art${many ? ' is-many' : ''}"></i><i class="ap-ring"></i><span>${t(many ? 'ux_import_separate' : 'ux_import_one')}</span></button>`;
      const parts = render(ui.body, `<div class="sg-scroll sg-choice" data-scroll>
  <p class="ap-t-headline-medium">${t(imp.title)}</p>
  ${imp.hasChoice ? `<div class="sg-cards" data-ref="cards">${card(true)}${card(false)}</div>` : ''}
  <div><p class="ap-hint" data-ref="hint"></p><p class="sg-later" data-ref="later">${t('preview_count_after')}</p>
    <div data-ref="known" hidden><p class="ap-hint">${t('start_known')}</p><button type="button" class="ap-btn ap-text-btn" data-act="import-open-shelf" data-ref="open"></button></div>
    <div class="sg-count" data-ref="counts"><p class="ap-t-label-large" data-ref="count"></p><button type="button" class="ap-btn ap-text-btn" data-act="import-all" data-ref="all"></button></div>
    <p class="sg-skipped" data-ref="skipped">${t('preview_excluded')}</p></div>
  <div class="sg-rows" data-ref="rows"></div>
</div>
<div class="sg-foot"><p class="ap-hint is-error" role="alert" data-ref="error"></p>${coverNote(t)}<button type="button" class="ap-btn ap-wide is-tall is-primary" data-act="import-confirm" data-ref="confirm"></button></div>`);
      paintNotes(ui.body, t);
      let mark = () => {};
      let drawn = null; // the way of putting the books that the rows on screen belong to
      const rows = new Map(); // folder → what writes its row again

      function makeRow({ name }) {
        const box = document.createElement('div');
        box.className = 'sg-row';
        const tag = imp.separate ? 'button' : 'div';
        const row = render(box, `<${tag} class="sg-pick"${imp.separate ? ' type="button" role="checkbox" data-act="import-folder"' : ''} data-ref="pick">${imp.separate ? '<i class="ap-box"></i>' : ''}<span><span data-ref="name"></span><small data-ref="note"></small><span class="sg-to" data-ref="to">${icon('books', 16)}<span data-ref="shelf"></span></span></span></${tag}>
<button type="button" class="ap-btn ap-circle ap-plain" data-act="import-edit" data-ref="edit">${icon('edit', 20)}</button>`);
        folderName(row.name, name);
        setAttr(row.edit, 'aria-label', `${t('shelves_name')} · ${name}`);
        onTap(row.edit, () => rename(name));
        if (imp.separate) onTap(row.pick, () => { imp.toggle(name); refresh(); });
        rows.set(name, (now) => {
          if (imp.separate) { setAttr(row.pick, 'aria-checked', String(now.picked)); setDisabled(row.pick, now.blocked); }
          const note = now.blocked ? t('import_overlap') : now.known ? t('import_known') : now.subfolders ? `${t('ux_folders')} · ${now.subfolders}` : '';
          setText(row.note, note);
          row.note.hidden = !note;
          row.to.hidden = !now.renamed || now.blocked;
          setText(row.shelf, now.target.name);
          row.edit.hidden = !now.editable;
        });
        return box;
      }
      function refresh() {
        const list = imp.rows();
        if (drawn !== imp.separate) {
          drawn = imp.separate;
          rows.clear();
          parts.rows.replaceChildren(...list.map(makeRow));
        }
        for (const row of list) rows.get(row.name)(row);
        mark(imp.separate ? parts.many : parts.one);
        parts.hint.hidden = !imp.hint;
        setText(parts.hint, imp.hint ? t(imp.hint) : '');
        parts.later.hidden = !imp.countLater;
        const shelf = imp.knownShelf;
        parts.known.hidden = !shelf;
        if (shelf) setText(parts.open, `${t('start_open')} · ${shelfName(phone, shelf)}`);
        const ticks = imp.separate && imp.canSeparate;
        parts.counts.hidden = !ticks;
        parts.skipped.hidden = !ticks || imp.all;
        setText(parts.count, t('shelves_folder_selected', imp.count));
        setText(parts.all, t(imp.all ? 'import_none' : 'import_all'));
        setText(parts.confirm, t(...imp.button));
        setDisabled(parts.confirm, !imp.count);
        setText(parts.error, '');
      }

      /** The pencil: another name for the new shelf, or one of the shelves that are there. */
      async function rename(name) {
        const { target } = imp.rows().find((x) => x.name === name);
        const asked = phone.form({
          title: name, confirmLabel: t('profile_save'),
          fields: [{ name: 'name', label: t('shelves_name'), value: target.name, max: ORGANIZER_NAME_MAX, required: true }],
          check(values) { const why = imp.rename(name, values.name); return why ? { field: 'name', text: t(...why) } : null; },
        });
        const box = [...phone.el.querySelectorAll('.ap-dialog.is-form')].at(-1);
        folderName(box.firstElementChild, name);
        const input = box.querySelector('input');
        input.addEventListener('input', () => { // the app says it while the name is being written
          if (!input.value.trim() || !imp.nameTaken(name, input.value)) return;
          setText(box.querySelector('.ap-dialog-error'), t('message_shelf_exists', input.value.trim()));
          setAttr(input, 'aria-invalid', 'true');
          setDisabled(box.querySelector('[data-act="dialog-confirm"]'), true);
        });
        const there = imp.destinations(target.name);
        if (there.length) {
          const list = document.createElement('div');
          list.className = 'sg-into';
          list.innerHTML = `<p class="ap-hint">${t('shelves_choose')}</p>`;
          for (const shelf of there) {
            const button = Object.assign(document.createElement('button'), { type: 'button', className: 'ap-btn ap-outlined', textContent: shelfName(phone, shelf) });
            button.dataset.act = 'import-into';
            onTap(button, () => { imp.pointAt(name, shelf.id); box.querySelector('[data-act="dialog-cancel"]').click(); });
            list.append(button);
          }
          box.querySelector('.ap-dialog-body').append(list);
        }
        await asked;
        if (el.isConnected && shown === 'choice') refresh();
      }

      if (parts.cards) {
        mark = radioGroup(parts.cards, t(imp.title));
        setDisabled(parts.many, !imp.canSeparate);
        setDisabled(parts.one, !imp.canCombine);
        onTap(parts.many, () => { imp.setSeparate(true); refresh(); });
        onTap(parts.one, () => { imp.setSeparate(false); refresh(); });
      }
      onTap(parts.all, () => { imp.toggleAll(); refresh(); if (!imp.all) speak(t('preview_excluded')); });
      onTap(parts.open, () => { imp.openKnown(); phone.show('library'); });
      onTap(parts.confirm, () => {
        const why = imp.confirm();
        if (why) setText(parts.error, t(...why)); else phone.show('library');
      });
      refresh();
    }

    draw();
    const off = lib.subscribe(() => { if (el.isConnected && phone.screen === 'import') draw(); });
    return { back: leave, unmount() { clearTimeout(timer); off(); } };
  },
});
