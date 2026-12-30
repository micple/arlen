/**
 * Android's own folder chooser, simplified. Not a part of Arlen, so it does not look like it:
 * the system's font, neutral greys, no accent of the visitor's choosing.
 *
 *   phone.show('picker', { onChoose(folder), onBack() })
 * Without onChoose (nor setFolderChosen(phone, fn), one answer for a whole phone) the folder goes to the import window, as in the app.
 * onBack: where it was opened; the empty library, or the library, unless given.
 *
 *   addOwnBooks(phone, { onBack })   "add my own audiobooks" from any screen: the demonstration first while nothing
 *                                    was ever imported on this phone, later this chooser at once, then the import window
 *   openFreeBooks(phone, { start, shelfId })   the catalogue of free audiobooks; start: the four picks of a first run
 */
import './start.strings.js';
import { prefs } from '../../site/prefs.js';
import { folderLang } from '../library/folders.js';
import { libraryFor } from '../library/store.js';
import { announce, appTIn, icon, onTap, registerScreen, render, setText } from '../index.js';
import { styles } from '../styles.js';

await styles('start');

export function addOwnBooks(phone, { onBack } = {}) {
  phone.navigate(libraryFor(phone).state.imported ? 'picker' : 'folder-demo', { onBack });
}

export async function openFreeBooks(phone, args = {}) {
  const catalog = await import('../catalog/hooks.js').catch(() => null);
  if (catalog) catalog.openCatalog(phone, args); else phone.navigate('catalog', args);
}

/** A tidy phone. Folder names are the ones on the storage itself, which Android does not translate. The folders with audiobooks come from the phone's library. */
const STORAGE = {
  Documents: {},
  Download: { blocked: true },
  Movies: {},
  Music: {},
  Pictures: { folders: ['Screenshots'] },
};
const chosen = new WeakMap();
export const setFolderChosen = (phone, fn) => chosen.set(phone, fn);

registerScreen('picker', {
  mount(el, phone, opts) {
    // The system speaks the phone's language, whatever language Arlen itself is set to.
    const { siteLang } = prefs.get();
    const t = (key, ...args) => appTIn(siteLang, key, ...args);
    el.lang = siteLang;
    const { tree } = libraryFor(phone, opts);
    const leave = opts.onBack ?? (() => phone.show('empty'));
    const path = (opts.path ??= []); // the folders one inside another, down to the one on screen
    let folder = path.at(-1) ?? null;
    const ui = render(el, `
<div class="sys">
  <div class="sys-bar"><button type="button" class="sys-round" data-act="picker-back" data-ref="back" aria-label="${t('account_back')}">${icon('back', 22)}</button><p data-ref="title"></p></div>
  <p class="sys-path" data-ref="path"></p>
  <div class="sys-list" data-scroll data-ref="list"></div>
  <div class="sys-foot" data-ref="foot"></div>
</div>
<div class="sys-ask" data-ref="ask" role="alertdialog" aria-modal="true" hidden><div><p data-ref="question" id="sys-q"></p><p data-ref="detail"></p>
  <div><button type="button" class="sys-text" data-act="picker-cancel" data-ref="no">${t('sys_cancel')}</button><button type="button" class="sys-text" data-act="picker-allow" data-ref="yes">${t('sys_allow')}</button></div></div></div>`);
    const page = el.firstElementChild;
    /** Goes into a folder, or out of it. The row that had the focus is gone afterwards, so it moves on. */
    function enter(name) {
      const had = !phone.scripting && el.contains(document.activeElement);
      if (name) path.push(name); else path.pop();
      folder = path.at(-1) ?? null;
      draw();
      announce({ text: folder ?? t('sys_storage'), lang: folder ? folderLang(folder) : siteLang }); // the focus goes to a button that does not say where we are
      if (had) (ui.foot.querySelector('button') ?? ui.back).focus({ preventScroll: true });
    }

    function draw() {
      const here = path.length > 1 && !tree.has(folder) ? {} : tree.get(folder) ?? STORAGE[folder] ?? {};
      setText(ui.title, folder ?? t('sys_storage'));
      setText(ui.path, folder ? [t('sys_storage'), ...path].join('  ›  ') : '');
      ui.path.hidden = !folder;
      const list = ui.list.cloneNode(false); // another folder is another list, not the same one moved
      ui.list.replaceWith(list);
      ui.list = list;
      const names = folder ? here.folders ?? [] : [...new Set([...Object.keys(STORAGE), ...[...tree].filter(([, x]) => !x.parent).map(([name]) => name), ...(opts.folders ?? [])])].sort();
      for (const name of names) {
        const row = document.createElement('button');
        row.className = 'sys-row';
        row.innerHTML = `${icon('folder', 24)}<span></span>`;
        row.lastElementChild.textContent = name;
        row.lastElementChild.lang = folderLang(name);
        row.type = 'button';
        row.dataset.act = `folder-${name.toLowerCase()}`;
        onTap(row, () => enter(name));
        ui.list.append(row);
      }
      // Files are there to be seen, not chosen: Android shows them pale.
      for (const [name, lang] of here.files ?? []) {
        const row = document.createElement('div');
        row.className = 'sys-row is-file';
        row.innerHTML = '<i aria-hidden="true">♪</i><span></span>';
        setText(row.lastElementChild, name);
        row.lastElementChild.lang = lang;
        ui.list.append(row);
      }
      if (!names.length && !here.files?.length) ui.list.innerHTML = `<p class="sys-none">${t('sys_no_items')}</p>`;
      ui.foot.hidden = !folder;
      ui.foot.innerHTML = !folder ? '' : here.blocked
        ? `<p class="sys-blocked"><b>${t('sys_cannot_use')}</b>${t('sys_cannot_use_detail')}</p>`
        : `<button type="button" class="sys-use" data-act="use-folder">${t('sys_use_folder')}</button>`;
      const use = ui.foot.querySelector('button');
      if (use) onTap(use, () => ask(true));
    }
    function ask(on) {
      setText(ui.question, t('sys_allow_title', folder));
      setText(ui.detail, t('sys_allow_detail', folder));
      ui.ask.setAttribute('aria-label', ui.question.textContent);
      ui.ask.hidden = !on;
      page.inert = on;
      if (!phone.scripting) (on ? ui.yes : ui.foot.querySelector('button'))?.focus({ preventScroll: true });
    }
    function back() {
      if (!ui.ask.hidden) ask(false);
      else if (folder) enter(null); else leave();
      return true;
    }
    onTap(ui.back, back);
    onTap(ui.no, () => ask(false));
    onTap(ui.yes, () => (opts.onChoose ?? chosen.get(phone) ?? ((name) => phone.show('import', { folder: name, onBack: leave })))(folder));
    el.addEventListener('keydown', (event) => {
      if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); back(); }
    });
    draw();
    const off = prefs.subscribe((now) => { if (now.siteLang !== siteLang) phone.show('picker', { ...opts, force: true }); });
    return { back, unmount: off };
  },
});
