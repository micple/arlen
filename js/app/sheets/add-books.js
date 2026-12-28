/**
 * "Add books" (BookShelvesSheet.kt: AddBooksSheet): one's own folder, or the free catalogue.
 *   phone.openSheet('add-books', { shelfId })
 * shelfId: the open shelf when it is one of the listener's own; a free book is then downloaded to it.
 */
import '../screens/start.strings.js';
import { icon, onTap, registerSheet, render, setText } from '../index.js';
import { styles } from '../styles.js';
import { libraryFor, shelfName } from '../library/store.js';
import { addOwnBooks, openFreeBooks } from '../screens/picker.js';

await styles('start');

registerSheet('add-books', {
  className: 'ap-on-bg ap-draggable',
  draggable: true,
  label: (phone) => phone.t('start_add'),
  mount(el, phone, { shelfId = null }) {
    const { t } = phone;
    const shelf = libraryFor(phone).allShelves().find((x) => x.id === shelfId && !x.system);
    const ui = render(el, `<div class="ap-grab" data-grab data-act="sheet-handle"><i class="ap-handle ap-handle-m3"></i></div>
<div class="sg-add"><p class="ap-heading">${t('start_add')}</p>
<button type="button" class="ap-btn ap-wide is-primary" data-act="add-own" data-ref="own">${icon('folder', 18)}${t('ux_empty_local')}</button>
<div><button type="button" class="ap-btn ap-wide" data-act="add-free" data-ref="free">${icon('download', 18)}${t('ux_empty_free')}</button>${shelf ? '<p class="ap-hint" data-ref="to"></p>' : ''}</div></div>`);
    if (shelf) setText(ui.to, `${t('catalog_to_shelf')} · ${shelfName(phone, shelf)}`);
    const { screen } = phone;
    onTap(ui.own, () => { phone.closeSheet('add-books'); addOwnBooks(phone, { onBack: () => phone.show(screen) }); });
    onTap(ui.free, () => { phone.closeSheet('add-books'); openFreeBooks(phone, { shelfId: shelf?.id ?? null }); });
    return {};
  },
});
