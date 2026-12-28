/**
 * The library before the first book (LibrarySetupScreens.kt: EmptyLibraryScreen): the shelf, the picture, two doors.
 * While a first free book is on its way it shows that download instead (LibraryDownloads.kt: FirstDownload).
 */
import './start.strings.js';
import { engine, hasScreen, icon, onTap, registerScreen, render } from '../index.js';
import { styles } from '../styles.js';
import { follow, mountShell, pillMarkup, wirePill } from '../library/parts.js';
import { libraryFor, RECENT } from '../library/store.js';
import { addOwnBooks, openFreeBooks } from './picker.js';

await styles('start');

registerScreen('empty', {
  mount(el, phone, opts) {
    const { t } = phone;
    const lib = libraryFor(phone, opts);
    const ui = render(el, `
<div class="sg sg-shell">
  <div class="sg-scroll sg-empty" data-scroll data-ref="empty">
    ${pillMarkup}
    <i class="sg-art" aria-hidden="true"></i>
    <p class="ap-serif sg-empty-title">${t('ux_empty_title')}</p>
    <button type="button" class="ap-btn ap-wide is-primary" data-act="add-own" data-ref="own">${icon('folder', 18)}${t('ux_empty_local')}</button>
    <button type="button" class="ap-btn ap-wide" data-act="add-free" data-ref="free">${icon('download', 18)}${t('ux_empty_free')}</button>
    <button type="button" class="ap-btn ap-text-btn ap-with-icon" data-act="show-demo" data-ref="demo" hidden>${icon('play', 17)}${t('start_demo')}</button>
  </div>
  <div class="sg-scroll sg-first" data-scroll data-ref="first" hidden>
    <p class="ap-heading" style="--size:22">${t('tab_library')}</p>
    <div data-ref="card"></div>
    <button type="button" class="ap-btn ap-text-btn ap-with-icon" data-act="add-books" data-ref="add">${icon('plus', 18)}${t('start_add')}</button>
  </div>
  <div data-ref="shell"></div>
</div>`);
    const shell = mountShell(ui.shell, phone);
    const here = () => phone.show('empty');
    const pill = wirePill(ui.empty.querySelector('.lib-pill'), phone);
    onTap(ui.own, () => addOwnBooks(phone, { onBack: here }));
    onTap(ui.free, () => openFreeBooks(phone));
    onTap(ui.demo, () => phone.show('folder-demo', { onBack: here }));
    onTap(ui.add, () => phone.openSheet('add-books'));

    let gone = false;
    let catalog = null; // the catalogue's hooks, when a download can be on its way: somebody has opened the catalogue on this page
    let card = null;
    let offQueue = null; // the last download may have been given up
    if (hasScreen('catalog')) import('../catalog/hooks.js').then((x) => { if (gone) return; catalog = x; offQueue = x.onDownloads?.(refresh); refresh(); }, () => {});

    const leave = () => queueMicrotask(() => { if (phone.screen === 'empty') phone.show('library'); });
    function refresh() {
      const v = lib.view(engine.state);
      // "Recently listened" has its own words for being empty, on the library screen.
      if (v.shelf.id === RECENT || lib.state.folders) { leave(); return; }
      const first = Boolean(catalog?.downloadsState(phone)?.any);
      if (first && !card) card = catalog.libraryDownloads(ui.card, phone);
      if (!first && card) { card.destroy(); card = null; }
      ui.first.hidden = !first;
      ui.empty.hidden = first;
      card?.update();
      pill(v.shelf, v.total);
      ui.demo.hidden = !lib.state.imported;
      shell(engine.state, v.mini);
    }
    const off = follow(lib, refresh);
    return { update: refresh, unmount() { gone = true; card?.destroy(); offQueue?.(); off(); } };
  },
});
