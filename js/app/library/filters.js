/** What the library screen, the filter panel and the saved-filter form have in common: the words for a set of filters, and the menu of saved ones. */
import './filter.strings.js';
import { tagLabel } from '../index.js';
import { folderLabel, isLoose } from './facts.js';
import { organizer, shelfName, STATUSES } from './store.js';

export const STATUS_KEYS = Object.fromEntries(STATUSES.map((name) => [name, `filter_${{ ALL: 'all', NEW: 'new', STARTED: 'started', FINISHED: 'finished' }[name]}`]));
export const SORT_KEYS = { NEWEST: 'sort_newest', TITLE: 'sort_title', AUTHOR: 'sort_author', LENGTH: 'sort_length', PROGRESS: 'sort_progress' };

/** A category named like the "Favorites" switch says that it is a category (categoryLabel). */
export const categoryLabel = (t, name) => (name.toLowerCase() === t('learn_recipe_favorites_name').toLowerCase() ? t('saved_view_summary_category', name) : name);
export const categoryName = (id) => organizer.categories.find((c) => c.id === id)?.name ?? null;
/** The first book of an author; null for "unknown". */
export const bookBy = (lib, key) => (key ? lib.booksOf().find((b) => String(b.author ?? '').trim().toLowerCase() === key) : null) ?? null;
/** The author as written on that book. */
export const authorLabel = (t, lib, key) => (key ? bookBy(lib, key)?.author ?? key : t('unknown_author'));

/** 'Science fiction › The War of the Worlds', and what lies loose in a folder said so. */
export const folderText = (t, key) => folderLabel(key) + (isLoose(key) ? ` · ${t('ux_folder_loose')}` : '');
/** The genres chosen, as the files write them. */
export const genreLabels = (lib, rules) => rules.genres.map((key) => lib.filters.options(rules).genres.find((x) => x.id === key)?.label ?? key);
/** "Folder · Audiobooks", "Genre · Horror, Romance" (LibraryFacetState.fileLabels). */
export const fileLabels = (t, lib, rules) => [
  rules.folder !== null && `${t('ux_folder')} · ${folderText(t, rules.folder)}`, rules.genres.length > 0 && `${t('ux_genre')} · ${genreLabels(lib, rules).join(', ')}`,
].filter(Boolean);

/** "Favorites · Started · Jane Austen · #sea": the line under the tools (LibraryFilterSummary). */
export function summaryOf(t, lib, { rules, saved }) {
  return [
    rules.listened && t('shelf_recent_name'), rules.favorites && t('learn_recipe_favorites_name'), rules.status !== 'ALL' && t(STATUS_KEYS[rules.status]),
    ...fileLabels(t, lib, rules), ...rules.authors.map((key) => authorLabel(t, lib, key)), ...rules.tags.map((tag) => `#${tagLabel(tag)}`),
    rules.collection !== null && categoryLabel(t, categoryName(rules.collection) ?? saved?.collectionName ?? t('library_filter_missing_collection')),
  ].filter(Boolean).join(' · ');
}

/** The menu behind "Saved filters" (LibrarySavedViewControls, compact). */
export function openSavedMenu(phone, lib, anchor) {
  const { t } = phone;
  const { shelf, views, saved, modified, filters } = lib.view();
  const item = (act, key, onSelect) => ({ act, label: t(key), onSelect });
  const form = (options) => () => phone.openSheet('saved-view', options);
  const items = [];
  if (modified) {
    items.push(item('saved-view-save-changes', 'saved_view_save_changes', () => lib.filters.saveChanges()), item('saved-view-save-as-new', 'saved_view_save_as_new', form({})),
      item('saved-view-revert', 'saved_view_revert', () => lib.filters.revert()), '-');
  } else if (saved && filters) items.push(item('saved-view-save', 'saved_view_save', form({})), '-');
  items.push({ ...item('saved-view-none', 'saved_view_none', () => lib.filters.select(null)), checked: !saved });
  for (const view of views) items.push({ act: 'saved-view-option', label: view.name, checked: view === saved, onSelect: () => lib.filters.select(view.id) });
  if (saved) {
    items.push('-', item('saved-view-rename', 'saved_view_rename', form({ rename: saved.id })), item('saved-view-duplicate', 'saved_view_duplicate', () => lib.filters.copy(saved.id)),
      item('saved-view-delete', 'saved_view_delete', () => lib.filters.remove(saved.id)));
  }
  phone.openMenu(anchor, items);
  if (saved) { // whose are the three actions: "Short ones · Novels"
    const whose = document.createElement('p');
    whose.style.cssText = 'padding:6px 12px;font-weight:600;line-height:18px;color:var(--app-muted);overflow-wrap:anywhere';
    whose.textContent = `${saved.name} · ${shelfName(phone, shelf)}`;
    phone.el.querySelector('.ap-layer-menu[data-state="open"] [data-act="saved-view-rename"]')?.before(whose);
  }
  // As Compose places it: from the button's leading edge, inside the screen; as tall as its items up to the screen's edges less 48 dp, and moved up when it would run past the lower one.
  const panel = phone.el.querySelector('.ap-layer-menu[data-state="open"] > .ap-menu');
  if (!panel) return;
  const { clientHeight: room, clientWidth: width } = panel.parentElement;
  const [box, a] = [panel.parentElement, anchor].map((el) => el.getBoundingClientRect());
  const start = (phone.el.dir === 'rtl' ? box.right - a.right : a.left - box.left) / phone.scale;
  panel.style.insetInlineEnd = 'auto';
  panel.style.insetInlineStart = `${Math.max(8, Math.min(start, width - 8 - panel.offsetWidth))}px`;
  panel.style.transformOrigin = phone.el.dir === 'rtl' ? '100% 0' : '0 0';
  panel.style.maxHeight = `${room - 96}px`;
  panel.style.overflowY = 'auto';
  if (panel.offsetTop + panel.offsetHeight > room - 48) panel.style.top = `${Math.max(48, room - 48 - panel.offsetHeight)}px`;
}
