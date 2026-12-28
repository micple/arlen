/**
 * The window of the free audiobooks (PublicBrowserHost.kt): a bar, one of five pages, a message, and the strip of a playing sample.
 * Opened through hooks.js, or phone.show('catalog', { page, shelfId, recording, from, back }):
 *   page       'home' (at first) | 'start' | 'downloads' | 'settings' | 'recording'
 *   recording  a recording's id, 'lv:4751', for that page
 *   from, back the screen that Back leads to, and its options
 * kit.html?only=catalog&book=<one of the pages or a recording's id> opens each of them.
 * The pages stand one on another in opts.session, so Android's chooser and a change of language find everything as it was.
 */
import './catalog.strings.js';
import { engine, icon, registerScreen } from '../index.js';
import { ALL, libraryFor } from '../library/store.js';
import { styles } from '../styles.js';
import { hostedAs, index, titleOf } from './data.js';
import { button, circle, heading, make } from './pieces.js';
import { downloadsPage, settingsPage } from './queue.js';
import { homePage, startPage } from './home.js';
import { openConfirmation, recordingPage } from './recording.js';
import { downloadsOf } from './store.js';

await styles('catalog');

const PAGES = { start: startPage, home: homePage, recording: recordingPage, downloads: downloadsPage, settings: settingsPage };
const MESSAGE_MS = 5500;

function begin({ page, recording, shelfId = null, bookId }) {
  if (!page && /^(lv|wl):/.test(bookId ?? '')) { page = 'recording'; recording = bookId; } // kit.html
  if (!page) page = PAGES[bookId] ? bookId : 'home';
  return {
    stack: [page === 'recording' ? { page, id: recording } : { page }],
    shelfId, query: '', genres: [], others: false,
    sampling: null, sampled: false, // { id, title } of the recording played last; a sample of this visit may have paused a book
    message: null, confirm: null, picking: false,
  };
}

