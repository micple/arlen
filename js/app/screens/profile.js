/**
 * The "You" tab (K/ui/ProfileScreen.kt), as this build shows it: no account, no plan to buy. Notes: docs/spec2/api-stats.md.
 * phone.show('profile')
 */
import {
  announce, engine, icon, markLang, messageLine, onTap, registerScreen, render, setAttr, setDisabled, setText, timeLabel, upper,
} from '../index.js';
import { BOOKMARK_NAME_MAX } from '../engine.js';
import { durationLabel, mountShell, progressBar } from '../library/parts.js';
import { libraryFor } from '../library/store.js';
import { GOAL_MAX, NAME_MAX, profile } from '../profile.js';
import { mayPlay } from '../play.js';
import { styles } from '../styles.js';
import { listening, storyPart } from './stats.js';
import { queue } from './whatnext/queue.js';
import './profile.strings.js';

await styles('profile');

const MESSAGE_MS = 7000; // the engine's messages stay as long
/** The app's messages that belong to what can be done here. */
const MESSAGES = ['message_bookmark_deleted', 'message_bookmark_renamed', 'listen_restored', 'listen_restore_conflict'];

const entry = (act, glyph, title, chevron = 'chevron-right') => `<button type="button" class="pr-card pr-entry" data-act="${act}" data-ref="${act.replaceAll('-', '_')}">
  <span class="pr-tile" aria-hidden="true">${icon(glyph, 20)}</span><span class="pr-entry-text"><b>${title}</b><span></span></span>${icon(chevron, 20)}</button>`;

const markup = (t) => `<div class="lib pr">
  <div class="lib-window">
    <div class="pr-scroll" data-scroll data-ref="scroll" tabindex="0" role="group" aria-label="${t('tab_profile')}">
      <div class="pr-who">
        <button type="button" class="ap-btn ap-circle ap-plain pr-gear" data-act="profile-settings-shortcut" data-ref="gear" aria-label="${t('ux_player_app_settings')}">${icon('settings', 20)}</button>
        <span class="pr-face ap-serif" aria-hidden="true" data-ref="face"></span>
        <p class="pr-name ap-t-headline-small" data-ref="name"></p>
        <div class="pr-rank" data-ref="rank"></div>
        <p class="pr-small" data-ref="summary"></p>
        <button type="button" class="ap-btn ap-text-btn" data-act="edit-profile" data-ref="edit" aria-haspopup="dialog">${t('profile_edit_local')}</button>
      </div>
      <div class="pr-card pr-goal"><p class="ap-eyebrow">${t('story_book_goal')}</p><p class="pr-goal-now ap-t-title-large" data-ref="goal"></p><div class="pr-line" data-ref="line"></div><p class="pr-small" data-ref="heard"></p></div>
      <div class="pr-badges" data-ref="badges"></div>
      ${entry('profile-learn', 'learn', t('learn_app_title'))}
      ${entry('profile-folders', 'folder', t('settings_folders'))}
      ${entry('profile-downloads', 'storage', t('catalog_settings'))}
      ${entry('profile-bookmarks', 'bookmark', t('detail_tab_bookmarks'), 'down')}
      <div class="pr-list" data-ref="marks" hidden></div>
      ${entry('profile-settings', 'settings', t('ux_player_app_settings'))}
      ${entry('profile-covers', 'grid', t('cover_gallery'))}
      ${entry('profile-car-options', 'equalizer', t('profile_car_defaults'), 'down')}
      <div class="pr-card pr-car" data-ref="car" hidden>
        <p class="pr-strong">${t('profile_bluetooth_auto_launch')}</p>
        <p class="pr-tiny">${t('profile_bluetooth_permission_detail')}</p>
        <button type="button" class="ap-btn ap-outlined" data-act="allow-bluetooth" data-ref="bluetooth">${t('profile_allow_bluetooth')}</button>
        <button type="button" class="ap-btn ap-text-btn" data-act="profile-skip-settings" data-ref="skip">${t('profile_skip_settings')}</button>
      </div>
      ${entry('profile-car-mode', 'car', t('profile_car_mode'))}
    </div>
  </div>
  <div data-ref="shell"></div>
</div>`;

