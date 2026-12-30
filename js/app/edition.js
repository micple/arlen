/**
 * Which library the page shows: the English one or the Polish one, each with its own books and recordings. The site's language decides when the page
 * loads and it stays so: a page with a library is loaded again in the other language (js/site/turn.js).
 *
 *   EDITION             'en' | 'pl'
 *   inEdition({ en, pl })  the one that belongs to it
 *   keyOf(key)          the name under which something is stored: what a visitor does in one library is not in the other
 */
import { prefs } from '../site/prefs.js';

export const EDITION = prefs.get().siteLang === 'pl' ? 'pl' : 'en';
export const inEdition = (table) => table[EDITION];
export const keyOf = (key) => (EDITION === 'en' ? key : `${key}:${EDITION}`);
