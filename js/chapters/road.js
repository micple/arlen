/** Chapter 10, "Only big buttons in the car": the phone in the app's own car mode. Nothing else on the stage. */
import { createPhone, engine } from '../app/index.js';
import { closeLayers } from './place.js';

const SAY = {
  open: { en: 'You tap the car icon at the top.', pl: 'Dotykasz ikony samochodu u góry ekranu.' },
  play: { en: 'One large button plays and pauses.', pl: 'Duży przycisk włącza i wstrzymuje książkę.' },
  skip: { en: 'The other two skip back and forward.', pl: 'Dwa pozostałe cofają i przewijają do przodu.' },
  exit: { en: '“Exit”, and the player is back.', pl: '„Wyjdź” i znów jest odtwarzacz.' },
  yours: { en: 'Your turn. Every button works.', pl: 'Teraz Ty. Każdy przycisk działa.' },
};

export default function mount(ctx) {
  const phone = createPhone(ctx.stage, { screen: 'car', fit: 'height', fitMargin: 112 });
  let was = null; // the screen the visitor had

  ctx.showcase({
    async run(signal, { caption, sleep }) {
      was = phone.screen;
      const s = phone.script(signal);
      try {
        engine.pause(); // so that the large button is seen to start the book
        closeLayers(phone);
        phone.show('player');
        await sleep(700);
        caption(SAY.open);
        await sleep(500);
        await s.tap('car');
        await sleep(1100);
        caption(SAY.play);
        await s.tap('play');
        await sleep(1900);
        caption(SAY.skip);
        await s.tap('skip-forward');
        await sleep(900);
        await s.tap('skip-back');
        await sleep(1100);
        caption(SAY.exit);
        await s.tap('car-exit');
        await sleep(1500);
        caption(SAY.yours);
      } finally {
        s.done();
      }
    },
    reset() {
      if (!was) return; // stopped before it began
      closeLayers(phone);
      phone.show(was);
      was = null;
    },
  });
}
