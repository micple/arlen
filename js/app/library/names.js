/** Names the visitor types: shelves, tags, categories, saved filters. Compared as the app does it: without regard to case and spacing. */
export const ORGANIZER_NAME_MAX = 60;
export const cleanName = (raw) => String(raw ?? '').trim().replace(/\s+/g, ' ').slice(0, ORGANIZER_NAME_MAX);
export const nameKey = (raw) => cleanName(raw).normalize('NFKC').toLowerCase();
export const sameName = (a, b) => nameKey(a) === nameKey(b);
