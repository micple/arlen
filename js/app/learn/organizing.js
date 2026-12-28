/** Four examples of putting books in order (LessonOrganization.kt): folders into shelves, categories, tags, search and filters. */
import { ACCENT, ACCENT_TEXT, col, ease, el, glyph, layer, MUTED, ON_ACCENT, row, tint } from './stage.js';

const CARD = 'border-radius:14px;background:var(--app-surface)';
const OUTLINE = 'box-shadow:inset 0 0 0 1px var(--app-outline)';
const ART = new URL('../../../assets/art/', import.meta.url).href;

/** The box of a tick, 17. test(t), or true. */
function check(d, test) {
  const box = el('.ld-check', glyph('check', 14));
  if (test === true) box.classList.add('is-on'); else d.toggle(box, 'is-on', test);
  return box;
}

export function importing(d) {
  const { t, books } = d;
  const parts = [[t('start_fantasy'), books.fantasy], [t('demo_reports'), books.reports]];
  const head = (name, text) => row('height:36px;width:100%', glyph(name, 22, `color:${ACCENT_TEXT}`), d.label(text, 19, { heading: true, css: 'margin-inline-start:9px' }));
  const sets = (done) => parts.map(([name, list], i) => d.move(col(`flex:1;min-height:0;width:100%;margin-top:9px;padding:6px 0;overflow:hidden;${CARD}`,
    row('height:28px;padding:0 10px', glyph(done ? 'books' : 'folder', 17, `color:${ACCENT_TEXT}`), d.label(name, 16, { heading: true, grow: true, css: 'margin:0 7px' }), d.label(d.count(list.length), 12, { color: MUTED, css: 'flex:none' })),
    d.strip(list, done ? 54 : 42, 'flex:1;min-height:0;margin:0 7px', (x) => (done ? ease(x, 9.68, 12.69) : ease(x, 0.23, 2.25)))),
  (x) => {
    const enter = done ? ease(x, 9 + i * 0.12, 9.55 + i * 0.12) : 1 - ease(x, 2.72, 3);
    return { o: enter, y: (1 - enter) * 28 };
  }));
  const page = (test, ...kids) => d.show(el('.ld-layer.ld-col | padding:14px;align-items:center', ...kids), test);

  const split = (x) => x >= 5.66;
  const tiles = d.move(row('width:100%;margin:9px 0;gap:10px', [['import_one', 'one-shelf'], ['import_many', 'separate-shelves']].map(([key, art], many) => {
    const on = (x) => split(x) === Boolean(many);
    const ring = el('.ld-ring-mark');
    const tile = col(`flex:1;min-width:0;height:91px;padding:8px;align-items:center;justify-content:space-between;border-radius:14px`,
      el(`width:83px;height:49px;background:center / contain no-repeat url("${ART}import-${art}.svg")`), d.label(t(key), 13), ring);
    tile.classList.add('ld-tile');
    d.toggle(tile, 'is-on', on);
    return many ? d.tap(tile, 5.5, 0.82) : tile;
  })), (x) => ({ y: 36 * (1 - ease(x, 3, 3.5)), o: ease(x, 3, 3.5) }));
  const line = (sign, name, n) => row(`height:47px;margin-bottom:5px;padding:0 10px;${CARD}`, sign, d.label(name, 15, { grow: true, css: 'margin:0 9px' }),
    d.label(d.count(n), 12, { color: MUTED, css: 'flex:none' }), glyph('edit', 15, `margin-inline-start:7px;color:${ACCENT_TEXT}`));
  const rows = el('flex:1;width:100%',
    d.show(el('.ld-layer.ld-col | justify-content:center', line(glyph('folder', 18, `color:${ACCENT_TEXT}`), t('start_folder'), 32)), (x) => !split(x)),
    d.show(el('.ld-layer.ld-col | justify-content:center', parts.map(([name, list], i) => d.move(line(check(d, true), name, list.length), (x) => ({ o: ease(x, 5.66 + i * 0.12, 6.18 + i * 0.12) })))), split));
  const create = row(`width:100%;height:40px;padding:0 11px;justify-content:center;border-radius:99px;background:${ACCENT}`, d.label((x) => (split(x) ? t('start_create', 2, 2) : t('shelves_create')), 14, { color: ON_ACCENT }));

  return layer('overflow:hidden',
    page((x) => x < 3, head('folder', t('start_folder')), sets(false), d.tap(d.action(t('start_use'), null, 'width:100%;height:40px;margin-top:12px'), 2.6, 0.88, { pill: true })),
    page((x) => x >= 3 && x < 9, head('folder', t('import_layout')), tiles, rows, d.tap(create, 8.38, 0.87, { pill: true })),
    page((x) => x >= 9, head('books', t('start_count', 2, 2)), sets(true)));
}

