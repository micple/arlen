/** The example "Shelves" (LessonLibrary.kt) and the three of the shortcuts (LessonShortcuts.kt). */
import { ACCENT, ACCENT_TEXT, col, ease, el, glyph, layer, MUTED, ON_ACCENT, row, WIDE } from './stage.js';

const OUTLINE = 'box-shadow:inset 0 0 0 1px var(--app-outline)';

export function shelves(d) {
  const { t, books: { fantasy, reports, north } } = d;
  const sheet = (x) => ease(x, 3.88, 4.55) * (1 - ease(x, 7.05, 7.69));
  const later = (x) => x >= 7.72;
  const arrow = d.move(glyph('down', 17, `margin-inline-start:6px;color:${MUTED}`), (x) => ({ r: 180 * sheet(x) }));
  const head = row('height:36px;margin:8px 0;justify-content:space-between',
    d.tap(row('max-width:192px;height:100%;padding:0 5px', d.label((x) => t(later(x) ? 'demo_reports' : 'start_fantasy'), 20, { heading: true }), arrow), 3.8, 0.9),
    d.label(d.count(16), 12, { color: MUTED }));
  const list = (items, height, second) => d.show(d.move(layer('',
    row('height:38px', d.label(t('library_on_shelf'), 17, { heading: true, grow: true }),
      row('padding:4px;gap:7px;border-radius:8px;background:var(--app-surface)', glyph('grid', 17), glyph('list', 17, `color:${MUTED}`))),
    d.grid(items, height, (x) => (second ? ease(x, 9.65, 13.5) : ease(x, 0.5, 3.32)))),
  (x) => ({ y: 122 * (1 - ease(x, 7.7, 8.86)), o: second ? ease(x, 7.85, 8.75) : 1 - ease(x, 7.24, 7.7) })), (x) => later(x) === second);

  return layer('overflow:hidden',
    el('.ld-layer.ld-col | padding:0 13px', head, el('flex:1', list(fantasy, 128, false), list(reports, 180, true), nowPlaying(d, north))),
    picker(d, sheet));
}

function picker(d, part) {
  const { t, books: { fantasy, reports } } = d;
  const folder = t('shelves_folder_count', 1, 1);
  const rows = [['shelf_main_name', fantasy.length + reports.length, '#E66836'], ['shelf_recent_name', 5, '#81A5DC'], ['start_fantasy', fantasy.length, '#E66836'], ['demo_reports', reports.length, '#F9B438']];
  const panel = col('position:absolute;inset:auto 0 0;padding:10px 14px 16px;border-radius:22px 22px 0 0;background:var(--app-surface)',
    el(`align-self:center;width:38px;height:4px;border-radius:2px;background:${MUTED}`),
    row('height:42px', d.label(t('shelves_eyebrow'), 12, { color: MUTED, grow: true }), glyph('close', 16, `color:${MUTED}`)),
    rows.map(([key, n, color], i) => {
      const chosen = (x) => i === (x >= 6.72 ? 3 : 2);
      const line = row(`height:51px;margin-bottom:5px;padding:0 9px;border-radius:10px;${OUTLINE}`,
        row(`width:33px;height:33px;justify-content:center;border-radius:10px;background:${color};color:#271C1C`, glyph(i === 1 ? 'recent' : 'books', 19)),
        col('flex:1;min-width:0;margin:0 9px', d.label(t(key), 16, { heading: true }), d.label(d.count(n) + (i >= 2 ? ` · ${folder}` : ''), 11, { color: MUTED })),
        d.show(glyph('check', 17, `color:${ACCENT_TEXT}`), chosen), i >= 2 && glyph('edit', 16, `margin-inline-start:9px;color:${ACCENT_TEXT}`));
      d.toggle(line, 'is-tinted', chosen);
      return i === 3 ? d.tap(line, 6.6, 0.61) : line;
    }));
  panel.classList.add('ld-moves');
  d.on((x) => { panel.style.transform = `translateY(${((1 - part(x)) * 100).toFixed(2)}%)`; });
  return d.show(layer('z-index:5;overflow:hidden', d.move(layer('background:#000'), (x) => ({ o: 0.6 * part(x) })), panel), (x) => x >= 3.88 && x <= 7.69);
}

