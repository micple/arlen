/**
 * While a folder's removal can still be undone, the app refuses to play the books of that folder; the others keep working
 * (AppViewModel.kt: isBeingRemoved, startPlayback, togglePlayPause). Every control that starts playing on a phone asks here first:
 *
 *   if (!mayPlay(phone, bookId)) return;       // starts a book: from a list, a book's screen, a bookmark, the queue
 *   togglePlay(phone);                         // Play and Pause of the loaded book: refused only for a book on its way out
 *
 * A refusal puts the app's message in state.message (`error: true`). The player and the bar above the tabs show it on
 * that phone alone; a screen without them asks refusalOn(phone, state).
 */
import { engine } from './engine.js';
import { registerAppLanguage } from './i18n.js';

// The words of the messages the engine itself posts, new in Preview 14. The kit's first table has the older ones.
registerAppLanguage('en', {
  message_sleep_timer_restarted: 'Sleep timer started over.',
  listen_restored: 'Bookmark restored',
  listen_restore_conflict: 'Couldn’t restore the bookmark. The book or this position has changed.',
});
registerAppLanguage('pl', {
  message_sleep_timer_restarted: 'Wyłącznik czasowy zaczął się od nowa.',
  listen_restored: 'Przywrócono zakładkę',
  listen_restore_conflict: 'Nie udało się przywrócić zakładki. Książka lub to miejsce się zmieniły.',
});

const REFUSED = 'message_undo_source_before_playback';
let removalOf = () => null;
/** fn(phone) → null, or the ids of the books on their way out of that phone's library. Set by the first library screen: before one, nothing can be removed. */
export const watchRemovals = (fn) => { removalOf = fn; };

function refuse(phone) {
  engine.refuse(REFUSED, phone);
  return false;
}
export const mayPlay = (phone, bookId) => !removalOf(phone)?.includes(bookId) || refuse(phone);
export function togglePlay(phone) {
  if (!engine.state.playing && removalOf(phone)?.includes(engine.state.bookId)) return refuse(phone);
  engine.toggle();
  return true;
}
/** The refusal to show on this phone now, or null. */
export const refusalOn = (phone, state) => (state.message?.error && state.message.owner === phone ? state.message : null);
