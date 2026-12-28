/** The three moving scenes of the folder demonstration (StartGuide.kt: FolderExample, ShelfExample, DemoTap): scene(el, page, t, lang) → draw(time), time from 0 to 1. */
import { icon, render, setText, upper } from '../index.js';

const NAMES = ['start_crime', 'start_fantasy', 'start_stories'];
const some = (n) => Math.min(1, Math.max(0, n));
const TAP = '<i class="sg-tap" data-tap></i>';
const book = (i) => `<i class="sg-book is-${i + 1}"></i>`;

/** Scenes 1 and 2: the folder with its subfolders. */
const folders = (t, page) => `
<span class="sg-folders"><span class="sg-folder is-main">${icon('folder', 24)}<b>${t('start_folder')}</b><span class="sg-tick" data-ref="tick">${icon('check', 20)}</span>${page ? '' : TAP}</span>
${NAMES.map((key, i) => `<span class="sg-folder is-sub is-${i}" data-sub>${icon('folder', 18)}<span>${t(key)}</span>${Array.from({ length: i === 2 ? 2 : 3 }, (_, j) => book((i + j) % 3)).join('')}</span>`).join('\n')}
<span class="sg-last${page ? ' is-button' : ''}">${page ? `<span data-ref="done">${icon('check', 18)}</span>${t('start_use')}${TAP}` : t('shelves_folder_count', 3)}</span></span>`;

/** Scene 3: from all the books to one shelf. */
const shelves = (t, lang) => `
<span class="sg-shelf"><span class="ap-eyebrow">${upper(lang, t('library_eyebrow'))}</span>
<span class="sg-switch"><span class="ap-t-title-large" data-ref="shelf"></span>${icon('down', 20)}${TAP}</span>
<span class="sg-stage"><span data-step="all"><span>${book(0)}${book(1)}${book(2)}</span>${t('shelves_book_count', 8)}</span>
<span data-step="list" class="sg-list">${NAMES.map((key, i) => `<span class="is-${i}"><i></i>${t(key)}</span>`).join('')}${TAP}</span>
<span data-step="one"><span data-ref="few">${book(2)}${book(1)}</span>${t('shelves_book_count', 2)}</span></span></span>`;

const down = (by) => `translateY(calc(var(--u) * ${by.toFixed(2)}))`;
/** A finger comes from below, presses and goes. */
function finger(mark, time, moment) {
  const off = (time - moment) * 7;
  mark.style.opacity = String(some(1 - Math.abs(off)));
  mark.style.transform = down(48 * Math.max(0, -off));
}

export function scene(el, page, t, lang) {
  const ui = render(el, page < 2 ? folders(t, page) : shelves(t, lang));
  const taps = [...el.querySelectorAll('[data-tap]')];
  if (page < 2) {
    const subs = [...el.querySelectorAll('[data-sub]')];
    return (time) => {
      ui.tick.style.opacity = page ? '1' : String(some((time - 0.28) * 7));
      subs.forEach((row, i) => {
        const there = page ? 1 : some((time - 0.3 - i * 0.12) * 7);
        row.style.opacity = String(there);
        row.style.transform = down(-16 * (1 - there));
      });
      if (ui.done) ui.done.hidden = time <= 0.66;
      finger(taps[0], time, page ? 0.43 : 0.28);
    };
  }
  const steps = [...el.querySelectorAll('[data-step]')];
  const third = el.querySelector('.sg-list > .is-2');
  return (time) => {
    const step = time < 0.24 ? 'all' : time < 0.66 ? 'list' : 'one';
    for (const x of steps) x.classList.toggle('is-on', x.dataset.step === step);
    setText(ui.shelf, t(step === 'one' ? 'start_stories' : 'shelf_main_name'));
    third.style.transform = `translateX(calc(var(--u) * ${(8 * some((time - 0.4) * 6)).toFixed(2)}))`;
    ui.few.style.opacity = String(some((time - 0.66) * 7));
    finger(taps[0], time, 0.21);
    finger(taps[1], time, 0.58);
  };
}
