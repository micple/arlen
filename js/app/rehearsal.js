/**
 * A showcase borrows the visitor's own player, library and preferences. This keeps them safe:
 * nothing is written to storage while it runs, and everything can be put back exactly.
 *
 *   const rehearsal = beginRehearsal();
 *   …the showcase…
 *   rehearsal.restore();   // everything as it was before, quietly; or
 *   rehearsal.keep();      // the visitor took over: what is on screen is theirs, and is saved
 *
 * Whatever saves something for the visitor registers once:
 *   registerRehearsable({ name, snapshot, restore, hold, release })
 *     snapshot() → a copy that later changes cannot touch
 *     restore(copy)   put it back and tell your subscribers; do not write to storage here
 *     hold()          finish a pending save now, then stop writing to storage
 *     release()       resume writing, and save the present state
 */
const stores = new Map();
let current = null; // { copies: Map name → copy }
let restoring = false;

function each(step, run) {
  for (const store of stores.values()) {
    try { run(store); } catch (error) { console.error(`[rehearsal] ${store.name}: ${step} failed`, error); }
  }
}
function enter(store) {
  store.hold();
  current.copies.set(store.name, store.snapshot());
}

/** A store that arrives in the middle of a run (a screen loaded late) joins the run as it is then. */
export function registerRehearsable(store) {
  stores.set(store.name, store);
  if (current) enter(store);
}

/** One at a time: beginning another restores the one still open. Both endings are safe to call twice. */
export function beginRehearsal() {
  current?.handle.restore();
  const run = { copies: new Map(), handle: null };
  const end = (putBack) => {
    if (current !== run) return;
    if (putBack) {
      restoring = true;
      each('restore', (store) => { if (run.copies.has(store.name)) store.restore(run.copies.get(store.name)); });
      restoring = false;
    }
    current = null;
    each('release', (store) => store.release());
  };
  run.handle = Object.freeze({ restore: () => end(true), keep: () => end(false) });
  current = run;
  each('hold', enter);
  return run.handle;
}

/** True from beginRehearsal() until everything has been put back or kept. */
export const isRehearsing = () => current !== null;
/** True only while restore() is putting things back: change at once, without motion or messages. */
export const isRestoring = () => restoring;