export function categories(d) {
  const { t, books: { reports, coffee } } = d;
  const names = [t('learn_recipe_study_name'), t('demo_travel')];
  const on = [(x) => x >= 2.4 && x < 7.18, (x) => x >= 4.77];
  const labels = names.map((name, i) => d.move(row('height:26px', el(`width:9px;height:9px;border-radius:50%;background:${i ? '#8B7CD9' : '#7A9B7A'}`), d.label(name, 13, { css: 'margin-inline-start:6px' })), (x) => {
    const enter = i ? ease(x, 4.77, 5.2) : ease(x, 2.4, 2.88) * (1 - ease(x, 7.18, 7.59));
    return { o: enter, x: (1 - enter) * 16, y: i ? -26 * ease(x, 7.3, 7.8) : 0 };
  }));
  const chips = names.map((name, i) => {
    const chip = el('.ld-row.ld-chip', check(d, on[i]), d.label(name, 14, { color: 'inherit', css: 'margin-inline-start:7px' }));
    d.toggle(chip, 'is-on', on[i]);
    if (i) return d.tap(chip, 4.65, 0.16, { pill: true });
    return d.tap(d.tap(chip, 2.28, 0.16, { pill: true }), 7.06, 0.16, { pill: true });
  });
  return el('.ld-layer.ld-col | padding:14px;align-items:stretch;overflow:hidden',
    d.label(`${t('demo_reports')} · ${d.count(reports.length)}`, 14, { color: MUTED }),
    row('height:130px;margin:11px 0', d.jacket(coffee, 92, 130), col('flex:1;min-width:0;margin-inline-start:16px;align-items:flex-start',
      d.label(coffee.title, 21, { heading: true }), d.label(coffee.author, 13, { color: MUTED }), el('height:9px'), labels)),
    d.label(t('detail_organization'), 12, { color: ACCENT_TEXT }),
    row('gap:8px;margin:9px 0', chips),
    d.label(t('library_on_shelf'), 14, { heading: true }),
    d.strip(reports, 40, 'flex:1;min-height:0;margin-top:5px', (x) => ease(x, 0.35, 4.7) * (1 - ease(x, 5, 7.5))));
}

/** The search field with its way back, and the line that says where it searches. */
function searchBar(d, query, scope, count, tapped) {
  const { t } = d;
  const read = typeof query === 'function' ? query : () => query;
  const back = el('padding:7px', glyph('back', 21));
  const n = d.label((x) => d.count(count(x)), 12, { color: MUTED, css: 'flex:none' });
  return [
    row('height:44px;width:100%', tapped ? d.tap(back, tapped, 0.5) : back,
      row(`flex:1;min-width:0;height:100%;padding:0 13px;border-radius:99px;box-shadow:inset 0 0 0 1px ${ACCENT_TEXT}`, glyph('search', 17, `color:${MUTED}`),
        d.toggle(d.label((x) => read(x) || t('local_search_field'), 14, { color: '', css: 'margin-inline-start:8px' }), 'is-quiet', (x) => !read(x)))),
    row('height:40px;width:100%', glyph('check', 16, `color:${ACCENT_TEXT}`), d.label(scope, 13, { color: ACCENT_TEXT, grow: true, css: 'margin:0 6px' }), d.show(n, (x) => Boolean(read(x)))),
  ];
}

