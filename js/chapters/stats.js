/**
 * Chapter 12, "Arlen counts your listening hours": the app's Stats tab on the phone, and the same week on the page, in ink.
 * Both draw one record (js/app/screens/stats.js), which grows only while the shared engine is playing.
 */
import { appTIn, createPhone, engine, setAttr, setText } from '../app/index.js';
import { durationWords, listening } from '../app/screens/stats.js';
import { createBars } from '../site/now-playing.js';

const DEMO = [84, 58, 35, 66, 51, 73, 42].map((minutes) => minutes * 60);
const DAY = 720; // ms a day of the demonstration takes

const TEXT = {
  name: { en: 'Listening this week', pl: 'Słuchanie w tym tygodniu' },
  week: { en: 'this week', pl: 'w tym tygodniu' },
  today: { en: 'today', pl: 'dziś' },
  todayIs: { en: 'Today, %', pl: 'Dziś, %' },
  counted: { en: 'counts', pl: 'liczy się' },
  empty: { en: 'does not count', pl: 'nie liczy się' },
  soon: { en: 'does not count yet', pl: 'jeszcze się nie liczy' },
  ahead: { en: 'still to come', pl: 'jeszcze przed Tobą' },
  row: { en: '% in a row', pl: '% z rzędu' },
  best: { en: 'best streak %', pl: 'najlepsza seria: %' },
  note: { en: 'Example numbers. A day counts after one minute of listening.', pl: 'Liczby przykładowe. Dzień liczy się po minucie słuchania.' },
};
const SAY = {
  empty: { en: 'A new week begins. Nothing is counted yet.', pl: 'Zaczyna się nowy tydzień. Licznik stoi na zerze.' },
  week: { en: 'You press play. Here a week takes seconds.', pl: 'Włączasz książkę. Tydzień mija tu w kilka sekund.' },
  seven: { en: 'Seven days in a row, and a new best streak.', pl: 'Siedem dni z rzędu i nowa najlepsza seria.' },
  more: { en: 'Your yearly goal and favorite hours are below.', pl: 'Niżej cel na rok i pory, gdy słuchasz najczęściej.' },
  pause: { en: 'Pause, and the numbers stand still.', pl: 'Pauza i licznik staje.' },
};

const two = (n) => String(n).padStart(2, '0');
const MARKUP = `
<div class="week__total">
  <p class="visually-hidden"></p>
  <p class="week__number display" aria-hidden="true"><span class="week__cell"></span><span class="week__colon">:</span><span class="week__cell"></span><span class="week__cell"></span><span class="week__seconds"><span class="week__colon">:</span><span class="week__cell"></span><span class="week__cell"></span></span></p>
  <p class="week__name" aria-hidden="true"></p>
</div>
<div class="week__chart">
  <p class="week__streak"><b></b> <span></span></p>
  <ul class="week__days">${'<li class="week__day"><span class="visually-hidden"></span><span class="week__bar" aria-hidden="true"><i></i></span><span class="week__letter" aria-hidden="true"></span><span class="week__today" aria-hidden="true"></span></li>'.repeat(7)}</ul>
</div>
<p class="week__note"><span></span></p>`;

