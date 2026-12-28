/**
 * Screens and sheets that load themselves the first time a phone asks for them, from
 * js/app/screens/<name>.js and js/app/sheets/<name>.js, or from the file named in FILES. Adding a file? Add its
 * name here: names that are not listed are never requested, so nothing fails in the console.
 */
export const SCREEN_NAMES = [
  'library', 'empty', 'picker', 'search', 'book', 'car', 'whatnext', 'stats', 'settings', 'sources', 'queue-picker', 'profile', 'learn', 'welcome', 'categories',
  'catalog', 'covers', 'cover-edit', 'story', 'import', 'folder-demo', // Preview 14: docs/spec2/CONTRACT.md, section 3
];
export const SHEET_NAMES = [
  'shelf-switcher', 'new-shelf', 'edit-shelf', 'new-category', 'book-preview', 'filters', 'saved-view',
  'add-books', 'all-started', 'book-shelves', 'schedule', 'shelf-picker', 'queue-replace',
];
/** Files that do not follow the rule, or that register several names. From js/app/. */
export const FILES = {
  sources: 'screens/settings', 'queue-picker': 'screens/whatnext',
  'new-shelf': 'library/shelf-forms', 'edit-shelf': 'library/shelf-editor', 'new-category': 'screens/book',
  catalog: 'catalog/screen', covers: 'covers/screens', 'cover-edit': 'covers/screens', story: 'story/screen', 'folder-demo': 'screens/welcome',
  'shelf-picker': 'screens/whatnext', 'queue-replace': 'screens/whatnext',
};
/** Hook modules (js/app/<name>/hooks.js) that the shell of every screen may load. Add 'story' when story/hooks.js exists: the Stats tab then counts new badges. */
export const HOOKS = ['story'];
