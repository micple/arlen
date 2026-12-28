/**
 * "Learn the app" (OnboardingUi.kt: LearnAppScreen): nine lessons and three shortcuts, each with a moving example, the welcome
 * again, the first-use tips again. phone.show('learn', { from: 'settings' | 'profile' | 'library', lesson: 1…9 | 'study' | 'fiction' | 'favorites' })
 * The examples (js/app/learn/) load when the first one opens. Notes: docs/spec2/api-learn.md.
 */
import '../library/strings.js';
import { announce, canShow, engine, icon, onTap, registerScreen, render, setAttr, setText } from '../index.js';
import { follow } from '../library/parts.js';
import { ALL, libraryFor, organizer, shelfName } from '../library/store.js';
import { guide, startWalk } from '../guide.js';

/** Lesson → where its button leads, and its example. The texts are learn_l1_… to learn_l9_…. */
const LESSONS = [['sources', 'import'], ['shelves', 'shelves'], ['organize', 'categories'], ['organize', 'tags'], ['player', 'player'], ['player', 'speed'], ['library', 'resume'], ['search', 'search'], ['player', 'timer']];
const RECIPES = [['study', '#7A9B7A'], ['fiction', '#8B7CD9']];
const ACTIONS = { sources: 'learn_l1_action', shelves: 'learn_l2_action', detail: 'learn_l3_action', library: 'onboarding_primary_open_library', search: 'learn_l8_action', player: 'learn_l5_action' };
const linesOf = (n) => (n === 1 ? ['learn_l1_line_1', 'start_sort_detail', 'learn_l1_line_2'] : [`learn_l${n}_line_1`, `learn_l${n}_line_2`]);

/** The app offers the next possible step when a lesson's own is not there yet: its button, and its words. */
function buttonOf(goal, first, hasPlayer, hasContinue) {
  if (goal === 'library' && !hasContinue) return hasPlayer ? 'player' : first;
  if (goal === 'player' && !hasPlayer) return first;
  if (goal === 'organize' && first !== 'detail') return first;
  return goal;
}

const memory = new WeakMap(); // phone → what is open; kept when the language changes or a demonstration borrows the phone