export default function mount(ctx) {
  const { root, stage, slot, t, lang } = ctx;

  const panel = document.createElement('div');
  panel.className = 'week';
  panel.setAttribute('role', 'group');
  panel.innerHTML = MARKUP;
  const $ = (name) => panel.querySelector(`.week__${name}`);
  const spoken = panel.querySelector('.week__total > .visually-hidden');
  const cells = [...panel.querySelectorAll('.week__cell')];
  const [streak, best] = $('streak').children;
  const days = [...panel.querySelectorAll('.week__day')].map((el) => {
    const [text, bar, letter, today] = el.children;
    return { el, text, fill: bar.firstElementChild, letter, today };
  });
  $('note').prepend(createBars({ size: 18 }));
  slot('week').append(panel);

  const holder = document.createElement('div');
  holder.className = 'stage-phone';
  stage.append(holder);
  const phone = createPhone(holder, { screen: 'stats', fit: 'height', fitMargin: 112 });

  /* The phone rests at the week, not at the badge cards above it: those are the next chapter's. The screen and the cards arrive a moment later. */
  const list = () => phone.el.querySelector('.ap-view:not([inert]) .st-scroll');
  const scrollTo = (top, behavior = 'instant') => list()?.scrollTo({ top, behavior: ctx.reducedMotion() ? 'instant' : behavior });
  const topOf = (part) => Math.max(0, (list()?.querySelector(part)?.offsetTop ?? 0) - 12);
  const resting = new MutationObserver(() => scrollTo(topOf('.st-week')));
  resting.observe(phone.el, { childList: true, subtree: true });
  let late = 0;
  const rested = () => { resting.disconnect(); clearTimeout(late); };
  late = setTimeout(rested, 4000);
  phone.on('userinput', rested);
  phone.el.addEventListener('wheel', rested, { passive: true, once: true });

  /* ---- drawing: once a second while a book plays, not at all off screen ---- */

  const words = (seconds) => durationWords((key, ...args) => appTIn(lang(), key, ...args), seconds);
  let names = [];
  let onScreen = true;
  let drawn = null;
  function draw() {
    const s = listening.stats;
    if (!onScreen || s === drawn) return;
    drawn = s;
    const total = Math.floor(s.weekTotal);
    const digits = `${Math.floor(total / 3600)}${two(Math.floor(total / 60) % 60)}${two(total % 60)}`;
    setText(cells[0], digits.slice(0, -4)); // ten hours or more share the first cell, which grows once
    cells.slice(1).forEach((cell, i) => {
      setText(cell, digits.at(i - 4));
      setAttr(cell, 'data-one', digits.at(i - 4) === '1');
    });
    setText(spoken, `${t(TEXT.name)}: ${words(total)}.`);
    setText(streak, t(TEXT.row).replace('%', `${s.streak}\u00a0${appTIn(lang(), 'stats_days', s.streak)}`));
    setText(best, t(TEXT.best).replace('%', s.best));
    const longest = Math.max(1, ...s.week); // as in the app: the longest day fills its track
    days.forEach(({ el, text, fill, today }, i) => {
      const now = i === s.today;
      setAttr(el, 'data-today', now);
      setAttr(el, 'data-ahead', i > s.today);
      setText(today, now ? t(TEXT.today) : '');
      const y = `translateY(${((1 - s.week[i] / longest) * 100).toFixed(2)}%)`;
      if (fill.style.transform !== y) fill.style.transform = y;
      const name = now ? t(TEXT.todayIs).replace('%', names[i]) : names[i];
      setText(text, `${name}: ${t(s.counted[i] ? TEXT.counted : now ? TEXT.soon : i > s.today ? TEXT.ahead : TEXT.empty)}`);
    });
  }
  function drawText() {
    const monday = Date.UTC(2024, 0, 1);
    const inWeek = (weekday) => Array.from({ length: 7 }, (_, i) => new Intl.DateTimeFormat(lang(), { weekday, timeZone: 'UTC' }).format(monday + i * 86_400_000));
    names = inWeek('long');
    inWeek('narrow').forEach((letter, i) => setText(days[i].letter, letter));
    panel.setAttribute('aria-label', t(TEXT.name));
    setText($('name'), t(TEXT.week));
    setText($('note').lastElementChild, t(TEXT.note));
    drawn = null;
    draw();
  }
  drawText();
  ctx.onLang(drawText);
  listening.subscribe(draw);
  new IntersectionObserver((entries) => {
    onScreen = entries.at(-1).isIntersecting;
    draw();
  }, { rootMargin: '80px' }).observe(panel);

  /* ---- showcase ---- */

  /** One day of the week, from nothing to its whole time. */
  function pass(day, signal, sleep) {
    const upTo = (share) => listening.stage(DEMO.map((seconds, i) => (i < day ? seconds : i === day ? seconds * share : 0)), day);
    if (ctx.reducedMotion()) { upTo(1); return sleep(DAY); }
    return new Promise((resolve, reject) => {
      const began = performance.now();
      const step = (now) => {
        if (signal.aborted) { reject(signal.reason); return; }
        const share = Math.min(1, Math.max(0, (now - began) / DAY)); // time passes evenly
        upTo(share);
        if (share < 1) requestAnimationFrame(step); else resolve();
      };
      requestAnimationFrame(step);
    });
  }

  let was = null; // what the phone showed before a run
  ctx.showcase({
    watch: [panel],
    view: phone.el,
    async run(signal, { caption, sleep }) {
      rested();
      was = { screen: phone.screen, top: list()?.scrollTop ?? 0 };
      // Whoever takes over gets the visitor's own numbers back at once: the week was only an example.
      signal.addEventListener('abort', () => { listening.stage(null); scrollTo(list()?.scrollTop ?? 0); }, { once: true });
      let s = phone.script(signal);
      try {
        engine.setTimeScale(1);
        engine.pause();
        phone.closeSheet();
        phone.show('stats');
        scrollTo(topOf('.st-week'));
        listening.stage(DEMO.map(() => 0));
        caption(SAY.empty);
        await sleep(1300);
        await s.tap('mini-play');
        caption(SAY.week);
        await sleep(300);
        s.done(); // the finger lifts: the week is there to be watched
        for (let day = 0; day < 7; day++) await pass(day, signal, sleep);
        listening.stage(DEMO, 6, { counting: true });
        await sleep(700);
        caption(SAY.seven);
        await sleep(1900);
        scrollTo(topOf('.st-pair'), 'smooth');
        caption(SAY.more);
        await sleep(3000);
        scrollTo(topOf('.st-week'), 'smooth');
        await sleep(600);
        s = phone.script(signal);
        await s.tap('mini-play');
        caption(SAY.pause);
        await sleep(2600);
      } finally {
        s.done();
        listening.stage(null);
      }
    },
    reset() {
      if (!was) return; // stopped before it began
      const { screen, top } = was;
      was = null;
      listening.stage(null);
      phone.closeSheet();
      phone.show(screen);
      scrollTo(top);
    },
  });

  root.classList.add('is-ready');
}
