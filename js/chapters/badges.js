/**
 * Chapter 13, "Earn points, levels and ranks": the Stats tab, resting at its badge cards. The demonstration opens the seal that waits for
 * the prepared listener, then goes on to the collection and to one riddle. It never answers a riddle: a visitor may want to.
 */
import { createPhone } from '../app/index.js';
import { recordFor, storyOf } from '../app/story/record.js';

const RIDDLE = 47; // followed by the prepared listener, so it stands under "On the trail"
const ALONE = new Set(['player', 'library', 'whatnext', 'stats', 'profile']); // screens that open without being told anything

const SAY = {
  start: { en: 'There is a new badge under the seal.', pl: 'Pod pieczęcią jest nowa odznaka.' },
  open: { en: 'It is one of the secrets, worth 100 points.', pl: 'To jeden z sekretów, wart 100 punktów.' },
  level: { en: 'And that takes you up a level.', pl: 'I masz kolejny poziom.' },
  all: { en: 'That makes 50 achievements and 50 secrets.', pl: 'Razem jest 50 osiągnięć i 50 sekretów.' },
  secrets: { en: 'The other secrets are not talking yet.', pl: 'Reszta sekretów na razie milczy.' },
  riddle: { en: 'The riddle points to a book. Guess which.', pl: 'Zagadka prowadzi do książki. Zgadnij, do której.' },
};

export default function mount(ctx) {
  const { root, stage } = ctx;
  const holder = document.createElement('div');
  holder.className = 'stage-phone';
  stage.replaceChildren(holder);
  const phone = createPhone(holder, { screen: 'stats', fit: 'height', fitMargin: 112 });

  const list = () => phone.el.querySelector('.ap-view:not([inert]) .st-scroll');
  /** The badge cards at the top of the screen. */
  const toCards = (behavior = 'instant') => {
    const cards = list()?.querySelector('.st-story');
    if (cards) list().scrollTo({ top: cards.offsetTop - 12, behavior: ctx.reducedMotion() ? 'instant' : behavior });
  };
  // The Stats screen and its cards arrive a moment after the phone.
  const resting = new MutationObserver(() => toCards());
  resting.observe(phone.el, { childList: true, subtree: true });
  let late = 0;
  const rested = () => { resting.disconnect(); clearTimeout(late); };
  late = setTimeout(rested, 4000);
  phone.on('userinput', rested);
  phone.el.addEventListener('wheel', rested, { passive: true, once: true });

  let was = null; // what the phone showed before a run
  ctx.showcase({
    view: phone.el,
    async run(signal, { caption }) {
      rested();
      was = { screen: phone.screen, top: list()?.scrollTop ?? 0 };
      const s = phone.script(signal);
      try {
        // The visitor may have opened the seal, hidden the badges or cleared the history: for as long as this runs, it waits.
        const story = storyOf(phone);
        if (!story.shown || !story.sealed.length || story.base !== 'listener') {
          recordFor(phone).set({ base: 'listener', opened: {}, mode: 'brief', visibleMode: 'brief', counter: true });
        }
        const { tracked } = recordFor(phone).state;
        if (!tracked.includes(RIDDLE)) recordFor(phone).set({ tracked: [...tracked.slice(0, 2), RIDDLE] });
        phone.closeSheet();
        phone.show('stats');
        toCards();
        caption(SAY.start);
        await s.wait(1500);
        await s.tap('story-seals');
        await s.wait(900);
        await s.tap('story-open-seal');
        await s.wait(700);
        caption(SAY.open);
        await s.wait(2300);
        caption(SAY.level);
        await s.wait(1700);
        await s.tap('story-done');
        await s.wait(500);
        await s.tap('story-collection');
        caption(SAY.all);
        await s.wait(1500);
        await s.tap('story-tab-1');
        caption(SAY.secrets);
        await s.wait(1700);
        await s.tap(`[data-act="story-trail"][data-id="${RIDDLE}"]`);
        await s.wait(600);
        await s.tap('story-hint');
        caption(SAY.riddle);
        await s.wait(3400);
      } finally { s.done(); }
    },
    reset() {
      if (!was) return;
      const { screen, top } = was;
      was = null;
      phone.closeSheet();
      phone.show(ALONE.has(screen) ? screen : 'stats');
      if (screen === 'stats') list()?.scrollTo({ top, behavior: 'instant' }); else toCards();
    },
  });

  root.classList.add('is-ready');
}
