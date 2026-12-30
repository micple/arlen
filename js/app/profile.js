/** What the "You" tab keeps: the listener's name and yearly goal. Loaded with the first screen that needs it. */
import { keyOf } from './edition.js';
import { registerRehearsable } from './rehearsal.js';

const KEY = keyOf('arlen-site:profile:v1');
export const NAME_MAX = 60; // K/ui/ProfileScreen.kt, ProfileEditor
export const GOAL_MAX = 999;
const DEFAULTS = Object.freeze({ name: null, goal: 12 }); // K/data/LibraryEntities.kt:442

const nameOf = (value) => (typeof value === 'string' && value.trim() ? value.trim().slice(0, NAME_MAX) : null);
const isGoal = (n) => Number.isInteger(n) && n >= 1 && n <= GOAL_MAX;

function stored() {
  let raw = null;
  try { raw = JSON.parse(localStorage.getItem(KEY)); } catch { /* blocked or damaged: the app's defaults */ }
  if (!raw || typeof raw !== 'object') return DEFAULTS;
  return Object.freeze({ name: nameOf(raw.name), goal: isGoal(raw.goal) ? raw.goal : DEFAULTS.goal });
}

let state = stored();
let held = false; // a showcase is running: nothing is written
const listeners = new Set();
function save() {
  if (held) return;
  try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* not remembered, still works */ }
}
function put(next) { state = next; for (const fn of [...listeners]) fn(state); }

export const profile = {
  get state() { return state; },
  /** False, and nothing changes, when the goal is not a whole number from 1 to 999. */
  set({ name = state.name, goal = state.goal }) {
    if (!isGoal(goal)) return false;
    put(Object.freeze({ name: nameOf(name), goal }));
    save();
    return true;
  },
  subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); },
};

registerRehearsable({
  name: 'profile', snapshot: () => state, // replaced, never changed in place
  restore: (copy) => { if (copy !== state) put(copy); },
  hold() { held = true; }, release() { held = false; save(); },
});
