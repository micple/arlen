/**
 * What "New shelf", the shelf editor, the Categories screen and "New category" have in common.
 * From K/ui/ShelvesUi.kt, CollectionsScreen.kt, AppBottomSheet.kt. Styles: css/app/organize.css, loaded here.
 */
import './organize.strings.js';
import { announce, icon, onTap, render, setAttr, setDisabled, setText, upper } from '../index.js';
import { styles } from '../styles.js';
import { prefs } from '../../site/prefs.js';
import { radioGroup } from './parts.js';
import { CATEGORY_COLORS, cleanName, libraryFor, organizer, ORGANIZER_NAME_MAX, SHELF_COLORS } from './store.js';

await styles('organize');
let count = 0;
export const newId = () => `org-${count++}`;

/* ---------- leaving with something unsaved ---------- */

/**
 * The visitor wants a sheet closed (the scrim, Escape): intercept() → true when something else happened instead, as the app's
 * interceptDismiss. phone.closeSheet() is not asked, nor phone.back(). Returns a function that stops it; call it from unmount().
 * No sheet uses it now: they have dismiss(), which phone.back() asks too (registerSheet in phone.js).
 */
export function guardClose(el, intercept) {
  const layer = el.closest('.ap-layer');
  const stop = (event) => {
    const wants = event.type === 'click' ? event.target.classList.contains('ap-scrim') : event.key === 'Escape' && !event.isComposing;
    if (!wants || !intercept()) return;
    event.preventDefault();
    event.stopPropagation();
  };
  for (const type of ['click', 'keydown']) layer.addEventListener(type, stop, true);
  return () => { for (const type of ['click', 'keydown']) layer.removeEventListener(type, stop, true); };
}

/** The app's AlertDialog with as many answers as it needs: [{ value, act, label, danger?, off? }]. Resolves the value, or null when it was left. */
export function ask(phone, { title, detail = '', answers }) {
  return phone.dialog({
    label: title,
    className: 'org-ask',
    build(el, close) {
      const ui = render(el, `<p class="ap-dialog-title ap-serif" data-ref="title"></p><p class="ap-dialog-text" data-ref="detail"></p>
<div class="ap-dialog-actions" data-ref="acts">${answers.map(({ act, danger }) => `<button type="button" class="ap-btn ap-text-btn${danger ? ' is-danger' : ''}" data-act="${act}"></button>`).join('')}</div>`);
      setText(ui.title, title);
      setText(ui.detail, detail);
      ui.detail.hidden = !detail;
      answers.forEach(({ value, label, off }, i) => {
        const button = ui.acts.children[i];
        setText(button, label);
        setDisabled(button, off);
        onTap(button, () => close(value));
      });
    },
  });
}
/** "Discard unsaved changes?" → true when they may go. */
export const askDiscard = async (phone) => Boolean(await ask(phone, {
  title: phone.t('cover_discard'),
  answers: [{ value: false, act: 'dialog-cancel', label: phone.t('queue_shelf_return') }, { value: true, act: 'dialog-confirm', label: phone.t('queue_shelf_discard'), danger: true }],
}));

/* ---------- Android's folder chooser ---------- */

/**
 * chosen(folder) runs when a folder was allowed that the library can take; after(wrong) once the phone is back where it was:
 * null, or the key of the reason why it was not taken. A phone that never imported anything sees the demonstration first.
 */
export function chooseFolder(phone, { chosen, after }) {
  const lib = libraryFor(phone);
  const from = phone.screen;
  const back = (folder) => {
    const wrong = folder && lib.overlaps(folder) ? 'import_overlap' : null;
    if (folder && !wrong) chosen(folder);
    phone.show(from);
    after(wrong);
  };
  phone.closeSheet();
  phone.show(lib.state.imported ? 'picker' : 'folder-demo', { onChoose: (folder) => back(folder), onBack: () => back(null) });
}

/** "Disconnecting “Podcasts”…" inside a sheet that covers the library's own card (PendingRemovalCard). Returns paint() → true while it is there. */
export function leavingCard(host, phone, lib) {
  const { t } = phone;
  host.innerHTML = `<div class="org-leaving" hidden><span><b></b><span>${t('source_undo_detail')}</span></span><button type="button" class="ap-btn ap-outlined" data-act="undo-remove-folder">${t('action_undo')}</button></div>`;
  const card = host.firstElementChild;
  onTap(card.lastElementChild, () => lib.undoRemoveFolder());
  return () => {
    const { leaving } = lib.state;
    if (leaving) setText(card.querySelector('b'), t('history_disconnecting', leaving.name));
    card.hidden = !leaving;
    return Boolean(leaving);
  };
}