registerScreen('learn', {
  mount(el, phone, opts) {
    const { t } = phone;
    const lib = libraryFor(phone);
    if (!memory.has(phone)) memory.set(phone, { from: null, open: null, choosing: null, reset: false, demo: {} });
    const mine = memory.get(phone);
    if (opts.from) mine.from = opts.from;
    const resume = t('detail_resume');
    const example = (id) => `<button type="button" class="ap-btn ap-text-btn gu-example" data-act="example-${id}" aria-expanded="false"></button>`;
    const row = (act, title, detail, glyph = '') => `<button type="button" class="gu-row" data-act="${act}">${glyph}<span><span>${t(title)}</span><span data-detail>${t(detail)}</span></span>${icon('chevron-right', 15)}</button>`;
    const ui = render(el, `
<div class="gu">
  <div class="gu-head"><button type="button" class="ap-btn ap-circle" data-act="learn-back" data-ref="back" aria-label="${t('onboarding_back')}">${icon('back', 20)}</button>
    <div><p class="gu-title ap-serif">${t('learn_app_title')}</p><p class="gu-sub">${t('learn_app_detail')}</p></div></div>
  <div class="gu-scroll" data-scroll data-ref="scroll">
    <button type="button" class="ap-btn ap-text-btn gu-again" data-act="learn-last" data-ref="again" hidden></button>
    ${LESSONS.map((_, i) => `<div class="gu-lesson"><button type="button" class="ap-btn gu-lesson-head" data-act="lesson-${i + 1}" aria-expanded="false"><span class="gu-number">0${i + 1}</span><span class="gu-lesson-name"><span class="ap-serif">${t(`learn_l${i + 1}_title`)}</span><span class="gu-seen" hidden>${t('preview_opened')}</span></span>${icon('down', 18)}</button>
    <div class="gu-lesson-body" hidden><div class="gu-demo"></div><div>${linesOf(i + 1).map((key) => `<p class="gu-line">${t(key, resume)}</p>`).join('')}<button type="button" class="ap-btn gu-try" data-act="try-${i + 1}"><span></span>${icon('chevron-right', 16)}</button></div></div></div>`).join('')}
    <p class="gu-caps is-recipes">${t('learn_recipes')}</p>
    <button type="button" class="gu-panel" data-act="learn-choose-shelf" data-ref="choose" aria-expanded="false"><span><span>${t('library_collections')}</span><span class="gu-value" data-ref="shelf"></span></span>${icon('down', 18)}</button>
    <div role="radiogroup" aria-label="${t('shelves_choose')}" data-ref="shelves" hidden></div>
    ${RECIPES.map(([id, color]) => `<div class="gu-card" data-recipe="${id}"><div class="gu-about"><i style="background:${color}" aria-hidden="true"></i><div><p class="ap-serif">${t(`learn_recipe_${id}_name`)}</p><p>${t(`learn_recipe_${id}_detail`, resume)}</p></div></div>
      <div class="gu-acts">${example(id)}<span class="gu-added" hidden>${t('learn_added')}</span><button type="button" class="ap-btn ap-text-btn gu-mono" data-act="learn-add-${id}" hidden></button></div></div><div class="gu-demo" data-for="${id}" hidden></div>`).join('')}
    <div class="gu-card is-favorites">${row('learn-favorites', 'learn_recipe_favorites_name', 'learn_recipe_favorites_detail', icon('heart', 20))}${example('favorites')}</div><div class="gu-demo" data-for="favorites" hidden></div>
    <p class="gu-caps is-over">${t('learn_start_over')}</p>
    ${row('restart-walk', 'learn_restart_walk', 'onboarding_walk_detail')}
    ${row('reset-tips', 'learn_reset_tips', 'learn_reset_tips_detail')}
  </div>
</div>`);
    const on = (act, fn) => onTap(el.querySelector(`[data-act="${act}"]`), fn);
    /** The library, or what stands for it before a folder is chosen. */
    const home = () => phone.show(lib.state.folders ? 'library' : 'empty');
    const parent = () => mine.from ?? (canShow('profile') ? 'profile' : 'settings');
    const leave = () => { memory.delete(phone); };
    const back = () => {
      const from = parent();
      leave();
      phone.show(from);
      return true;
    };
    onTap(ui.back, back);

    const go = {
      sources: () => phone.navigate('sources', { from: 'library' }),
      shelves() { home(); phone.openSheet('shelf-switcher'); },
      detail(more) {
        const [book] = lib.view(engine.state).books;
        if (book) phone.navigate('book', { bookId: book.id, ...more });
      },
      /** The book's page, at its categories and tags. */
      organize() {
        const reveal = () => {
          const view = phone.el.querySelector('.ap-view[data-screen="book"]');
          const mark = view?.querySelector('[data-tip-place="t2"]')?.previousElementSibling;
          const list = mark?.closest('[data-scroll]');
          if (!list) return;
          const box = list.getBoundingClientRect();
          const bar = view.querySelector('[role="tablist"]')?.getBoundingClientRect().height ?? 0; // it stays at the top
          list.scrollTop += (mark.getBoundingClientRect().top - box.top - bar) / (box.height / list.clientHeight || 1) - 12;
        };
        const off = phone.on('screen', ({ name }) => { off(); if (name === 'book') queueMicrotask(reveal); });
        go.detail({ tab: 'about' });
      },
      player: () => phone.show('player'),
      /** From the top of the list, as far down as the Continue card needs. */
      library() {
        home();
        const list = phone.el.querySelector('.ap-view[data-screen="library"] [data-scroll]');
        const card = list?.querySelector('[data-ref="continue"]');
        if (!card || card.hidden) return;
        list.scrollTop = Math.min(card.offsetTop, Math.max(0, card.offsetTop + card.offsetHeight - list.clientHeight));
      },
      favorites() { lib.selectShelf(ALL); lib.clearFilters(); lib.set({ favorites: true }); home(); },
      search() { lib.set({ everywhere: true, query: '' }); phone.show('search', { from: 'library' }); },
    };
    const lead = (goal) => { leave(); go[goal](); };

    /* ---- one example at a time: a lesson's or a shortcut's ---- */

    let demo = null; // the open one
    let asked = 0;
    async function openDemo(host, name, reveal) {
      const turn = ++asked;
      const player = await import('../learn/player.js').catch(() => null);
      if (!player || turn !== asked || !host.isConnected) { if (!player) host.hidden = true; return; }
      if (mine.demo.name !== name) mine.demo = { name };
      const opened = await player.openDemo(host, phone, name, { memory: mine.demo });
      if (turn !== asked) { opened?.destroy(); return; }
      demo = opened;
      if (reveal) demo?.reveal();
    }
    /** id: 1…9, 'study', 'fiction', 'favorites' or null. */
    function open(id, { reveal = true, first = false } = {}) {
      if (!first && mine.open === id) return;
      asked++;
      demo?.destroy();
      demo = null;
      if (!first) mine.demo = {};
      mine.open = id;
      draw();
      if (id === null) return;
      const host = typeof id === 'number' ? lessons[id - 1].body.firstElementChild : el.querySelector(`.gu-demo[data-for="${id}"]`);
      openDemo(host, typeof id === 'number' ? LESSONS[id - 1][1] : id, reveal);
    }

    const lessons = [...el.querySelectorAll('.gu-lesson')].map((box, i) => {
      const [head, body] = box.children;
      const button = body.querySelector('.gu-try');
      const lesson = { head, body, button, goal: LESSONS[i][0] };
      onTap(head, () => {
        const opening = mine.open !== i + 1;
        if (opening) guide.viewLesson(`l${i + 1}`);
        open(opening ? i + 1 : null);
      });
      onTap(button, () => lead(lesson.goal));
      return lesson;
    });
    onTap(ui.again, () => {
      const n = Number(guide.state.last?.slice(1));
      if (!n) return;
      open(n);
      if (!phone.scripting) lessons[n - 1].head.focus({ preventScroll: true });
    });
    const examples = [...RECIPES.map(([id]) => id), 'favorites'].map((id) => {
      const button = el.querySelector(`[data-act="example-${id}"]`);
      onTap(button, () => open(mine.open === id ? null : id));
      return { id, button, host: el.querySelector(`.gu-demo[data-for="${id}"]`), name: t(`learn_recipe_${id}_name`), was: null };
    });

    /* ---- the shortcuts' shelf ---- */

    const eligible = () => lib.allShelves(engine.state).filter((x) => !x.system && x.id !== lib.state.removing?.id);
    onTap(ui.choose, () => {
      if (!eligible().length) { lead('shelves'); return; }
      mine.choosing = mine.choosing ? null : lib.activeShelf().id;
      draw();
      if (mine.choosing && !phone.scripting) ui.shelves.querySelector('[tabindex="0"]')?.focus({ preventScroll: true });
    });
    let listed = '';
    function drawShelves(all, active) {
      const key = all.map((x) => `${x.id}|${shelfName(phone, x)}`).join();
      if (listed !== key) {
        listed = key;
        ui.shelves.textContent = '';
        for (const shelf of all) {
          const button = document.createElement('button');
          button.type = 'button';
          button.className = 'ap-pick gu-radio';
          button.dataset.act = `learn-shelf-${shelf.id}`;
          button.dataset.shelf = shelf.id;
          button.setAttribute('role', 'radio');
          button.innerHTML = '<i class="ap-ring" aria-hidden="true"></i><span></span>';
          setText(button.lastElementChild, shelfName(phone, shelf));
          onTap(button, () => {
            mine.choosing = null;
            const same = lib.activeShelf().id === shelf.id;
            ui.choose.focus({ preventScroll: true });
            if (same) draw(); else lib.selectShelf(shelf.id);
          });
          ui.shelves.append(button);
        }
        ui.shelves.onkeydown = (event) => {
          const step = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[event.key];
          if (!step) return;
          event.preventDefault();
          const buttons = [...ui.shelves.children];
          buttons.at((buttons.indexOf(event.target) + step) % buttons.length).focus();
        };
      }
      [...ui.shelves.children].forEach((button, i) => {
        const chosen = button.dataset.shelf === active?.id;
        setAttr(button, 'aria-checked', String(chosen));
        setAttr(button, 'tabindex', chosen || (!active && i === 0) ? '0' : '-1');
      });
    }

    const recipes = RECIPES.map(([id, color]) => {
      const card = el.querySelector(`[data-recipe="${id}"]`);
      const add = card.querySelector('.gu-mono');
      const name = t(`learn_recipe_${id}_name`);
      onTap(add, () => {
        const shelf = lib.activeShelf();
        const had = document.activeElement === add;
        if (!shelf.system) { organizer.createCategory({ name, shelfId: shelf.id, color }); announce({ text: `${name}: ${t('learn_added')}`, lang: phone.el.lang }); }
        if (had) card.querySelector('.gu-example').focus({ preventScroll: true });
      });
      return { name, add, added: card.querySelector('.gu-added') };
    });
    on('learn-favorites', () => lead('favorites'));
    on('restart-walk', () => {
      const from = parent();
      leave();
      startWalk(phone, 1, from);
    });
    on('reset-tips', () => { guide.resetTips(); mine.reset = true; draw(); announce({ text: t('learn_reset_tips_done'), lang: phone.el.lang }); });

    function draw() {
      const v = lib.view(engine.state);
      const first = v.books.length ? 'detail' : lib.state.folders && lib.allShelves(engine.state)[0].bookIds.length ? 'search' : 'sources';
      const { lessons: viewed, last } = guide.state;
      setAttr(ui.again, 'hidden', !last || mine.open !== null);
      if (last) setText(ui.again, `${t('preview_resume_lesson')} · ${t(`learn_${last}_title`)}`);
      lessons.forEach((lesson, i) => {
        const { head, body, button } = lesson;
        const opened = mine.open === i + 1;
        const known = viewed.includes(`l${i + 1}`);
        setAttr(head, 'aria-expanded', String(opened));
        head.classList.toggle('is-viewed', known);
        head.querySelector('.gu-seen').hidden = !known || opened;
        body.hidden = !opened;
        lesson.goal = buttonOf(LESSONS[i][0], first, v.mini, Boolean(v.resume));
        setText(button.firstElementChild, t(lesson.goal !== LESSONS[i][0] || i === 6 ? ACTIONS[lesson.goal] : `learn_l${i + 1}_action`));
      });
      for (const shortcut of examples) {
        const { id, button, host, name } = shortcut;
        const opened = mine.open === id;
        host.hidden = !opened;
        if (shortcut.was === opened) continue;
        shortcut.was = opened;
        const label = t(opened ? 'action_dismiss' : 'preview_see_example');
        button.innerHTML = icon(opened ? 'close' : 'play', 14);
        button.append(Object.assign(document.createElement('span'), { textContent: label }));
        setAttr(button, 'aria-label', t('sources_summary', label, name));
        setAttr(button, 'aria-expanded', String(opened));
      }
      const all = eligible();
      const active = all.find((x) => x.id === v.shelf.id) ?? null;
      const choosing = mine.choosing === v.shelf.id && all.length > 0;
      setText(ui.shelf, active ? shelfName(phone, active) : t('shelves_choose'));
      ui.shelves.hidden = !choosing;
      setAttr(ui.choose, 'aria-expanded', String(choosing));
      drawShelves(all, active);
      for (const { name, added, add } of recipes) {
        const exists = Boolean(active) && organizer.categories.some((c) => c.shelfId === active.id && c.name.toLowerCase() === name.toLowerCase());
        added.hidden = !active || choosing || !exists;
        add.hidden = !active || choosing || exists;
        if (!active) continue;
        setText(add, `${t('preview_add_category')} · ${shelfName(phone, active)}`);
        setAttr(add, 'aria-label', t('sources_summary', add.textContent, name));
      }
      if (mine.reset) setText(el.querySelector('[data-act="reset-tips"] [data-detail]'), t('learn_reset_tips_done'));
    }

    if (opts.lesson) { // once: not again when the language changes
      const asked1 = Number(opts.lesson) || opts.lesson;
      delete opts.lesson;
      if (typeof asked1 === 'string' || LESSONS[asked1 - 1]) {
        if (typeof asked1 === 'number') guide.viewLesson(`l${asked1}`);
        mine.open = asked1;
        mine.demo = {};
      }
    }
    open(mine.open, { first: true });
    const off = follow(lib, draw);
    const offGuide = guide.subscribe(draw);
    return {
      update(state, prev) { if (!prev || prev.books !== state.books || prev.bookId !== state.bookId) draw(); },
      unmount() { off(); offGuide(); asked++; demo?.destroy(); },
      back,
    };
  },
});
