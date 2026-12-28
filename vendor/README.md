# vendor/motion.js

`motion` 15.0.3 (npm, https://motion.dev), MIT licence, (c) 2024 Motion B.V. One minified ES module, 80 KB (31 KB gzip), no dependencies. Since 22 December 2026 it holds only the three functions the site imports.
Rebuild: `cd tools && npm install && node build-motion.mjs` (esbuild; add export names to `wanted` in that file if you need more).

Exports: `animate spring motionValue`

```js
import { animate, spring, motionValue } from './vendor/motion.js'; // path relative to YOUR module
// Spring on an element. Times are in seconds. bounce 0 = no overshoot.
animate(el, { x: 240, scale: 1.05 }, { type: spring, duration: 0.6, bounce: 0.2 });
// Gesture release: hand over the finger's velocity (px per second).
// Use visualDuration, NOT duration: { duration, bounce } silently ignores velocity.
animate(x, 0, { type: spring, visualDuration: 0.35, bounce: 0.15, velocity });
// Interruptible value: keep it in a motionValue and paint it yourself.
const x = motionValue(0);
x.on('change', (v) => { el.style.transform = `translateX(${v}px)`; });
const run = animate(x, 100, { type: spring, visualDuration: 0.4, bounce: 0 });
run.stop();                              // freezes where it is
const now = x.get(), speed = x.getVelocity(); // read speed BEFORE stop(), while it is still moving
await animate(x, 0, { type: spring, stiffness: 200, damping: 28, velocity: speed }); // awaitable
```

motion does not turn itself off for `prefers-reduced-motion` here: check `matchMedia('(prefers-reduced-motion: reduce)').matches` yourself.