export function tags(d) {
  const { t, books: { north, coffee } } = d;
  const tag = t('demo_weekend');
  const stage = (from, to, enter, leave, ...kids) => d.show(d.move(el('.ld-layer.ld-col | padding:14px;align-items:flex-start', ...kids), (x) => {
    const part = (enter ? ease(x, ...enter) : 1) * (leave ? 1 - ease(x, ...leave) : 1);
    return { o: part, x: (1 - part) * 28 };
  }), (x) => x >= from && x < to);

  const adding = (book, shelf, press) => {
    const added = (x) => x >= press + 0.12;
    const typed = (x) => (added(x) ? '' : [...tag].slice(0, Math.floor(ease(x, press - 2.23, press - 1) * [...tag].length)).join(''));
    const chip = d.move(row(`max-width:100%;padding:10px;border-radius:99px;background:${tint(0.14)};color:${ACCENT_TEXT}`, d.label(`#${tag}`, 14, { color: ACCENT_TEXT }), glyph('close', 13, 'margin-inline-start:8px')),
      (x) => ({ y: (1 - ease(x, press + 0.12, press + 0.5)) * 33, o: ease(x, press + 0.12, press + 0.5) }));
    return [
      row('height:137px;width:100%', d.jacket(book, 91, 128), col('flex:1;min-width:0;margin-inline-start:16px;align-items:flex-start',
        d.label(shelf, 13, { color: ACCENT_TEXT }), d.label(book.title, 20, { heading: true, css: 'margin:5px 0' }), d.label(book.author, 12, { color: MUTED }))),
      d.label(t('detail_organization'), 12, { color: ACCENT_TEXT, css: 'margin-top:15px' }),
      el('height:60px;width:100%', d.show(el('.ld-layer.ld-row', chip), added), d.show(el('.ld-layer.ld-row', d.label(t('detail_no_tags'), 13, { color: MUTED })), (x) => !added(x))),
      d.label(t('detail_add_tag'), 12, { color: MUTED }),
      row('width:100%;margin-top:6px;gap:9px',
        row(`flex:1;min-width:0;height:44px;padding:0 11px;border-radius:14px;box-shadow:inset 0 0 0 1px ${MUTED}`, d.label(typed, 14), d.show(el(`width:2px;height:17px;background:${ACCENT}`), (x) => !added(x))),
        d.tap(row(`width:93px;height:44px;padding:0 7px;justify-content:center;border-radius:99px;box-shadow:inset 0 0 0 1px ${ACCENT_TEXT}`, d.label(t('detail_add'), 14, { color: ACCENT_TEXT })), press, 0.74, { pill: true })),
    ];
  };
  const found = [[north, t('start_fantasy')], [coffee, t('demo_reports')]].map(([book, shelf], i) => d.move(d.bookRow(book, shelf), (x) => {
    const enter = ease(x, 8.58 + i * 0.26, 9.16 + i * 0.26);
    return { y: 26 * (1 - enter), o: enter };
  }));
  return layer('overflow:hidden',
    stage(-1, 3.9, null, [3.55, 3.9], adding(north, t('start_fantasy'), 2.73)),
    stage(3.9, 8.05, [3.9, 4.3], [7.74, 8.05], adding(coffee, t('demo_reports'), 6.84)),
    stage(8.05, Infinity, [8.05, 8.43], null, searchBar(d, tag, t('search_all_shelves'), () => 2),
      d.label(t('search_matching_tags'), 11, { color: MUTED, css: 'margin-top:12px' }),
      d.label(t('search_tag_result', tag, 2), 14, { color: ACCENT_TEXT, css: `margin:8px 0;padding:6px 10px;border-radius:99px;background:${tint(0.14)}` }),
      d.label(t('search_group_metadata'), 11, { color: MUTED, css: 'margin:6px 0' }), found));
}

