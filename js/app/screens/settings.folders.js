/**
 * "Folders & scanning" (K/ui/SourcesScreen.kt): the folders of the shelf that is open, each on a folded card with its own switch
 * for the automatic check. Folders come and go in js/app/library/store.js; the sizes are examples.
 * phone.show('sources', { from })   from: 'settings' (unless told), 'profile', 'library' …, where Back leads
 */
import '../library/strings.js';
import { engine, icon, langTag, messageLine, onTap, registerScreen, render, setAttr, setDisabled, setText } from '../index.js';
import { folderLang } from '../library/folders.js';
import { libraryFor } from '../library/store.js';
import { styles } from '../styles.js';
import { esc, folderWatch, onSettings, SETTINGS } from './settings.js';

await styles('folders');

const ROOT = '/storage/emulated/0/';
const BYTES = 8000; // a second of speech at 64 kbit/s
const checkedAt = new Date();
const ERRORS = ['history_disconnect_pending', 'import_overlap'];

registerScreen('sources', {
  mount(el, phone, opts = {}) {
    const { t, lang } = phone;
    const tag = langTag(lang);
    const lib = libraryFor(phone);
    const scanOnOpen = SETTINGS.find((s) => s.id === 'scan');
    const size = (bytes) => {
      const big = bytes >= 1e9;
      return new Intl.NumberFormat(tag, { style: 'unit', unit: big ? 'gigabyte' : 'megabyte', unitDisplay: 'short', maximumFractionDigits: big ? 2 : 0 }).format(bytes / (big ? 1e9 : 1e6));
    };
    const moment = new Intl.DateTimeFormat(tag, { dateStyle: 'medium', timeStyle: 'short' }).format(checkedAt);
    const back = () => { phone.show(opts.from ?? 'settings'); return true; };
    opts.open ??= []; // the unfolded folders; they stay so when the screen is drawn in another language
    const open = new Set(opts.open);

    el.innerHTML = '<div class="sf-page"><div></div></div>';
    const page = el.firstElementChild;
    const host = page.firstElementChild;
    host.style.display = 'contents';
    const message = messageLine(phone);
    page.append(message.el);

    let folders = [];
    let cards = [];
    let ui = {};
    let drawn = '';
    let said = null;
    /** The list as it is now. The place in it and the focus stay. */
    function build(shelf) {
      const books = new Map(engine.state.books.map((b) => [b.id, b]));
      const { leaving, pending } = lib.state;
      folders = lib.foldersOf(shelf.id).map((f) => {
        const ids = f.bookIds.filter((id) => !pending.includes(id));
        return { name: f.name, count: ids.length, bytes: ids.reduce((sum, id) => sum + books.get(id).duration * BYTES, 0) };
      });
      for (const name of open) if (!folders.some((f) => f.name === name)) open.delete(name);
      const total = (key) => folders.reduce((sum, f) => sum + f[key], 0);
      const byHand = !shelf.system && Object.keys(shelf.picks ?? {}).length > 0;
      const count = t('shelves_folder_count', folders.length);
      const top = ui.scroll?.scrollTop ?? 0;
      const had = host.contains(document.activeElement) ? document.activeElement : null;
      const { act } = had?.dataset ?? {};
      const at = had?.closest('[data-folder]')?.dataset.folder;
      const button = (name, key, extra = '') => `<button type="button" class="ap-btn ap-text-btn ${extra}" data-act="${name}">${esc(t(key))}</button>`;
      const card = (f, i) => {
        const on = open.has(f.name);
        return `<div class="se-card sf-folder" data-folder="${esc(f.name)}" role="group" aria-labelledby="sf-name-${i}">
<button type="button" class="sf-fold" data-act="unfold-folder" aria-expanded="${on}"><span><span class="ap-t-title-medium" id="sf-name-${i}" lang="${folderLang(f.name)}">${esc(f.name)}</span><span class="sf-count" data-count></span><span class="sf-path ap-clamp-2" dir="ltr">${esc(ROOT + lib.pathOf(f.name).replaceAll(' › ', '/'))}</span></span>${icon('chevron-right', 24)}</button>
<p class="sf-busy" data-busy hidden><b></b><span></span></p>
${on ? `<div class="sf-more"><p>${esc(t('sources_local_files', size(f.bytes)))}</p><p>${esc(t('sources_last_sync', moment))}</p><p class="sf-result" data-result></p>
${leaving ? '' : `<p class="se-off" data-off hidden>${esc(t('sources_summary', t('scan_on_open'), t('audio_status_off')))}</p>
<button type="button" class="ap-switch-row is-simple" role="switch" data-act="watch-folder" aria-describedby="sf-name-${i}"><span>${esc(t('scan_folder_auto'))}<span data-detail>${esc(t('scan_folder_auto_detail'))}</span></span><i class="ap-switch"></i></button>
<div data-idle>${button('scan-folder', 'source_rescan')}${button('reread-folder', 'scan_full_read')}</div>${button('remove-folder', 'history_disconnect', 'is-danger sf-away')}`}</div>` : ''}</div>`;
      };
      ui = render(host, `<div class="se-scroll" data-scroll data-ref="scroll">
<div class="se-head"><button type="button" class="ap-btn ap-circle" data-act="close-sources" data-ref="close" aria-label="${esc(t('account_back'))}">${icon('back', 20)}</button><p class="ap-t-headline-medium">${esc(t('sources_title'))}</p></div>
${leaving ? `<div class="se-card sf-leaving"><div><b>${esc(t('history_disconnecting', leaving.name))}</b><p>${esc(t('source_undo_detail'))}</p></div><button type="button" class="ap-btn ap-outlined" data-act="undo-remove-folder" data-ref="undo">${esc(t('action_undo'))}</button></div>` : ''}
<div class="se-card sf-sum"><b data-ref="sum">${esc(byHand && !folders.length ? count : t('sources_summary', t('book_count', total('count')), count))}</b>
${byHand ? `<p class="sf-here">${esc(t('shelves_count_summary', t('catalog_on_shelf'), t('book_count', shelf.bookIds.length)))}</p>` : ''}
<div class="sf-buttons"><button type="button" class="ap-btn ap-filled" data-act="scan-all" data-ref="all"></button><button type="button" class="ap-btn ap-outlined ap-with-icon" data-act="add-folder" data-ref="add">${icon('plus', 18)}${esc(t('shelves_add_folder_action'))}</button></div></div>
<button type="button" class="ap-btn ap-text-btn ap-with-icon sf-shelf" data-act="folders-shelf" data-ref="shelf">${icon(shelf.system ? 'books' : 'edit', 18)}${esc(t(shelf.system ? 'shelves_choose' : 'sources_edit_shelf'))}</button>
${folders.length ? folders.map(card).join('') : `<div class="se-card sf-none">${esc(t('sources_empty'))}</div>`}
<div class="se-card is-plain" role="group" aria-labelledby="sf-scan"><p class="ap-t-title-medium" id="sf-scan">${esc(t('scan_settings'))}</p><button type="button" class="ap-switch-row is-simple" role="switch" data-act="set-scan" data-ref="scan"><span>${esc(t('scan_on_open'))}</span><i class="ap-switch"></i></button><p class="se-small">${esc(t('scan_auto_detail'))}</p></div>
${folders.length ? `<div class="sf-sizes"><p>${esc(t('sources_local_files', size(total('bytes'))))}</p><p>${esc(t('sources_last_sync', moment))}</p></div>` : ''}
<div class="se-card sf-how"><p class="ap-eyebrow">${esc(t('sources_how_title'))}</p>${button('folders-demo', 'start_demo')}<p>${esc(t('sources_how_detail'))}</p></div>
</div>`);
      ui.scroll.scrollTop = top;
      ui.demo = host.querySelector('[data-act="folders-demo"]');
      onTap(ui.close, back);
      onTap(ui.shelf, () => (shelf.system ? phone.openSheet('shelf-switcher') : phone.openSheet('edit-shelf', { edit: shelf.id, section: 'folders' })));
      onTap(ui.all, () => lib.check());
      onTap(ui.add, () => (lib.state.imported === false ? demo(shelf) : choose(shelf)));
      onTap(ui.demo, () => demo(shelf));
      onTap(ui.scan, () => scanOnOpen.set(!scanOnOpen.get()));
      if (ui.undo) onTap(ui.undo, () => lib.undoRemoveFolder());
      cards = [...host.querySelectorAll('.sf-folder')];
      cards.forEach((box, i) => {
        const { name } = folders[i];
        const on = (what, fn) => { const b = box.querySelector(`[data-act="${what}"]`); if (b) onTap(b, fn); };
        on('unfold-folder', () => { if (!open.delete(name)) open.add(name); opts.open = [...open]; build(shelf); paint(); });
        on('watch-folder', () => folderWatch.set(name, !folderWatch.get(name)));
        on('scan-folder', () => lib.check([name]));
        on('reread-folder', () => lib.check([name]));
        on('remove-folder', () => remove(name));
      });
      if (had && !had.isConnected) {
        const same = act && [...host.querySelectorAll(`[data-act="${act}"]`)].find((b) => b.closest('[data-folder]')?.dataset.folder === at);
        (same ?? ui.undo ?? ui.add).focus({ preventScroll: Boolean(same) });
      }
    }

    const here = () => phone.show('sources', opts);
    /** On a shelf of the visitor's own the folder joins it at once; anywhere else the import window asks how to divide it (AppRoot.kt: pickFolder). */
    const joins = (shelf) => (folder) => { lib.addFolder(shelf.id, folder); here(); };
    function choose(shelf) {
      phone.show('picker', { folders: lib.storage, onBack: here, onChoose: shelf.system ? (folder) => phone.show('import', { folder, onBack: here }) : joins(shelf) });
    }
    function demo(shelf) { phone.navigate('folder-demo', { onBack: here, ...(!shelf.system && { onChoose: joins(shelf) }) }); }
    async function remove(name) {
      if (!lib.state.leaving) {
        const stops = lib.goesWith(name).includes(engine.state.bookId) && engine.state.playing;
        const go = await phone.confirm({
          title: t('history_disconnect_title', name), detail: `${stops ? `${t('history_disconnect_pause')} ` : ''}${t('history_disconnect_detail')}`,
          confirmLabel: t('history_disconnect'), filled: false, // AppRoot.kt:929: a red word
        });
        if (!go) return;
      }
      lib.removeFolder(name); // while another is on its way out, it says so
      if (el.isConnected && ui.undo) ui.scroll.scrollTop = 0; // the way back has to be seen
    }

    function draw() {
      const { shelf } = lib.view(engine.state);
      const { leaving, pending } = lib.state;
      const list = JSON.stringify([shelf.id, shelf.picks, shelf.bookIds.length, lib.foldersOf(shelf.id), leaving?.name, pending]);
      if (list !== drawn) { drawn = list; build(shelf); }
      paint();
    }
    function paint() {
      const { shelf } = lib.view(engine.state);
      const { leaving, scanning, results, notice, scanStep, filesChecked } = lib.state;
      const on = scanOnOpen.get();
      setAttr(ui.scan, 'aria-checked', String(on));
      setText(ui.all, t(scanning ? 'root_status_scanning' : 'source_rescan'));
      setDisabled(ui.all, !folders.length || Boolean(scanning) || Boolean(leaving));
      const mayAdd = shelf.system || !leaving; // the import window can wait for Undo, a shelf cannot
      setDisabled(ui.add, !mayAdd);
      setDisabled(ui.demo, !mayAdd);
      cards.forEach((card, i) => {
        const { name, count } = folders[i];
        const busy = Boolean(scanning?.includes(name));
        const find = (what) => card.querySelector(`[data-${what}]`);
        setText(find('count'), `${t('book_count', count)} · ${t(busy ? 'source_status_scanning' : 'source_status_ready')}`);
        const line = find('busy');
        line.hidden = !busy;
        if (busy) {
          setText(line.firstElementChild, t(scanStep === 'grouping' ? 'ux_scanui_grouping' : 'ux_scanui_searching'));
          setText(line.lastElementChild, filesChecked ? `${t('ux_scanui_checked')} · ${filesChecked}` : '');
        }
        if (!open.has(name)) return;
        setText(find('result'), busy ? '' : results[name] ? t('scan_changes', ...results[name]) : t('scan_no_changes'));
        if (leaving) return;
        setAttr(card.querySelector('[data-act="watch-folder"]'), 'aria-checked', String(folderWatch.get(name)));
        find('detail').hidden = !on;
        find('off').hidden = on;
        find('idle').hidden = busy;
      });
      const line = notice && notice[0] !== 'scan_changes' ? notice : null;
      if (JSON.stringify(line) !== said) {
        said = JSON.stringify(line);
        if (line) message.show({ text: t(line[0], ...line.slice(1).map((x) => (x?.key ? t(x.key) : x))), error: ERRORS.includes(line[0]) }); else message.clear();
      }
    }
    draw();
    const offs = [onSettings(draw), lib.subscribe(draw)];
    return { unmount() { for (const off of offs) off(); }, back };
  },
});