registerScreen('catalog', {
  mount(el, phone, opts) {
    const { t } = phone;
    const s = opts.session ??= begin(opts);
    const lib = libraryFor(phone);
    const dl = downloadsOf(lib);
    const bar = make('div', 'cat-top');
    const pages = make('div', 'cat-pages');
    const message = make('div', 'cat-message');
    const strip = make('div', 'cat-strip');
    message.setAttribute('role', 'status');
    message.hidden = true;
    el.append(make('div', 'cat', [bar, pages, message, strip]));

    const drawn = []; // the same as s.stack: { el, refresh(), step?(), slot? }
    let timer = 0;
    let gone = false;
    const top = () => s.stack.at(-1);

    const ctx = {
      phone, t, s, lib, dl, opts,
      push(entry) { s.stack.push(entry); draw(); },
      back,
      /** Back to the list this visit began with, or a fresh one. */
      findBooks() {
        const at = s.stack.findLastIndex((x) => x.page === 'home' || x.page === 'start');
        s.stack = at < 0 ? [{ page: 'home' }] : s.stack.slice(0, at + 1);
        draw();
      },
      queue() { stop(); hush(); if (s.stack.at(-2)?.page === 'downloads') back(); else if (top().page !== 'downloads') ctx.push({ page: 'downloads' }); },
      settings() { stop(); if (s.stack.at(-2)?.page === 'settings') back(); else if (top().page !== 'settings') ctx.push({ page: 'settings' }); },
      /** 'loading' or 'playing' while this recording's sample is on. */
      sampling: (id) => (engine.state.sample && s.sampling?.id === id && engine.state.sample.bookId === hostedAs(id) ? engine.state.sample.phase : null),
      /** Straight from the visitor's press: without one the engine keeps a sample silent. */
      toggleSample(work, recording) {
        if (ctx.sampling(recording.id)) { stop(); return; }
        const own = hostedAs(recording.id);
        if (!own) { stop(); phone.handOver('not-hosted'); return; }
        s.sampling = { id: recording.id, title: titleOf(work) };
        s.sampled = true;
        engine.playSample(own);
      },
      say(key, action = null) { s.message = { key, action }; showMessage(); },
      /** After the first confirmation: the library, with all its books. */
      toLibrary() { leave(); lib.selectShelf(ALL); phone.show('library'); },
      /** Android's folder chooser. Whatever comes of it, the same page stands here again. */
      pickFolder(done) {
        s.picking = true;
        const again = () => phone.show('catalog', opts);
        phone.show('picker', { onChoose: (name) => { done(name); again(); }, onBack: again });
      },
      /** The page has chosen another reader. */
      changed: () => drawBar(),
    };

    /* ---- pages ---- */

    const take = () => { const page = drawn.pop(); page.leave?.(); page.destroy?.(); page.el.remove(); };
    function draw() {
      while (drawn.length && drawn.at(-1).entry !== s.stack[drawn.length - 1]) take();
      for (const page of drawn) if (!page.el.hidden && page.entry !== top()) { page.leave?.(); page.el.hidden = true; }
      while (drawn.length < s.stack.length) {
        const entry = s.stack[drawn.length];
        const page = PAGES[entry.page](ctx, entry);
        page.entry = entry;
        page.el.classList.add('cat-page');
        page.el.dataset.page = entry.page;
        page.el.hidden = true;
        pages.append(page.el);
        drawn.push(page);
      }
      const page = drawn.at(-1);
      page.el.hidden = false;
      page.enter?.();
      refresh();
    }
    const refresh = () => { drawn.at(-1).refresh?.(); drawBar(); showStrip(); showMessage(); };

    function back() {
      if (top().page === 'home' && s.query) { drawn.at(-1).clear(); return true; }
      if (s.stack.length > 1) { s.stack.pop(); draw(); return true; }
      leave();
      phone.show(opts.from ?? 'library', opts.back ?? {});
      return true;
    }
    function leave() { stop(); gone = true; }
    function stop() { if (s.sampling && engine.state.sample) engine.stopSample(); }

    /* ---- the bar ---- */

    let barKey = '';
    function drawBar() {
      const { page } = top();
      const own = page === 'downloads' || page === 'settings';
      const pending = dl.jobs.length;
      const queueName = t(dl.ready.length ? 'catalog_downloaded' : 'catalog_queue');
      const chosen = page === 'recording' && top().chosen;
      const place = page === 'downloads' ? queueName : page === 'settings' ? t('catalog_settings')
        : page === 'home' ? t(s.stack[0].page === 'start' ? 'ux_browse_start_title' : 'tab_library')
          : chosen && index() ? index().libraries[chosen.slice(0, 2)].name : t('catalog_title');
      const resume = page === 'recording' && canResume();
      const key = [page, place, resume, pending, dl.any].join('|');
      if (key === barKey) return;
      barKey = key;
      const parts = [
        circle('catalog-back', t('onboarding_back'), icon('back', 20), back),
        own ? heading(place, 23, 'cat-place') : make('p', 'cat-place cat-facts is-quiet ap-clamp-2', place),
        resume && circle('catalog-resume-book', t('catalog_resume_book'), icon('play', 20), () => engine.resumeInterrupted()),
        page === 'downloads' && pending > 0 && circle('queue-find', t('catalog_find'), icon('search', 20), ctx.findBooks),
        page === 'downloads' && circle('catalog-settings', t('catalog_settings'), icon('settings', 20), ctx.settings),
      ];
      if (!own && dl.any) {
        const label = pending ? `${queueName}, ${t('ux_get_pending', pending)}` : queueName;
        const go = pending ? button('catalog-queue', 'cat-count', pending > 99 ? '99+' : String(pending), ctx.queue, icon('download', 18)) : circle('catalog-queue', label, icon('download', 20), ctx.queue);
        go.setAttribute('aria-label', label);
        parts.push(go);
      }
      bar.replaceChildren(...parts.filter(Boolean));
    }

    /* ---- message and sample ---- */

    const canResume = () => s.sampled && engine.state.interrupted !== null;
    function hush() { s.message = null; showMessage(); }
    let shown = null;
    function showMessage() {
      const own = drawn.at(-1)?.slot; // the recording page keeps it above its button
      if (own && message.parentNode !== own) own.append(message); else if (!own && message.parentNode !== strip.parentNode) strip.before(message);
      if (s.message?.action === 'resume' && !dl.state.paused) s.message = null;
      if (shown === s.message) return;
      shown = s.message;
      clearTimeout(timer);
      message.replaceChildren();
      message.hidden = !shown;
      if (!shown) return;
      const { key, action } = shown;
      message.append(make('span', '', t(key)));
      if (action === 'resume') message.append(button('catalog-message-action', 'ap-text-btn', t('catalog_resume_all'), () => { hush(); dl.pauseAll(false); }));
      if (action === 'queue') message.append(button('catalog-message-action', 'ap-text-btn', t(dl.ready.length ? 'ux_net_open_downloads' : 'listen_show_queue'), ctx.queue));
      message.append(circle('catalog-message-close', t('action_close'), icon('close', 18), hush, ''));
      if (action !== 'resume') timer = setTimeout(hush, MESSAGE_MS);
    }

    let stripKey = '-';
    function showStrip() {
      const away = top().page === 'recording'; // it has its own button: a strip would move "Download" under the finger
      const phase = !away && s.sampling ? ctx.sampling(s.sampling.id) : null;
      const resume = !away && canResume();
      const key = phase || resume ? `${phase}|${resume}|${s.sampling?.id}` : '';
      if (key === stripKey) return;
      stripKey = key;
      strip.hidden = !key;
      strip.replaceChildren(...[
        phase && (() => {
          const stopIt = button('catalog-stop', 'cat-stop', '', stop, phase === 'loading' ? '<i class="ap-spinner" style="--size:16px"></i>' : '<i class="cat-square"></i>');
          stopIt.append(make('span', '', [make('b', 'ap-ellipsis', s.sampling.title), make('span', '', t('catalog_stop'))]));
          return stopIt;
        })(),
        resume && button('catalog-resume-book', 'ap-text-btn ap-with-icon', t('catalog_resume_book'), () => engine.resumeInterrupted(), icon('play', 18)),
      ].filter(Boolean));
    }

    /* ---- wiring ---- */

    const offs = [
      dl.subscribe((what) => { if (gone) return; if (what === 'change') refresh(); else if (phone.visible) drawn.at(-1).step?.(); }),
      engine.on('sample-end', ({ reason }) => { if (reason === 'failed' && s.sampling && !gone) ctx.say('catalog_no_sample'); }),
    ];
    draw();
    if (s.confirm && s.picking) queueMicrotask(() => { if (phone.screen === 'catalog' && s.confirm) openConfirmation(ctx); });
    s.picking = false;

    let heard = '';
    return {
      back,
      update(state) {
        const key = `${state.sample?.bookId}|${state.sample?.phase}|${state.interrupted}`;
        if (key === heard || gone) return;
        heard = key;
        refresh();
      },
      unmount() {
        clearTimeout(timer);
        for (const off of offs) off();
        for (const page of drawn) { page.leave?.(); page.destroy?.(); }
        if (!gone) stop();
      },
    };
  },
});