export function searching(d) {
  const { t, books: { fantasy } } = d;
  const shelf = t('start_fantasy');
  const query = (x) => 'Wol'.slice(0, Math.floor(3 * ease(x, 2.2, 3.03)));
  const matches = (q) => (q ? fantasy.filter((book) => book.author.toLowerCase().includes(q.toLowerCase())) : []);
  const hits = matches('Wol').slice(0, 3);
  // "W" already finds these three first, so the rows never change while the word is typed.
  const search = d.show(d.move(el('.ld-layer.ld-col | padding:14px;align-items:flex-start',
    searchBar(d, query, shelf, (x) => matches(query(x)).length, 5.1),
    d.show(d.label(t('search_group_authors'), 12, { color: MUTED, css: 'margin-bottom:6px' }), (x) => Boolean(query(x))),
    hits.map((book, i) => d.show(d.move(d.bookRow(book, book.author), (x) => ({ o: ease(x, 2.48 + i * 0.12, 3.05 + i * 0.12) })), (x) => Boolean(query(x))))),
  (x) => {
    const enter = ease(x, 1.94, 2.26) * (1 - ease(x, 5.25, 5.55));
    return { o: enter, x: (1 - enter) * 55 };
  }), (x) => x >= 1.94 && x < 5.55);

  const recent = (x) => x >= 7.4 && x < 12.47;
  const loved = (x) => x >= 10 && x < 12.47;
  const chips = [['filter_all', (x) => !recent(x), 12.32, 0.75], ['shelf_recent_name', recent, 7.27, 1.35], ['learn_recipe_favorites_name', loved, 9.87, 1]].map(([key, on, at, share], i) => {
    const chip = el(`.ld-row.ld-filter | flex:${share} 1 0`, i === 2 && d.flow(glyph('heart', 13, 'margin-inline-end:3px'), (x) => !on(x)), i === 2 && d.flow(glyph('heart-filled', 13, 'margin-inline-end:3px'), on), d.label(t(key), 12, { color: 'inherit' }));
    d.toggle(chip, 'is-on', on);
    return d.tap(chip, at, 0.5, { pill: true });
  });
  const history = [1, 2, 6], hearts = [1, 5, 6];
  const both = history.filter((i) => hearts.includes(i));
  const rows = fantasy.map((book, i) => {
    const seen = history.indexOf(i), kept = both.indexOf(i);
    // The covers that stay glide to their new places while the others leave.
    return d.move(layer('height:64px;inset:0 0 auto', d.bookRow(book, book.author, 'padding-inline-end:27px'),
      hearts.includes(i) && glyph('heart-filled', 17, `position:absolute;top:23.5px;inset-inline-end:5px;color:${ACCENT_TEXT}`)), (x) => {
      const reset = ease(x, 12.47, 13.16);
      const filter = ease(x, 7.4, 8.04) * (1 - reset);
      const star = ease(x, 10, 10.63) * (1 - reset);
      const hidden = seen < 0 ? filter : kept < 0 ? star : 0;
      const place = i + (Math.max(0, seen) - i) * filter + (Math.max(0, kept) - Math.max(0, seen)) * star;
      return { y: 64 * place, x: hidden * 110, o: Math.max(0, 1 - hidden * 1.65) };
    });
  });
  const list = d.show(el('.ld-layer.ld-col | padding:14px',
    row('height:40px', d.label(shelf, 20, { heading: true }), glyph('down', 17, `margin-inline-start:4px;color:${MUTED}`), el('flex:1'), d.tap(el('padding:7px', glyph('search', 21)), 1.68, 0.5)),
    row('height:52px;gap:4px', chips),
    row('height:34px', d.label(t('library_on_shelf'), 17, { heading: true, grow: true }), d.label((x) => d.count(loved(x) ? both.length : recent(x) ? history.length : fantasy.length), 12, { color: MUTED, css: 'flex:none' })),
    el('flex:1;overflow:hidden;border-radius:6px', rows)), (x) => x < 1.94 || x >= 5.55);
  return layer('overflow:hidden', list, search);
}
