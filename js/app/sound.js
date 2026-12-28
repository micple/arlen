/**
 * The one <audio> element of the page, kept in step with what the engine wants. Loaded at the first press on Play.
 *
 *   const sound = createSound(audio, { change, ended, failed, paused, played });
 *   sound.go(url, seconds)          load this file, or move within it
 *   sound.play({ rate, volume })    let it be heard; may be called as often as you like
 *   sound.rest()                    stop it where it is
 *   sound.place()                   seconds into the file, or null while it is on its way to a new place
 *   sound.on                        true while it is really heard
 *
 * It knows files and seconds only; books, chapters and timers are the engine's.
 */
const SETTLE_MS = 150; // an arrow key held down asks for thirty places a second
const PATIENCE_MS = 12000; // a silent network gets this long
const RETRY_MS = 1500;

export function createSound(el, tell) {
  let url = null; // the file in the element
  let goal = null; // { url, at }: asked for and not yet handed to the element
  let landing = null; // a place that waits for the file's length
  let wanted = false;
  let reached = 0; // the last place that was heard in this file; 0: nothing yet
  let on = false;
  let settling = 0;
  let patience = 0;
  let retrying = 0;

  el.preservesPitch = el.mozPreservesPitch = el.webkitPreservesPitch = true;

  function apply() {
    const { url: next, at } = goal;
    goal = null;
    clearTimeout(retrying);
    retrying = 0;
    if (next !== url) reached = 0;
    if (next !== url || el.error) {
      url = next;
      landing = at;
      el.preload = 'auto';
      el.src = url; // also starts loading
    } else if (el.readyState < 1) landing = at;
    else land(at);
    if (wanted) start();
    look();
  }
  /** Never the very end: an element that has ended begins again when it is played. */
  function land(at) {
    landing = null;
    const last = Number.isFinite(el.duration) ? Math.max(0, el.duration - 0.05) : at;
    const to = Math.min(at, last);
    if (Math.abs(el.currentTime - to) > 0.02) el.currentTime = to;
  }

  function start() {
    if (!el.paused || el.ended || goal || retrying) return; // played at its end, a file would begin again
    if (el.error) { goal = { url, at: landing ?? reached }; apply(); return; } // it broke while it rested
    const mine = url;
    el.play()?.catch((error) => {
      // Interrupted by a pause or by another file: not a failure. A file that cannot be played reports itself with 'error'.
      if (wanted && mine === url && error.name === 'NotAllowedError') giveUp();
    });
  }

  function giveUp() {
    const lost = goal?.url ?? url;
    drop();
    tell.failed(lost);
  }
  /** Nothing in the element any more: no download, nothing for a media key to start. */
  function drop() {
    wanted = on = false;
    for (const timer of [settling, patience, retrying]) clearTimeout(timer);
    settling = patience = retrying = 0;
    goal = landing = url = null;
    el.pause();
    el.removeAttribute('src');
    el.load();
  }

  /** What is true now, whichever event brought us here. */
  function look() {
    const now = wanted && !goal && landing === null && !retrying && !el.paused && !el.seeking && !el.ended && !el.error && el.readyState > 2;
    if (now) reached = Math.max(reached, el.currentTime, 0.001);
    if (now || !wanted) { clearTimeout(patience); patience = 0; }
    else patience ||= setTimeout(giveUp, PATIENCE_MS);
    if (on && wanted && el.paused && !el.ended && !el.error && !goal && landing === null && !retrying) {
      // Headphones pulled out, a call, a media key: the browser stopped it, not the page.
      on = false;
      tell.paused();
      return;
    }
    if (now === on) return;
    on = now;
    tell.change();
  }

  function retry() {
    if (!url || !retrying) return;
    goal ??= { url, at: landing ?? (el.currentTime || reached) };
    apply();
  }
  addEventListener('online', retry);

  el.addEventListener('loadedmetadata', () => { if (landing !== null) land(landing); look(); });
  for (const type of ['playing', 'waiting', 'seeking', 'seeked', 'canplay', 'stalled', 'pause', 'timeupdate']) el.addEventListener(type, look);
  el.addEventListener('error', () => {
    if (!url || !el.error) return;
    // A file that was heard, or a computer without a network: it may come back. Otherwise the file is not there.
    const passing = reached > 0 || !navigator.onLine || el.error.code === 2;
    if (!wanted) return;
    if (!passing) { giveUp(); return; }
    if (landing === null) landing = el.currentTime || reached;
    clearTimeout(retrying);
    retrying = setTimeout(retry, RETRY_MS);
    look();
  });
  el.addEventListener('ended', () => {
    if (!wanted || goal || !el.ended) return;
    look();
    tell.ended();
  });
  // A media key started it, not the page: the engine decides.
  el.addEventListener('play', () => { if (!wanted && !el.paused) { el.pause(); tell.played(); } });

  return {
    get on() { return on; },
    go(next, at) {
      goal = { url: next, at };
      if (!settling) {
        apply();
        settling = setTimeout(() => { settling = 0; if (goal) apply(); }, SETTLE_MS);
      } else look();
    },
    play({ rate, volume }) {
      wanted = true;
      if (el.defaultPlaybackRate !== rate) el.defaultPlaybackRate = rate; // a new file starts at this one
      if (el.playbackRate !== rate) el.playbackRate = rate;
      if (el.volume !== volume) el.volume = volume;
      start();
      look();
    },
    rest() {
      if (!wanted) return;
      wanted = false;
      el.pause();
      look();
    },
    drop,
    place: () => (goal || landing !== null || retrying || el.seeking || el.readyState < 1 || el.error ? null : el.currentTime),
  };
}
