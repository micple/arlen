/** The shelf switcher (ShelfSwitcherSheet, ShelvesUi.kt; docs/spec2/1-library.md 1.12). It has no handle and cannot be dragged. */
import '../library/strings.js';
import { engine, icon, onTap, registerSheet, render, setAttr, setDisabled, setText } from '../index.js';
import { prefs } from '../../site/prefs.js';
import { follow } from '../library/parts.js';
import { DOWNLOADS, libraryFor, shelfName, shelfSymbol, shelfTint } from '../library/store.js';

const MANY = 6; // from more shelves on there is a field to find one by its name
const plain = (text) => text.trim().toLowerCase();

registerSheet('shelf-switcher', {
  className: 'ap-fixed lib-switcher',
  label: (phone) => phone.t('shelves_title'),
  mount(el, phone, opts) {
    const { t } = phone;
    const lib = libraryFor(phone, opts);
    const ui = render(el, `
<div class="lib-sheet-head"><p class="lib-switcher-eyebrow">${t('shelves_eyebrow')}</p><button type="button" class="ap-btn ap-circle ap-plain" data-act="close-shelves" data-ref="close" aria-label="${t('action_close')}">${icon('close', 20)}</button></div>
<div class="ap-scroll lib-switcher-list" data-scroll data-ref="scroll">
  <div class="ap-field lib-shelf-find" data-ref="find" hidden><input type="text" autocomplete="off" autocapitalize="off" spellcheck="false" maxlength="60" data-act="shelf-find" data-ref="field" aria-label="${t('library_find')} · ${t('shelves_title')}"><label>${t('library_find')} · ${t('shelves_title')}</label>
    <button type="button" class="ap-btn ap-circle ap-plain" data-act="shelf-find-clear" data-ref="wipe" aria-label="${t('action_clear')}" hidden>${icon('close', 20)}</button></div>
  <p class="lib-shelf-none" data-ref="none" hidden>${t('preview_no_shelves')}</p>
  <div class="lib-tip-place" data-tip-place="shelves" data-ref="tips"></div>
  <div class="lib-shelf-rows" data-ref="rows"></div>
  <p class="lib-switcher-note">${t('shelves_shared_folder_detail')}</p>
</div>
<div class="lib-switcher-foot">
  <button type="button" class="ap-btn ap-filled ap-with-icon" data-act="add-books" data-ref="add">${icon('plus', 18)}${t('start_add')}</button>
  <button type="button" class="ap-btn ap-outlined ap-with-icon" data-act="new-shelf" data-ref="create">${icon('plus', 18)}${t('shelves_create')}</button>
</div>`);
    const close = () => phone.closeSheet('shelf-switcher');
    /** Another sheet in place of this one. */
    const instead = (name, args) => { leaving = true; close(); phone.openSheet(name, args); };
    onTap(ui.close, close);
    onTap(ui.create, () => instead('new-shelf', {}));
    onTap(ui.add, () => { const shelf = lib.activeShelf(engine.state); instead('add-books', { shelfId: shelf.system ? null : shelf.id }); });
    ui.field.addEventListener('input', () => { ui.scroll.scrollTop = 0; refresh(); });
    onTap(ui.wipe, () => { ui.field.value = ''; refresh(); if (!phone.scripting) ui.field.focus({ preventScroll: true }); });

    let hooks = null; // the catalogue's: its queue stands behind "Downloads"
    const catalogue = import('../catalog/hooks.js').catch(() => null);
    catalogue.then((found) => { hooks = found; if (el.isConnected) refresh(); });

    let leaving = false; // the rows keep their places while the sheet goes down
    const rows = new Map();
    function makeRow(shelf) {
      const row = document.createElement('div');
      row.className = 'lib-shelf-row';
      const r = render(row, `<button type="button" class="ap-btn lib-shelf" data-act="shelf-${shelf.id}" data-ref="pick"><span class="lib-monogram" aria-hidden="true" data-ref="symbol"></span><span class="lib-shelf-text"><span class="ap-serif" data-ref="name"></span><span class="lib-shelf-summary" data-ref="summary"></span><span class="lib-switcher-eyebrow is-accent" data-ref="current">${t('shelves_current')}</span><span class="lib-switcher-eyebrow is-error" data-ref="going">${t('shelves_removing')}</span></span></button>
${shelf.system ? '' : `<button type="button" class="ap-btn ap-circle" data-act="edit-${shelf.id}" data-ref="edit">${icon('edit', 20)}</button>`}`);
      onTap(r.pick, async () => {
        leaving = true;
        close();
        if (shelf.id === DOWNLOADS) {
          const found = await catalogue;
          if (found?.openDownloads) { found.openDownloads(phone); return; }
        }
        lib.selectShelf(shelf.id);
        // From Settings or Folders too, the chosen shelf is what the listener wants to see (AppRoot.kt, showSelectedShelf).
        if (phone.screen !== 'library' && phone.screen !== 'empty') phone.show('library');
      });
      if (r.edit) onTap(r.edit, () => { leaving = true; lib.selectShelf(shelf.id); instead('edit-shelf', { edit: shelf.id }); });
      return { el: row, ...r };
    }
    const fits = () => setAttr(ui.scroll, 'data-fits', ui.scroll.scrollHeight <= ui.scroll.clientHeight + 1);
    const observer = new ResizeObserver(fits);
    observer.observe(ui.scroll);

    function refresh() {
      if (leaving) return;
      const now = lib.activeShelf(engine.state).id;
      const all = lib.allShelves(engine.state);
      const queue = hooks?.downloadsState?.(phone);
      // Jobs are not books yet: "Downloads" is there from the first one on.
      if (queue?.any && !all.some((shelf) => shelf.id === DOWNLOADS)) all.splice(2, 0, { id: DOWNLOADS, system: true, nameKey: 'catalog_downloaded', color: 2, tint: '#387D70', kind: 'books', bookIds: [] });
      const words = plain(ui.field.value);
      const list = words ? all.filter((shelf) => plain(shelfName(phone, shelf)).includes(words)) : all;
      ui.find.hidden = all.length <= MANY && !words;
      ui.wipe.hidden = !ui.field.value;
      ui.none.hidden = list.length > 0;
      ui.tips.hidden = Boolean(words);
      for (const [id, row] of rows) if (!list.some((shelf) => shelf.id === id)) { row.el.remove(); rows.delete(id); }
      list.forEach((shelf, i) => {
        let row = rows.get(shelf.id);
        if (!row) { row = makeRow(shelf); rows.set(shelf.id, row); }
        if (ui.rows.children[i] !== row.el) ui.rows.insertBefore(row.el, ui.rows.children[i] ?? null);
        const name = shelfName(phone, shelf);
        const going = lib.state.removing?.id === shelf.id;
        row.going.hidden = !going;
        setDisabled(row.pick, going);
        if (row.edit) setDisabled(row.edit, going);
        const look = `${shelfTint(shelf)}|${shelfSymbol(shelf)}`;
        if (row.look !== look) {
          row.look = look;
          row.symbol.style.background = shelfTint(shelf);
          row.symbol.style.color = shelf.id === DOWNLOADS ? '#FFFFFF' : '#000000';
          row.symbol.innerHTML = icon(shelfSymbol(shelf), 22);
        }
        setText(row.name, name);
        setAttr(row.name, 'lang', shelf.nameKey ? null : prefs.get().siteLang);
        const waiting = shelf.id === DOWNLOADS ? Number(queue?.waiting ?? 0) + Number(queue?.active ?? 0) : 0;
        setText(row.summary, [t('shelves_book_count', shelf.bookIds.length), waiting > 0 && t('ux_get_pending', waiting)].filter(Boolean).join(' · '));
        setAttr(row.pick, 'aria-current', shelf.id === now ? 'true' : null);
        row.current.hidden = shelf.id !== now;
        if (row.edit) setAttr(row.edit, 'aria-label', `${t('shelves_edit')} · ${name}`);
      });
      fits();
    }
    const off = follow(lib, refresh);
    return { update: refresh, unmount() { off(); observer.disconnect(); } };
  },
});
