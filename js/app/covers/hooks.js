/**
 * The two ways into the covers, for other screens (docs/spec2/CONTRACT.md, section 3). Small: the gallery itself loads when it is opened.
 *   openCoverGallery(phone)                  from You or Settings
 *   openCoverEditor(phone, bookId, back?)    "Change cover". back: arguments for the screen it came from, for the book page { from, … }
 * Back leads to the screen the visitor came from.
 */
import { allPhones } from '../index.js';

const OWN = new Set(['covers', 'cover-edit']);
const parents = new WeakMap(); // phone → the screen its book page was opened from

/** A book page opened again by the editor must still lead back to where the listener found the book, not to the editor. */
function follow(phone) {
  if (parents.has(phone)) return;
  parents.set(phone, null);
  phone.on('screen', ({ name, from }) => { if (name === 'book' && from && !OWN.has(from) && from !== 'book') parents.set(phone, from); });
}
for (const phone of allPhones()) follow(phone);

export function openCoverGallery(phone) {
  phone.navigate('covers', { from: OWN.has(phone.screen) ? 'profile' : phone.screen });
}

export function openCoverEditor(phone, bookId, back = {}) {
  follow(phone);
  const from = OWN.has(phone.screen) ? 'book' : phone.screen;
  phone.navigate('cover-edit', { bookId, from, back: from === 'book' ? { from: parents.get(phone) ?? 'library', ...back } : back });
}