const opened = new WeakMap(); // phone → { marks, car }: which parts stand open, also after a visit to another screen
let fieldId = 0;

registerScreen('profile', {
  mount(el, phone) {
    const { t, lang } = phone;
    const ui = render(el, markup(t));
    const shell = mountShell(ui.shell, phone, { active: 'profile' });
    const message = messageLine(phone);
    ui.shell.before(message.el);
    const goalLine = progressBar();
    goalLine.el.classList.remove('lib-progress'); // the library's own rules for it
    ui.line.append(goalLine.el);
    const parts = [storyPart('profileRank', ui.rank, phone), storyPart('profileCard', ui.badges, phone)];
    if (!opened.has(phone)) opened.set(phone, { marks: false, car: false });
    const open = opened.get(phone);
    const lib = libraryFor(phone);
    const say = (box, text) => setText(box.querySelector('.pr-entry-text > span'), text);
    let own = null; // this screen's message
    let timer = 0;

    const go = (box, name) => onTap(box, () => phone.navigate(name, { from: 'profile' }));
    go(ui.gear, 'settings');
    go(ui.profile_learn, 'learn');
    go(ui.profile_folders, 'sources');
    go(ui.profile_settings, 'settings');
    go(ui.skip, 'settings');
    // Other tasks' screens, through their hooks.
    onTap(ui.profile_downloads, () => import('../catalog/hooks.js').then((hooks) => hooks.openDownloadSettings(phone)).catch(() => {}));
    onTap(ui.profile_covers, () => import('../covers/hooks.js').then((hooks) => hooks.openCoverGallery(phone)).catch(() => {}));
    onTap(ui.profile_car_mode, () => phone.show('car'));
    onTap(ui.bluetooth, () => phone.handOver('bluetooth'));
    const several = (...keys) => keys.map((key) => t(key)).join(' · ');
    say(ui.profile_learn, t('learn_settings_detail'));
    say(ui.profile_folders, t('ux_player_folders_detail'));
    say(ui.profile_downloads, t('ux_player_downloads_detail'));
    say(ui.profile_settings, several('settings_appearance', 'root_playback_speed', 'settings_privacy'));
    say(ui.profile_covers, several('learn_l4_title', 'learn_recipe_favorites_name', 'cover_edit'));

    function unfold(box, part, name) {
      const draw = () => { setAttr(box, 'aria-expanded', String(open[name])); part.hidden = !open[name]; };
      draw();
      onTap(box, () => {
        open[name] = !open[name];
        draw();
        // As in the app, opening one brings its row to the top, so that what it holds is in view.
        if (open[name]) ui.scroll.scrollTop = box.offsetTop - 18;
      });
    }
    unfold(ui.profile_bookmarks, ui.marks, 'marks');
    unfold(ui.profile_car_options, ui.car, 'car');

    onTap(ui.edit, async () => {
      const { name, goal } = profile.state;
      const values = await phone.form({
        title: t('profile_local_title'), detail: t('profile_local_detail'), filled: true, confirmLabel: t('profile_save'),
        fields: [
          { name: 'name', label: t('profile_display_name'), value: name ?? '', max: NAME_MAX },
          { name: 'goal', label: t('profile_yearly_goal'), value: goal, type: 'number', max: GOAL_MAX },
        ],
        check: (v) => (Number(v.goal) >= 1 ? null : { field: 'goal', text: t('message_yearly_goal_range') }),
      });
      if (!values) return;
      profile.set({ name: values.name, goal: Number(values.goal) });
      own = { id: 'own', text: t('message_local_profile_saved') };
      clearTimeout(timer);
      timer = setTimeout(() => { own = null; draw(engine.state); }, MESSAGE_MS);
      announce({ text: own.text, lang: phone.el.lang });
      draw(engine.state);
    });

    /* ---- bookmarks of every book, the newest first: play, rename, delete ---- */
    const rows = new Map(); // id → { el, mark, title, editing }
    let editing = null;
    let marks = null;
    let books = '';
    const nameOf = (mark) => mark.label ?? t('bookmark_default_label', timeLabel(mark.position));

    function showRow(row) {
      row.editing = false;
      const { mark } = row;
      const r = render(row.el, `<button type="button" class="pr-mark-open" data-act="profile-bookmark" data-ref="open"><b data-ref="label"></b><span class="pr-mark-place"><span data-ref="book"></span> · ${timeLabel(mark.position)}</span></button>
        <div class="pr-mark-actions"><button type="button" class="ap-btn ap-text-btn" data-act="profile-bookmark-rename" data-ref="rename">${t('collections_rename')}</button>
        <button type="button" class="ap-btn ap-text-btn is-danger" data-act="profile-bookmark-delete" data-ref="remove">${t('profile_delete')}</button></div>`);
      const label = nameOf(mark);
      setText(r.label, label);
      setText(r.book, row.title);
      markLang(r.book, engine.book(mark.bookId));
      r.rename.setAttribute('aria-label', `${t('collections_rename')}: ${label}`);
      r.remove.setAttribute('aria-label', `${t('profile_delete')}: ${label}`);
      onTap(r.open, () => { if (!mayPlay(phone, mark.bookId)) return; engine.gotoBookmark(mark.id); engine.play(); lib.played(mark.bookId); phone.show('player'); });
      onTap(r.rename, () => editRow(row));
      onTap(r.remove, async () => {
        const next = row.el.nextElementSibling ?? row.el.previousElementSibling;
        const yes = await phone.confirm({ title: t('confirm_delete_bookmark_title'), detail: t('confirm_delete_bookmark_detail'), confirmLabel: t('action_delete') });
        if (!yes) return;
        engine.removeBookmark(mark.id);
        if (!phone.scripting) (next?.querySelector('[data-act="profile-bookmark-delete"]') ?? ui.profile_bookmarks).focus({ preventScroll: true });
      });
    }

    function editRow(row) {
      if (editing && editing !== row) showRow(editing);
      editing = row;
      row.editing = true;
      const id = `pr-mark-${fieldId++}`;
      const r = render(row.el, `<div class="ap-field"><input id="${id}" type="text" maxlength="${BOOKMARK_NAME_MAX}" autocomplete="off" enterkeyhint="done" data-act="profile-bookmark-name" data-ref="input"><label for="${id}">${t('detail_bookmark_name')}</label></div>
        <div class="pr-mark-actions"><button type="button" class="ap-btn ap-text-btn" data-act="profile-bookmark-save" data-ref="save">${t('profile_save')}</button>
        <button type="button" class="ap-btn ap-text-btn" data-act="profile-bookmark-cancel" data-ref="cancel">${t('action_cancel')}</button></div>`);
      r.input.value = nameOf(row.mark);
      const leave = () => {
        editing = null;
        showRow(row);
        if (!phone.scripting) row.el.querySelector('[data-act="profile-bookmark-rename"]').focus({ preventScroll: true });
      };
      const save = () => {
        const name = r.input.value.trim();
        if (!name) return;
        if (name !== nameOf(row.mark)) engine.renameBookmark(row.mark.id, name);
        leave();
      };
      r.input.addEventListener('input', () => setDisabled(r.save, !r.input.value.trim()));
      r.input.addEventListener('keydown', (event) => {
        if (event.key === 'Enter' && !event.isComposing) { event.preventDefault(); save(); }
        if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); leave(); }
      });
      onTap(r.save, save);
      onTap(r.cancel, leave);
      if (!phone.scripting) { r.input.focus({ preventScroll: true }); r.input.select(); }
    }

    let nothing = null; // the card shown when there is none
    function drawMarks(s) {
      const names = s.books.map((b) => `${b.title}\n`).join('');
      const all = lib.marksOf(s.allBookmarks); // a phone with a library of its own has only the ones made on it
      if (marks === all && books === names) return;
      marks = all;
      books = names;
      const mine = marks.filter((mark) => engine.book(mark.bookId)).sort((a, b) => b.createdAt - a.createdAt);
      say(ui.profile_bookmarks, t('profile_bookmarks_summary', mine.length, new Set(mine.map((m) => m.bookId)).size));
      const keep = new Set(mine.map((mark) => mark.id));
      for (const [id, row] of rows) {
        if (keep.has(id)) continue;
        if (editing === row) editing = null;
        row.el.remove();
        rows.delete(id);
      }
      if (mine.length) { nothing?.remove(); nothing = null; } else if (!nothing) {
        nothing = document.createElement('div');
        nothing.className = 'pr-card pr-truth';
        render(nothing, `<p class="pr-strong">${t('profile_no_bookmarks')}</p><p class="pr-tiny">${t('profile_no_bookmarks_detail')}</p>`);
        ui.marks.append(nothing);
      }
      mine.forEach((mark, i) => {
        const { title } = engine.book(mark.bookId);
        let row = rows.get(mark.id);
        if (!row) {
          row = { el: document.createElement('div'), mark, title, editing: false };
          row.el.className = 'pr-card pr-mark';
          row.el.dataset.bookmark = mark.id;
          rows.set(mark.id, row);
          showRow(row);
        } else if (row.mark !== mark || row.title !== title) {
          Object.assign(row, { mark, title });
          if (!row.editing) showRow(row);
        }
        if (ui.marks.children[i] !== row.el) ui.marks.insertBefore(row.el, ui.marks.children[i] ?? null);
      });
    }

    /* ---- the line above the mini-player: "Bookmark deleted." with Undo, "Local profile saved." ---- */
    let told = null;
    const elsewhere = lib.state.heard ? engine.state.message?.id : null; // said on another phone of the page, about another library
    function drawMessage(s) {
      const from = MESSAGES.includes(s.message?.key) && s.message.id !== elsewhere ? s.message : null;
      const now = own ?? from;
      if ((now?.id ?? null) === told) return;
      told = now?.id ?? null;
      if (!now) message.clear();
      else if (own) message.show({ text: own.text });
      else message.show({ text: t(from.key), error: Boolean(from.error), onUndo: from.undo ? () => engine.undo(from.id) : null });
    }

    let numbers = null;
    function draw(s) {
      shell(s, true);
      const { name, goal } = profile.state;
      const shown = name ?? t('profile_default_name');
      setText(ui.face, name ? upper(lang, [...shown][0]) : 'A'); // without a name the app's own initial
      setText(ui.name, shown);
      const now = listening.statsFor(phone);
      setText(ui.summary, `${t('stats_books_finished')} · ${t('book_count', now.finished)}\n${t('award_total_time')} · ${durationLabel(t, now.total)}`);
      setText(ui.goal, `${now.finished} / ${t('book_count', goal)}`);
      goalLine.set(now.finished / goal);
      setText(ui.heard, t('profile_listened_local', durationLabel(t, now.year)));
      if (numbers !== now) { numbers = now; for (const part of parts) part.update(); }
      drawMarks(s);
      say(ui.profile_car_options, t('profile_car_defaults_summary', s.skipBack, s.skipForward, t(queue.view().auto ? 'profile_auto_next_on' : 'profile_auto_next_off')));
      const loaded = lib.view(s).mini;
      setDisabled(ui.profile_car_mode, !loaded);
      say(ui.profile_car_mode, loaded ? t('profile_car_mode_book', s.title) : t('profile_car_mode_empty'));
      drawMessage(s);
    }
    draw(engine.state);
    const again = () => draw(engine.state);
    const offs = [profile.subscribe(again), lib.subscribe(again), listening.subscribe(again), queue.subscribe?.(again)];
    return {
      update: draw,
      unmount() { for (const off of offs) off?.(); for (const part of parts) part.destroy(); clearTimeout(timer); },
    };
  },
});