/* ---------- pieces of the forms ---------- */

const bright = (hex) => { // Color.luminance() of Compose: the check is black on a light colour
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((x) => (x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.179;
};
/** A row of round colours (Palette). colors: [[hex, name key]]; acts: `<act>-<place>`. Returns mark(place). */
export function palette(box, phone, { colors, act, label, pick }) {
  box.className = 'org-colors';
  box.innerHTML = colors.map(([hex, name], i) => `<button type="button" data-act="${act}-${i}" aria-label="${phone.t(name)}" style="background:${hex};color:${bright(hex) ? '#000' : '#FFF'}">${icon('check', 22)}</button>`).join('');
  const all = [...box.children];
  const mark = radioGroup(box, label);
  all.forEach((button, i) => onTap(button, () => pick(i)));
  return (i) => mark(all[i]);
}

/** A name field with the words of its error under it. submit() on Enter. Returns { input, error(text | null) }. */
export function nameField(box, phone, { act, label = '', hint = '', value = '', changed, submit, spoken = label }) {
  const id = newId();
  const ui = render(box, `<div class="ap-field${label ? '' : ' is-bare'}"><input id="${id}" type="text" maxlength="${ORGANIZER_NAME_MAX}" autocomplete="off" enterkeyhint="done" placeholder="${hint}" aria-describedby="${id}-e" data-act="${act}" data-ref="input">${label ? `<label for="${id}">${label}</label>` : ''}</div>
<p class="org-error" id="${id}-e" data-ref="error"></p>`);
  if (!label) ui.input.setAttribute('aria-label', spoken.replace(/…$/, ''));
  const field = {
    input: ui.input,
    error(text) {
      const now = text ?? '';
      if (now && ui.error.textContent !== now) announce({ text: now, lang: phone.el.lang });
      setText(ui.error, now);
      setAttr(ui.input, 'aria-invalid', now ? 'true' : null);
    },
  };
  ui.input.value = value;
  ui.input.addEventListener('input', () => { field.error(null); changed?.(ui.input.value); });
  ui.input.addEventListener('keydown', (event) => {
    if (event.key !== 'Enter' || event.isComposing) return;
    event.preventDefault();
    submit?.();
  });
  return field;
}

const KINDS = [['books', 'shelves_kind_books'], ['courses', 'shelves_kind_courses'], ['shows', 'shelves_kind_podcasts']];
/** Name, content type, colour: the same three in both shelf forms. draft = { name, kind, color }, changed in place; changed(ok): whether it can be saved. */
export function shelfFields(box, phone, lib, draft, { label, exceptId, changed, submit }) {
  const { t } = phone;
  const ui = render(box, `<div data-ref="name"></div>
<p class="org-mono">${t('shelves_content_type')}</p>
<div class="org-kinds" data-ref="kinds">${KINDS.map(([kind, key]) => `<button type="button" data-act="kind-${kind}">${t(key)}</button>`).join('')}</div>
<p class="org-mono">${t('shelves_color')}</p>
<div data-ref="colors"></div>`);
  const markKind = radioGroup(ui.kinds, t('shelves_content_type'));
  const markColor = palette(ui.colors, phone, { colors: SHELF_COLORS, act: 'color', label: t('shelves_color'), pick(i) { draft.color = i; refresh(); } });
  const good = () => {
    const name = cleanName(draft.name);
    const taken = Boolean(name) && lib.nameInUse(name, exceptId);
    field.error(taken ? t('message_shelf_exists', name) : null);
    return Boolean(name) && !taken;
  };
  const field = nameField(ui.name, phone, { act: 'shelf-name', label: t(label), value: draft.name, changed(text) { draft.name = text; draft.touched = true; refresh(); }, submit() { if (good()) submit(); } });
  function refresh() {
    markKind(ui.kinds.children[KINDS.findIndex(([kind]) => kind === draft.kind)]);
    markColor(draft.color);
    changed(good());
  }
  KINDS.forEach(([kind], i) => onTap(ui.kinds.children[i], () => { draft.kind = kind; refresh(); }));
  refresh();
  return field;
}

/* ---------- categories, each changed in its own card (CollectionRow) ---------- */

/**
 * box: where the cards stand. drafts: { category id: { name, color } }, the cards that are open as a form; keep it as long as the sheet or the screen lives.
 * remove(category): the trash can, after its question. saved(): a change was written. Returns { draw(list), changed(), drop() }.
 */
export function categoryCards(box, phone, { drafts, removeAct, remove, saved }) {
  const { t } = phone;
  const cards = new Map(); // category id → { el, key }
  let list = [];
  const focus = (id, act) => { if (!phone.scripting) cards.get(id)?.el.querySelector(`[data-act="${act}"]`)?.focus({ preventScroll: true }); };

  function form(c) {
    const el = document.createElement('div');
    const draft = drafts[c.id];
    const ui = render(el, `<div data-ref="name"></div><p class="org-preview"><i data-ref="dot"></i><span data-ref="shown"></span></p><div data-ref="colors"></div>
<div class="org-card-acts"><button type="button" class="ap-btn ap-text-btn" data-act="save-category" data-ref="save">${t('profile_save')}</button><button type="button" class="ap-btn ap-text-btn" data-act="cancel-rename" data-ref="cancel">${t('action_cancel')}</button></div>`);
    const refresh = () => {
      ui.dot.style.background = CATEGORY_COLORS[draft.color][0];
      setText(ui.shown, draft.name.trim() || c.name);
      mark(draft.color);
    };
    const mark = palette(ui.colors, phone, { colors: CATEGORY_COLORS, act: 'category-color', label: t('collections_color'), pick(i) { draft.color = i; refresh(); } });
    const save = () => {
      const name = cleanName(draft.name);
      const answer = organizer.renameCategory(c.id, name);
      if (answer !== 'renamed') { field.error(answer === 'exists' ? t('message_category_exists', name) : t('message_collection_name_empty')); return; }
      // The store only knows "the next colour".
      for (let i = 0; i < CATEGORY_COLORS.length && organizer.categories.find((x) => x.id === c.id).color !== draft.color; i++) organizer.cycleColor(c.id);
      delete drafts[c.id];
      paint();
      focus(c.id, 'rename-category');
      saved();
    };
    const field = nameField(ui.name, phone, { act: 'category-rename', label: t('collections_name'), value: draft.name, changed(text) { draft.name = text; refresh(); }, submit: save });
    onTap(ui.save, save);
    onTap(ui.cancel, () => { delete drafts[c.id]; paint(); focus(c.id, 'rename-category'); });
    refresh();
    return el;
  }
  function row(c) {
    const el = document.createElement('div');
    const ui = render(el, `<div class="org-card-row"><span class="org-swatch" style="--c:${CATEGORY_COLORS[c.color][0]}" aria-hidden="true"></span>
<span class="org-card-text"><span class="ap-t-title-medium" data-ref="name"></span><span>${upper(phone.lang, t('book_count', c.bookIds.length))}</span></span>
<button type="button" class="ap-btn ap-glyph-btn is-accent" data-act="rename-category" data-ref="edit">${icon('edit', 18)}</button><button type="button" class="ap-btn ap-glyph-btn is-danger" data-act="${removeAct}" data-ref="remove">${icon('delete', 20)}</button></div>`);
    setText(ui.name, c.name);
    setAttr(ui.name, 'lang', prefs.get().siteLang);
    setAttr(ui.edit, 'aria-label', t('queue_category_edit', c.name));
    setAttr(ui.remove, 'aria-label', t('queue_category_delete', c.name));
    onTap(ui.edit, () => { drafts[c.id] = { name: c.name, color: c.color }; paint(); focus(c.id, 'category-rename'); });
    onTap(ui.remove, () => remove(c));
    return el;
  }
  function paint() {
    for (const id of Object.keys(drafts)) if (!list.some((c) => c.id === id)) delete drafts[id];
    for (const id of cards.keys()) if (!list.some((c) => c.id === id)) { cards.get(id).el.remove(); cards.delete(id); }
    list = list.map((c) => organizer.categories.find((x) => x.id === c.id) ?? c);
    list.forEach((c, i) => {
      const key = drafts[c.id] ? 'form' : JSON.stringify([c, prefs.get().siteLang]);
      let card = cards.get(c.id);
      if (card?.key !== key) { // only what changed is drawn again: a form beside it keeps its words and the cursor
        const el = drafts[c.id] ? form(c) : row(c);
        el.className = 'org-card';
        el.dataset.category = c.id;
        card?.el.replaceWith(el);
        card = { el, key };
        cards.set(c.id, card);
      }
      if (box.children[i] !== card.el) box.insertBefore(card.el, box.children[i] ?? null);
    });
  }
  return {
    draw(now) { list = now; paint(); },
    /** Something typed or chosen in a card is not saved. */
    changed: () => list.some((c) => drafts[c.id] && (drafts[c.id].name !== c.name || drafts[c.id].color !== c.color)),
    drop() { for (const id of Object.keys(drafts)) delete drafts[id]; },
  };
}