/** The card of the book that plays, which folds into the bar at the bottom. */
function nowPlaying(d, book) {
  const { t } = d;
  const fold = (x) => ease(x, 7.68, 9.02);
  const glow = d.move(layer(`border:2px solid ${ACCENT};border-radius:14px;inset:-1px`), (x) => ({ o: ease(x, 9.2, 9.75) * (1 - ease(x, 11, 11.84)) }));
  const paper = d.move(layer('transform-origin:0 0;border-radius:14px;background:var(--app-surface)', glow), (x) => ({ sx: 1, sy: 1 - 0.45 * fold(x) }));
  const toEnd = d.rtl ? 270 : 90;
  const art = d.move(layer('overflow:hidden;border-radius:14px',
    d.landscape(book, 'position:absolute;inset-block:0;inset-inline-end:0;width:178px'), layer(`background:linear-gradient(${toEnd}deg,var(--app-surface) 44%,transparent 73%)`),
    row('margin:10px 0 0;margin-inline-start:12px', glyph('rhythm', 14, `color:${ACCENT_TEXT}`), d.label(t('player_playing'), 10, { css: 'max-width:132px;margin-inline-start:4px' }))),
  (x) => ({ o: 1 - fold(x) }));
  const words = d.move(col('position:absolute;top:0;inset-inline-start:0;width:162px;align-items:flex-start', d.label(book.title, 17, { heading: true }), d.label(book.author, 11)),
    (x) => ({ x: 12 + 37 * fold(x), y: 30 - 17 * fold(x) }));
  const button = d.move(row('position:absolute;top:0;inset-inline-start:0;width:112px;height:32px',
    d.move(layer(`border-radius:99px;background:${ACCENT};transform-origin:${d.rtl ? '100%' : '0'} 50%`), (x) => ({ sx: 1 - 0.66 * fold(x), sy: 1, o: 1 - fold(x) })),
    d.move(row('width:100%;padding-inline:34px 7px', d.label(t('action_pause'), 12, { color: ON_ACCENT })), (x) => ({ o: 1 - ease(x, 7.68, 8.04) })),
    d.move(el(`position:absolute;top:0;inset-inline-start:0;width:38px;height:38px;display:grid;place-items:center;border-radius:50%;background:${ACCENT};color:${ON_ACCENT}`, glyph('pause', 17)),
      (x) => ({ s: 0.85 + 0.15 * fold(x), y: -3 * (1 - fold(x)) }))),
  (x) => ({ x: 12 + 237 * fold(x), y: 73 - 61 * fold(x) }));
  const beat = [0, 1, 2].map((i) => {
    const bar = el(`width:3px;height:18px;border-radius:2px;background:${ACCENT}`);
    d.on((x) => { bar.style.transform = `scaleY(${(2 * (0.28 + 0.17 * Math.sin(x * 10 + i * 1.7))).toFixed(3)})`; });
    return bar;
  });
  const bar = d.move(el('position:absolute;inset:0 0 auto;height:62px', d.jacket(book, 31, 44, 'position:absolute;top:8px;inset-inline-start:10px'),
    el(`position:absolute;bottom:0;inset-inline-start:8px;width:131px;height:3px;border-radius:2px;background:${ACCENT}`),
    row('position:absolute;top:22px;inset-inline-end:58px;width:17px;height:18px;justify-content:space-around', beat)),
  (x) => ({ o: ease(x, 8.55, 9.12) }));
  return d.move(el('width:298px;height:114px', paper, art, words, button, bar), (x) => ({ y: 227 * fold(x) }));
}

/* ---------- the shortcuts ---------- */

function category(which) {
  return (d) => {
    const { t, books } = d;
    const study = which === 'study';
    const chosen = (x) => x >= 1.57;
    const added = (x) => x >= 3.25;
    const changed = (x) => x >= 5.2;
    const card = 'border-radius:14px;background:var(--app-surface)';
    const wanted = study ? 'demo_reports' : 'start_fantasy';
    const shelf = [['start_fantasy', books.fantasy], ['demo_reports', books.reports]].map(([key, list]) => {
      const mine = key === wanted;
      const dot = el('.ld-radio');
      const line = row(`height:51px;margin:3px 0;padding:0 10px;${card}`, dot,
        col('width:112px;margin:0 8px;align-items:flex-start', d.label(t(key), 14), d.label(d.count(list.length), 11, { color: MUTED })),
        d.strip(list, 28, 'flex:1;min-width:0;height:39px', (x) => ease(x, 0, 4.8)));
      if (!mine) return line;
      d.toggle(line, 'is-tinted', chosen);
      d.toggle(dot, 'is-on', chosen);
      return d.tap(line, 1.46, 0.35);
    });
    const add = d.tap(row('height:32px;max-width:144px;padding:0 8px', d.flow(glyph('check', 16, `margin-inline-end:4px;color:${ACCENT_TEXT}`), added),
      d.toggle(d.label((x) => t(added(x) ? 'learn_added' : 'onboarding_add'), 12, { color: '' }), 'is-accent', (x) => !added(x))), 3.15, 0.5);
    add.classList.add('is-muted');
    const book = study ? books.coffee : books.north;
    const speeds = study && row('gap:5px', [0.8, 1, 1.25].map((value) => {
      const pill = el('.ld-row.ld-choice.is-quiet | width:57px;height:32px', d.label(d.speed(value), 13, { color: 'inherit' }));
      d.toggle(pill, 'is-on', (x) => value === (changed(x) ? 0.8 : 1));
      return value === 0.8 ? d.tap(pill, 5.12, 0.5, { pill: true }) : pill;
    }));
    const resume = !study && d.tap(row(`height:32px;padding:0 11px;border-radius:99px;background:${ACCENT};color:${ON_ACCENT}`,
      d.flow(glyph('play', 16, 'margin-inline-end:6px'), (x) => !changed(x)), d.flow(glyph('pause', 16, 'margin-inline-end:6px'), changed),
      d.label((x) => t(changed(x) ? 'action_pause' : 'detail_resume'), 14, { color: ON_ACCENT })), 5.12, 0.67, { pill: true });
    const below = d.move(row(`flex:1;padding:0 11px;${card}`, d.jacket(book, 66, 92),
      col('flex:1;min-width:0;margin-inline-start:11px;align-items:flex-start', d.label(t(study ? 'root_playback_speed' : 'library_continue_listening'), 11, { color: MUTED }),
        d.label(book.title, 17, { heading: true, css: 'margin:4px 0 9px' }), speeds || resume)),
    (x) => ({ y: 25 * (1 - ease(x, 3.41, 3.91)), o: ease(x, 3.41, 3.91) }));
    return layer('overflow:hidden', d.move(el('.ld-layer.ld-col | padding:13px',
      row('height:32px;gap:8px', d.label(t('library_collections'), 19, { heading: true, grow: true }), d.label((x) => t(chosen(x) ? wanted : 'shelves_choose'), 12, { color: MUTED, css: 'max-width:137px' })),
      shelf,
      row(`height:48px;margin:6px 0;padding:0 11px;box-shadow:inset 0 0 0 1px var(--app-divider);${card}`, el(`width:9px;height:9px;border-radius:50%;background:${study ? '#7A9B7A' : '#8B7CD9'}`),
        d.label(t(`learn_recipe_${which}_name`), 17, { heading: true, grow: true, css: 'margin:0 9px' }), d.show(add, chosen)),
      below), (x) => ({ y: 59 * (1 - ease(x, 3.32, 3.92)) })));
  };
}
export const study = category('study');
export const fiction = category('fiction');

