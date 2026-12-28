/** Chapter 6: the speed as a very large number, the time it leaves, and the app's own slider. */
import { createPhone, createSlider, engine, setAttr, setText, SPEED, speedLabel, timeLabel, TRACK, trackPainter } from '../app/index.js';
import { createBars } from '../site/now-playing.js';
import { isRestoring } from '../app/rehearsal.js';
import { phoneReset, setTitled } from './place.js';


export default function mount(ctx) {
  const { t, stage, root, lang } = ctx;
  const label = (x) => speedLabel(x, lang()); // "1.25×", in Polish "1,25×", as on the phone

  const panel = document.createElement('div');
  panel.className = 'pace__panel';
  panel.innerHTML = `
<p class="pace__number display"><span class="visually-hidden"></span></p>
<p class="pace__left"><span class="clock"></span><span></span></p>
<div class="pace__slider ap-m3">${TRACK}</div>
<div class="pace__ends" aria-hidden="true"><span></span><span></span></div>
<div class="pace__choices" role="group">${SPEED.presets.map((x) => `<button type="button" class="button button--quiet" data-speed="${x}"></button>`).join('')}</div>`;
  const [numberEl, leftEl, sliderEl, ends, choices] = panel.children;
  const holder = document.createElement('div');
  holder.className = 'stage-phone';
  stage.append(holder);
  // From 700 px the words and every control stand in one column beside the phone.
  const beside = matchMedia('(min-width: 700px)');
  const placePanel = () => { if (beside.matches) root.querySelector('.chapter__text').append(panel); else stage.prepend(panel); };
  placePanel();
  beside.addEventListener('change', placePanel);

  const number = createNumber(numberEl);
  const buttons = [...choices.children];
  for (const button of buttons) button.addEventListener('click', () => engine.setSpeed(Number(button.dataset.speed)));

  const slider = createSlider(sliderEl, {
    min: SPEED.min, max: SPEED.max, step: SPEED.step, page: 0.25,
    value: () => engine.state.speed,
    set: (x) => engine.setSpeed(x),
    text: (x) => `${label(x)}, ${timeLabel(engine.state.bookLeft / x)} ${t({ en: 'left', pl: 'do końca' })}`,
    paint: trackPainter(sliderEl),
  });

  const phone = createPhone(holder, { fit: 'height', fitMargin: 112 });

  let onScreen = true;
  let drawn = null;
  function draw() {
    const s = engine.state;
    if (!onScreen) return;
    setText(leftEl.firstElementChild, timeLabel(s.bookLeftAtSpeed));
    if (drawn?.speed === s.speed && drawn.title === s.title) return;
    setTitled(leftEl.lastElementChild, t({ en: 'left in “%” at this speed', pl: 'do końca książki „%” w tym tempie' }), s.title, s.book);
    setText(numberEl.firstElementChild, label(s.speed));
    // No roll for a key press, nor when a showcase puts the visitor's speed back.
    const at = document.activeElement;
    numberEl.toggleAttribute('data-still', isRestoring() || Boolean(at?.matches(':focus-visible') && (panel.contains(at) || stage.contains(at))));
    number.show(s.speed);
    slider.update();
    for (const b of buttons) setAttr(b, 'aria-pressed', String(Math.abs(Number(b.dataset.speed) - s.speed) < 0.001));
    drawn = s;
  }
  function drawText() {
    setText(ends.children[0], label(SPEED.min));
    setText(ends.children[1], label(SPEED.max));
    for (const b of buttons) setText(b, label(Number(b.dataset.speed)));
    number.mark(t({ en: '.', pl: ',' }));
    setAttr(sliderEl, 'aria-label', t({ en: 'Playback speed', pl: 'Prędkość odtwarzania' }));
    setAttr(choices, 'aria-label', t({ en: 'Quick choices', pl: 'Szybki wybór' }));
    drawn = null;
    draw();
  }
  drawText();
  ctx.onLang(drawText);
  engine.subscribe(draw);
  new IntersectionObserver((entries) => {
    onScreen = entries.at(-1).isIntersecting;
    draw();
  }, { rootMargin: '80px' }).observe(panel);

  const tidy = phoneReset(phone);
  ctx.showcase({
    watch: [panel],
    async run(signal, { caption }) {
      const s = phone.script(signal);
      try {
        tidy.begin();
        engine.setTimeScale(1);
        engine.pause();
        engine.setSpeed(1);
        await s.wait(300);
        await s.tap('play');
        await s.wait(900);
        await s.tap('speed');
        await s.wait(600);
        caption({ en: 'The faster it plays, the sooner it ends.', pl: 'Im szybciej, tym bliżej do końca.' });
        await s.drag('speed-slider', (2 - SPEED.min) / (SPEED.max - SPEED.min), { duration: 2400 });
        await s.wait(1100);
        await s.drag('speed-slider', (1.25 - SPEED.min) / (SPEED.max - SPEED.min), { duration: 1600 });
        await s.wait(900);
        caption({ en: 'This book keeps its speed. The others keep theirs.', pl: 'Tak gra tylko ta książka. Inne mają własne tempo.' });
        await s.tap('scrim');
        await s.wait(900);
        await s.tap('play');
        await s.wait(900);
      } finally {
        s.done();
      }
    },
    reset: tidy.reset,
  });

  root.classList.add('is-ready');
}

/* ---------- the number ---------- */

/**
 * "1.25×" in fixed cells, always with two decimals, so nothing but the digits ever moves (widths: pace.css).
 * Each digit is a strip of ten that slides to its place: a CSS transition, so a fast drag retargets and never queues.
 */
function createNumber(host) {
  const line = document.createElement('span');
  line.className = 'pace__cells';
  line.setAttribute('aria-hidden', 'true');
  const digit = `<span class="pace__digit"><span class="pace__strip">${Array.from({ length: 10 }, (_, i) => `<span>${i}</span>`).join('')}</span></span>`;
  line.innerHTML = `<span class="pace__bars"></span>${digit}<span class="pace__dot">.</span>${digit}${digit}<span class="pace__times"><span>×</span></span>`;
  line.firstElementChild.append(createBars()); // sized in em by pace.css
  host.append(line);
  const strips = [...line.querySelectorAll('.pace__strip')];
  const [, , dot, tenths, hundredths] = line.children;
  return {
    /** The decimal mark of the page's language. */
    mark(sign) { setText(dot, sign); },
    show(speed) {
      const digits = speed.toFixed(2).replace('.', '');
      // "1.00" reads as the app's "1": what only fills the cells is muted.
      hundredths.toggleAttribute('data-fill', digits[2] === '0');
      for (const cell of [dot, tenths]) cell.toggleAttribute('data-fill', digits.endsWith('00'));
      strips.forEach((strip, i) => { strip.style.transform = `translateY(${-digits[i] * 10}%)`; });
    },
  };
}
