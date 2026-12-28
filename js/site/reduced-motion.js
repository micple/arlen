/** One source for prefers-reduced-motion, live. */
const media = matchMedia('(prefers-reduced-motion: reduce)');

export const reducedMotion = () => media.matches;

/** fn(isReduced) on every change; returns unsubscribe. */
export function onReducedMotion(fn) {
  const listener = () => fn(media.matches);
  media.addEventListener('change', listener);
  return () => media.removeEventListener('change', listener);
}
