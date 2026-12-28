/**
 * Dragging for the sheets that are draggable in the app (Material sheets: bookmarks, shelves).
 * Finger down: the sheet is the finger. Finger up: a spring takes over at the finger's speed.
 * Opening and closing by button stay CSS transitions; settle() hands the position back to them.
 */
import { animate, spring } from '../../vendor/motion.js';
import { reducedMotion } from './dom.js';

const SLOP = 6;
const FLICK = 500; // px per second

/** stay(): the sheet is open after all. hold(): a finger has it, so nothing may remove it. */
export function makeDraggable(layer, { leave: leaveNow, gone, stay, hold, scale }) {
  const { panel, scrim, el } = layer;
  let grab = null; // { id, y, from, moved, travelled, samples }
  let run = null;
  let y = 0;

  const height = () => panel.offsetHeight || 1;
  const currentY = () => new DOMMatrixReadOnly(getComputedStyle(panel).transform).m42;

  function paint(value) {
    y = value;
    panel.style.transform = `translateY(${value.toFixed(2)}px)`;
    scrim.style.opacity = String(Math.min(1, Math.max(0, 1 - value / height())));
  }
  function stop() { run?.stop(); run = null; }

  /** Give the sheet back to CSS: it continues to its open or closed place from where it is. */
  function settle() {
    if (!run && !grab && !panel.style.transform) return;
    stop();
    grab = null;
    el.classList.remove('is-dragging');
    panel.getBoundingClientRect(); // commit the present position as the transition's start
    panel.style.transform = '';
    scrim.style.opacity = '';
  }

  /** Past the open position it gives less and less, and never more than 48 px. */
  const resist = (d) => (d >= 0 ? d : -48 * (1 - 1 / (1 + -d / 110)));
  /** Where the finger must be for the sheet to be there: the reverse of resist(). */
  const unresist = (at) => { const share = Math.min(0.99, -at / 48); return at >= 0 ? at : (-110 * share) / (1 - share); };

  function canGrab(target) {
    if (target.closest('input, [role="slider"]')) return false;
    if (target.closest('[data-grab]')) return true;
    const list = target.closest('[data-scroll]');
    return !list || list.scrollHeight <= list.clientHeight + 1;
  }

  function down(event) {
    if (grab || event.button > 0) return;
    // The visitor's own finger holds a moving sheet, also one on its way out. A script's press is for the control it aims at.
    const flying = event.isTrusted && !reducedMotion() && panel.getAnimations().some((a) => a.transitionProperty === 'transform');
    if (!run && !flying && !(layer.open && canGrab(event.target))) return;
    // The handle does nothing else, so it follows from the first pixel. Elsewhere a tap must stay a tap.
    const slop = event.target.closest('[data-grab]') && !event.target.closest('button') ? 1 : SLOP;
    grab = { id: event.pointerId, y: event.clientY, from: 0, moved: false, travelled: false, samples: [], slop };
    if (run || flying) take(event.clientY, false); // caught in flight: it is already moving, so it is already held
  }

  /** Without `travelled` the sheet is only held: a captured pointer would turn a press on a button into one on the sheet. */
  function take(origin, travelled) {
    const now = currentY();
    stop();
    hold();
    grab.moved = true;
    grab.y = origin;
    grab.from = unresist(now);
    el.classList.add('is-dragging');
    if (travelled) capture();
    paint(now);
  }
  function capture() {
    grab.travelled = true;
    try { panel.setPointerCapture(grab.id); } catch { /* scripted pointer */ }
  }

  function move(event) {
    if (!grab || event.pointerId !== grab.id) return;
    if (!grab.moved) {
      const moved = event.clientY - grab.y;
      if (Math.abs(moved) < grab.slop) return;
      take(grab.y + (grab.slop > 1 ? Math.sign(moved) * grab.slop : 0), true); // no jump when the drag begins
    }
    const raw = grab.from + (event.clientY - grab.y) / scale();
    if (!grab.travelled && Math.abs(event.clientY - grab.y) >= SLOP) capture();
    grab.samples.push([event.timeStamp || performance.now(), raw]);
    while (grab.samples.length > 2 && grab.samples.at(-1)[0] - grab.samples[0][0] > 100) grab.samples.shift();
    paint(resist(raw));
  }

  function up(event) {
    if (!grab || event.pointerId !== grab.id) return;
    const { moved, travelled, samples } = grab;
    grab = null;
    if (!moved) return;
    // Held for a moment and let go: it goes on to where it was going, and a press on a button is still a press.
    if (!travelled) { glide(layer.open ? 0 : height(), 0, !layer.open); return; }
    swallowClick();
    const [first, lastOne] = [samples[0], samples.at(-1)];
    const idle = (event.timeStamp || performance.now()) - (lastOne?.[0] ?? 0) > 80;
    const dt = lastOne && first ? lastOne[0] - first[0] : 0;
    const velocity = !idle && dt > 0 ? ((lastOne[1] - first[1]) / dt) * 1000 : 0;
    const leave = event.type === 'pointerup' && (velocity > FLICK || (y > height() * 0.45 && velocity > -FLICK / 2));
    glide(leave ? height() : 0, y < 0 ? 0 : velocity, leave);
  }

  function glide(to, velocity, leave) {
    if (reducedMotion()) {
      el.classList.remove('is-dragging');
      settle();
      if (leave) leaveNow(); else stay();
      return;
    }
    if (leave) leaveNow(); else stay(); // the state changes now; the spring only shows it
    run = animate(y, to, {
      type: spring, visualDuration: 0.32, bounce: 0, velocity, restDelta: 0.5, restSpeed: 5,
      onUpdate(value) {
        paint(value);
        if (leave && run && value >= height() - 1) { stop(); gone(); } // out of sight: done
      },
      onComplete() {
        run = null;
        el.classList.remove('is-dragging');
        if (leave) gone(); else settle();
      },
    });
  }

  function swallowClick() {
    const eat = (event) => { event.stopPropagation(); event.preventDefault(); };
    panel.addEventListener('click', eat, { capture: true, once: true });
    setTimeout(() => panel.removeEventListener('click', eat, { capture: true }), 0);
  }

  panel.addEventListener('pointerdown', down);
  panel.addEventListener('pointermove', move);
  panel.addEventListener('pointerup', up);
  panel.addEventListener('pointercancel', up);

  return { settle, destroy: stop };
}
