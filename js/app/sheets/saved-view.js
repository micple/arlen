/**
 * The name of a saved filter (K/ui/LibrarySavedViewsUi.kt, SavedViewFormSheet).
 *   phone.openSheet('saved-view', {})             saves the filters in force under a new name
 *   phone.openSheet('saved-view', { rename: id })  gives a saved one another name
 */
import { announce, markLang, onTap, registerSheet, render, setAttr, setDisabled, setText } from '../index.js';
import { styles } from '../styles.js';
import { authorLabel, bookBy, categoryName, fileLabels, SORT_KEYS, STATUS_KEYS } from '../library/filters.js';
import { ALL, cleanName, libraryFor, ORGANIZER_NAME_MAX, shelfName } from '../library/store.js';
import { tagLabel } from '../books.js';

await styles('filters');
let fieldId = 0;

registerSheet('saved-view', {
  className: 'ap-draggable flt-form',
  draggable: true,
  label: (phone) => phone.t('saved_view_save_title'),
  mount(el, phone, opts) {
    const { t } = phone;
    const lib = libraryFor(phone);
    const v = lib.view();
    const renamed = opts.rename && v.views.find((x) => x.id === opts.rename);
    const title = t(renamed ? 'saved_view_rename' : 'saved_view_save_title');
    el.closest('.ap-panel').setAttribute('aria-label', title);
    const id = `flt-name-${fieldId++}`;
    const ui = render(el, `<div class="ap-grab" data-grab data-act="sheet-handle"><i class="ap-handle ap-handle-m3"></i></div>
<div class="flt-form-body" data-scroll>
  <p class="ap-eyebrow">${title}</p>
  ${renamed ? '<p class="flt-whose" data-ref="whose"></p>' : ''}
  <div class="ap-field"><input id="${id}" type="text" maxlength="${ORGANIZER_NAME_MAX}" autocomplete="off" enterkeyhint="done" placeholder="${t('saved_view_name_example')}" aria-describedby="${id}-e" data-act="saved-view-name" data-ref="input"><label for="${id}">${t('saved_view_name_hint')}</label></div>
  <p class="flt-error" id="${id}-e" data-ref="error"></p>
  ${renamed ? '' : '<p class="flt-count" data-ref="count"></p><div class="flt-conditions" data-ref="conditions"></div><p class="flt-hint" data-ref="hint"></p>'}
</div>
<div class="flt-form-acts"><button type="button" class="ap-btn ap-text-btn" data-act="saved-view-cancel" data-ref="cancel">${t('action_cancel')}</button>
<button type="button" class="ap-btn ap-filled" data-act="saved-view-confirm" data-ref="save">${t('profile_save')}</button></div>`);
    if (renamed) setText(ui.whose, `${renamed.name} · ${shelfName(phone, v.shelf)}`);
    if (!renamed) {
      const { rules: x } = v;
      /** The app's sentence with each author in the language of their books. */
      const authorsLine = (keys) => {
        const [before, after] = t('saved_view_summary_authors', '\u0001').split('\u0001');
        return [before, ...keys.flatMap((key, i) => {
          const name = document.createElement('span');
          name.textContent = authorLabel(t, lib, key);
          markLang(name, bookBy(lib, key));
          return i ? [', ', name] : [name];
        }), after];
      };
      const lines = [
        v.shelf.id === ALL ? t('saved_view_summary_scope_all') : t('saved_view_summary_scope', shelfName(phone, v.shelf)),
        x.listened && t('shelf_recent_name'), x.favorites && t('learn_recipe_favorites_name'), ...fileLabels(t, lib, x),
        x.tags.length > 0 && t('saved_view_summary_tags', x.tags.map((tag) => tagLabel(tag)).join(', ')),
        x.authors.length > 0 && authorsLine(x.authors),
        x.status !== 'ALL' && t('saved_view_summary_status', t(STATUS_KEYS[x.status])),
        categoryName(x.collection) && t('saved_view_summary_category', categoryName(x.collection)),
      ].filter(Boolean);
      if (lines.length === 1) lines.push(t('saved_view_no_conditions'));
      lines.push(t('library_sort', t(v.history ? 'recent_listening_order' : SORT_KEYS[x.sort])));
      for (const line of lines) {
        const p = document.createElement('p');
        p.append(...[line].flat());
        ui.conditions.append(p);
      }
      setText(ui.count, t('saved_view_summary_matches', v.books.length));
      setText(ui.hint, t('saved_view_scope_hint', t('shelf_main_name')));
    }
    const close = () => phone.closeSheet('saved-view');
    const refresh = () => {
      opts.name = ui.input.value;
      setText(ui.error, '');
      setAttr(ui.input, 'aria-invalid', null);
      setDisabled(ui.save, !cleanName(ui.input.value));
    };
    const submit = () => {
      if (!cleanName(ui.input.value)) return;
      const problem = renamed ? lib.filters.rename(renamed.id, ui.input.value) : lib.filters.saveAs(ui.input.value);
      if (!problem) { close(); return; }
      setText(ui.error, t(...problem));
      setAttr(ui.input, 'aria-invalid', 'true');
      announce({ text: ui.error.textContent, lang: phone.el.lang });
    };
    ui.input.value = opts.name ?? renamed?.name ?? '';
    ui.input.addEventListener('input', refresh);
    ui.input.addEventListener('keydown', (event) => { if (event.key === 'Enter' && !event.isComposing) { event.preventDefault(); submit(); } });
    onTap(ui.cancel, close);
    onTap(ui.save, submit);
    refresh();
    return {};
  },
});