export function favorites(d) {
  const { t, books } = d;
  const card = 'border-radius:14px;background:var(--app-surface)';
  const picks = [[books.north, 'start_fantasy', books.fantasy, 1.49], [books.coffee, 'demo_reports', books.reports, 3.14]];
  const cards = picks.map(([book, key, list, at]) => {
    const marked = (x) => x >= at + 0.07;
    const heart = d.move(el('width:23px;height:23px', d.show(glyph('heart', 23, `position:absolute;color:${MUTED}`), (x) => !marked(x)), d.show(glyph('heart-filled', 23, `position:absolute;color:${ACCENT_TEXT}`), marked)),
      (x) => ({ s: 1 + 0.21 * (ease(x, at, at + 0.21) - ease(x, at + 0.21, at + 0.45)) }));
    return col(`height:125px;margin-bottom:10px;padding:7px 11px;${card}`,
      row('height:43px', d.label(t(key), 16, { heading: true, grow: true }), d.label(d.count(list.length), 11, { color: MUTED, css: 'margin-inline-end:9px;flex:none' }), d.strip(list, 24, 'width:102px;height:34px', (x) => ease(x, 0, 4.84))),
      row('', d.bookRow(book, book.author, 'flex:1;min-width:0;width:auto'),
        d.tap(row('width:42px;height:42px;justify-content:center;border-radius:50%;background:var(--app-bg)', heart), at, 0.5, { pill: true })));
  });
  const all = d.tap(row(`height:49px;padding:0 12px;${card}`, glyph('heart', 17, `color:${ACCENT_TEXT}`), d.label(t('learn_recipe_favorites_name'), 16, { heading: true, grow: true, css: 'margin:0 10px' }), glyph('chevron-right', 17, `color:${MUTED}`)), 4.87, 0.8);
  const both = d.move(el('.ld-layer.ld-col | z-index:5;padding:14px;background:var(--app-bg)',
    d.label(t('shelf_main_name'), 22, { heading: true }),
    row('height:61px', row(`min-width:0;padding:7px 12px;border-radius:99px;background:${ACCENT};color:${ON_ACCENT}`, glyph('heart-filled', 14), d.label(t('learn_recipe_favorites_name'), 14, { color: ON_ACCENT, css: 'margin-inline-start:6px' })),
      d.label(d.count(2), 13, { color: MUTED, css: 'margin-inline-start:12px;flex:none' })),
    row('gap:14px;align-items:flex-start', picks.map(([book, key]) => col('flex:1;min-width:0;align-items:center', d.jacket(book, 124, 175), d.label(book.title, 15, { heading: true, css: 'margin-top:8px' }), d.label(t(key), 12, { color: MUTED, css: 'margin-top:2px' }))))),
  (x) => ({ x: WIDE * (1 - ease(x, 4.93, 5.37)) }));
  return layer('overflow:hidden', el('.ld-layer.ld-col | padding:13px', cards, all), d.show(both, (x) => x >= 4.93));
}
