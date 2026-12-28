/**
 * The "now playing" mark: the three bars of the Arlen icon, moving only while a book is playing.
 *
 *   createBars({ size = 16, label }) → <span class="bars">   size = height in px; colour = currentColor
 *
 * It follows the shared engine by itself: `playing` starts it, `speed` sets its tempo, `fadeLevel` sinks it.
 * Off screen, removed from the page or in a hidden tab it does nothing. Nothing to destroy.
 */
import { engine } from '../app/index.js';
import { reducedMotion, onReducedMotion } from './reduced-motion.js';

// scaleY against the resting bar, at the four quarters of a loop; every loop begins and ends at rest.
// Three periods without a small common multiple: the pattern does not visibly repeat.
const EASE = 'cubic-bezier(0.77, 0, 0.175, 1)'; // --ease-in-out; keyframes cannot read a custom property
const LOOPS = [
  { duration: 1430, steps: [1, 1.62, 0.55, 1.3, 1] },
  { duration: 1790, steps: [1, 0.42, 1.18, 0.62, 1] },
  { duration: 1210, steps: [1, 0.5, 1.5, 0.8, 1] },
];
const frames = (steps) => steps.map((y) => ({ transform: `scaleY(${y})`, easing: EASE }));

const marks = new WeakMap(); // element → mark
const seen = new Set(); // marks on screen: the only ones that are ever touched
let observer = null;

/**
 * The first quarter of each loop is drawn from the bar's present height, which is not rest when Play follows Pause
 * within the settle. The loop itself joins after that quarter, so nothing jumps.
 */
function start(mark) {
  const rate = engine.state.speed;
  if (!mark.loops) {
    const now = mark.bars.map((bar) => new DOMMatrixReadOnly(getComputedStyle(bar).transform).d);
    mark.loops = mark.bars.flatMap((bar, i) => {
      const { duration, steps } = LOOPS[i];
      const quarter = duration / 4;
      return [
        bar.animate(frames([now[i], steps[1]]), { duration: quarter, fill: 'forwards' }),
        bar.animate(frames(steps), { delay: quarter, duration, iterationStart: 0.25, iterations: Infinity }),
      ];
    });
    mark.rate = 1;
  }
  if (mark.rate !== rate) {
    for (const loop of mark.loops) loop.updatePlaybackRate(rate); // keeps the phase
    mark.rate = rate;
  }
}

/** Settles from wherever the bars are; `settle: false` when nobody can see it. */
function stop(mark, settle) {
  if (!mark.loops) return;
  const now = settle ? mark.bars.map((bar) => getComputedStyle(bar).transform) : null;
  for (const loop of mark.loops) loop.cancel();
  mark.loops = null;
  if (!now) return;
  mark.bars.forEach((bar, i) => { bar.style.transition = 'none'; bar.style.transform = now[i]; });
  void mark.el.offsetWidth;
  for (const bar of mark.bars) { bar.style.transition = ''; bar.style.transform = ''; }
}

function sync(mark) {
  const { playing, fadeLevel } = engine.state;
  if (mark.playing !== playing) {
    mark.playing = playing;
    mark.el.toggleAttribute('data-playing', playing);
  }
  const level = Math.round(fadeLevel * 100) / 100;
  if (mark.level !== level) {
    mark.level = level;
    mark.group.style.transform = level === 1 ? '' : `scaleY(${0.1 + 0.9 * level})`;
  }
  if (playing && !document.hidden && !reducedMotion()) start(mark);
  else stop(mark, !document.hidden);
}

const syncAll = () => { for (const mark of seen) sync(mark); };

function listen() {
  observer = new IntersectionObserver((entries) => {
    for (const { target, isIntersecting } of entries) {
      const mark = marks.get(target);
      if (isIntersecting) { seen.add(mark); sync(mark); } else { seen.delete(mark); stop(mark, false); }
    }
  });
  engine.subscribe((state, prev) => {
    if (state.playing !== prev.playing || state.speed !== prev.speed || state.fadeLevel !== prev.fadeLevel) syncAll();
  });
  onReducedMotion(syncAll);
  document.addEventListener('visibilitychange', syncAll);
}

export function createBars({ size = 16, label } = {}) {
  if (!observer) listen();
  const el = document.createElement('span');
  el.className = 'bars';
  if (label) { el.setAttribute('role', 'img'); el.setAttribute('aria-label', label); } else el.setAttribute('aria-hidden', 'true');
  // Whole pixels, in the icon's proportions; the headroom above the middle bar is for the loop.
  const middle = Math.round(size * 0.84);
  const px = {
    size, middle, side: Math.round(middle * 0.605),
    width: Math.max(2, Math.round(size * 0.16)), gap: Math.max(1, Math.round(size * 0.105)),
  };
  for (const [name, value] of Object.entries(px)) el.style.setProperty(`--bars-${name}`, `${value}px`);
  const group = document.createElement('span');
  group.className = 'bars__group';
  const bars = LOOPS.map(() => {
    const bar = document.createElement('span');
    bar.className = 'bars__bar';
    group.append(bar);
    return bar;
  });
  el.append(group);
  marks.set(el, { el, group, bars, loops: null, rate: 1, playing: false, level: 1 });
  observer.observe(el);
  return el;
}
