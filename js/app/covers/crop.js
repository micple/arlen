/** "Crop image" (CoverCrop.kt): a frame over the whole picture, moved by hand or with sliders. All sizes in pixels of the picture. */
import { createSlider, onTap, render, setAttr, setText, TRACK, trackPainter } from '../index.js';
import { cutPicture, loadPicture } from './photo.js';
import { HEAD, openWindow } from './pieces.js';

const MODES = [['full', 'cover_full'], ['book', 'cover_portrait'], ['square', 'cover_square'], ['free', 'cover_free']];
const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));
const GRIP = 18; // how near an edge a finger takes hold of it

/** The sums of CropFrame. A box is { mode, x, y, width, height }, whole numbers inside the picture. */
export function cropFrame(width, height) {
  const least = { w: Math.min(16, width), h: Math.min(16, height) };
  const full = { mode: 'full', x: 0, y: 0, width, height };
  const move = (box, x, y) => ({ ...box, x: clamp(Math.round(x), 0, width - box.width), y: clamp(Math.round(y), 0, height - box.height) });
  function resize(box, w, h) {
    const [nw, nh] = [clamp(Math.round(w), 1, width), clamp(Math.round(h), 1, height)];
    return move({ ...box, width: nw, height: nh }, box.x + (box.width - nw) / 2, box.y + (box.height - nh) / 2);
  }
  function fit(mode) {
    if (mode === 'full') return full;
    if (mode === 'free') return { ...full, mode };
    const ratio = mode === 'book' ? 300 / 422 : 1;
    return resize({ ...full, mode }, Math.min(width, height * ratio), Math.min(height, width / ratio));
  }
  const maxZoom = (mode) => Math.max(1, Math.min(6, fit(mode).width / 16, fit(mode).height / 16));
  function zoom(box, scale) {
    const base = fit(box.mode);
    const k = clamp(scale, 1, maxZoom(box.mode));
    return resize(box, base.width / k, base.height / k);
  }
  const range = (box, side) => ({ left: [0, box.x + box.width - least.w], right: [box.x + least.w, width], top: [0, box.y + box.height - least.h], bottom: [box.y + least.h, height] })[side];
  const position = (box, side) => ({ left: box.x, right: box.x + box.width, top: box.y, bottom: box.y + box.height })[side];
  function adjust(box, side, value) {
    const edge = clamp(Math.round(value), ...range(box, side));
    return { left: { ...box, x: edge, width: box.width + box.x - edge }, right: { ...box, width: edge - box.x }, top: { ...box, y: edge, height: box.height + box.y - edge }, bottom: { ...box, height: edge - box.y } }[side];
  }
  return { width, height, least, full, move, resize, fit, maxZoom, zoom, range, position, adjust };
}

const SIDES = [['left', 'cover_left_edge'], ['right', 'cover_right_edge'], ['top', 'cover_top_edge'], ['bottom', 'cover_bottom_edge']];

/** option: a picture ({ src, crop }). onDone({ crop, shown }): crop is null for the whole picture. */
export async function openCrop(phone, host, option, onDone) {
  const { t } = phone;
  const image = await loadPicture(option.src);
  if (!host.isConnected) return;
  const frame = cropFrame(image.naturalWidth, image.naturalHeight);
  openWindow(phone, host, {
    label: t('cover_crop'),
    build(el, close) {
      el.classList.add('cov-crop');
      let box = option.crop ?? frame.full;
      const ui = render(el, `${HEAD(t, { title: t('cover_crop'), actions: `<button type="button" class="ap-btn ap-filled" data-act="crop-try" data-ref="done">${t('cover_try')}</button>` })}
<div class="cov-crop-room"><div class="cov-crop-image" data-ref="image" data-act="crop-image"><div class="cov-crop-box" data-ref="box"><i></i><i></i><i></i><i></i></div></div></div>
<div class="cov-crop-controls" data-scroll><div class="cov-chips" role="group" aria-label="${t('cover_crop')}">${MODES.map(([mode, key]) => `<button type="button" class="ap-btn ap-chip" data-act="crop-${mode}" data-mode="${mode}">${t(key)}</button>`).join('')}</div>
<div data-ref="sliders"></div><p class="ap-t-label-large cov-crop-size" data-ref="size" role="status"></p></div>`);
      const chips = [...el.querySelectorAll('[data-mode]')];
      ui.image.style.setProperty('--ratio', (frame.width / frame.height).toFixed(5));
      ui.image.style.backgroundImage = `url("${option.src}")`;
      let sliders = [];
      let made = '';

      const set = (next) => { box = next; update(); };
      function slider(act, key, min, max, step, value, change, text) {
        const row = document.createElement('div');
        row.className = 'cov-crop-row';
        row.innerHTML = `<span class="ap-t-label-large">${t(key)}</span><div class="ap-m3" data-act="${act}" aria-label="${t(key)}">${TRACK}</div>`;
        const track = row.lastElementChild;
        const own = createSlider(track, { min, max, step, page: step * 5, value, set: change, text, paint: trackPainter(track) });
        ui.sliders.append(row);
        sliders.push({ row, own, min, max });
      }
      function makeSliders() {
        ui.sliders.textContent = '';
        sliders = [];
        const px = (value) => `${Math.round(value)} px`;
        const step = Math.max(1, Math.round(Math.max(frame.width, frame.height) / 100));
        if (box.mode === 'free') {
          for (const [side, key] of SIDES) slider(`crop-edge-${side}`, key, () => frame.range(box, side)[0], () => frame.range(box, side)[1], step, () => frame.position(box, side), (v) => set(frame.adjust(box, side, v)), px);
        } else if (box.mode !== 'full') {
          slider('crop-zoom', 'cover_scale', () => 1, () => frame.maxZoom(box.mode), 0.1, () => frame.fit(box.mode).width / box.width, (v) => set(frame.zoom(box, v)), (v) => `${v.toFixed(1)}×`);
          slider('crop-x', 'cover_horizontal', () => 0, () => frame.width - box.width, step, () => box.x, (v) => set(frame.move(box, v, box.y)), px);
          slider('crop-y', 'cover_vertical', () => 0, () => frame.height - box.height, step, () => box.y, (v) => set(frame.move(box, box.x, v)), px);
        }
      }
      function update() {
        if (made !== box.mode) { made = box.mode; makeSliders(); }
        for (const chip of chips) setAttr(chip, 'aria-pressed', String(chip.dataset.mode === box.mode));
        const pc = (n, of) => `${((n / of) * 100).toFixed(3)}%`;
        Object.assign(ui.box.style, { left: pc(box.x, frame.width), top: pc(box.y, frame.height), width: pc(box.width, frame.width), height: pc(box.height, frame.height) });
        ui.box.dataset.mode = box.mode;
        for (const { row, own, min, max } of sliders) { row.hidden = max() <= min(); if (!row.hidden) own.update(); }
        setText(ui.size, `${box.width} × ${box.height} px`);
      }

      /* One finger moves the frame, or an edge of a free one; two change its size. */
      const fingers = new Map();
      let start = null; // { box, edge, x, y, spread }
      const middle = () => {
        const all = [...fingers.values()];
        const [x, y] = [0, 1].map((i) => all.reduce((sum, p) => sum + p[i], 0) / all.length);
        return { x, y, spread: all.length > 1 ? Math.hypot(all[0][0] - all[1][0], all[0][1] - all[1][1]) : 0 };
      };
      const place = (event) => { // in pixels of the picture
        const a = ui.image.getBoundingClientRect();
        return [((event.clientX - a.left) / a.width) * frame.width, ((event.clientY - a.top) / a.height) * frame.height];
      };
      function edgeAt([x, y]) {
        const reach = (GRIP * frame.width) / (ui.image.offsetWidth || 1);
        if (box.mode !== 'free' || x < box.x - reach || x > box.x + box.width + reach || y < box.y - reach || y > box.y + box.height + reach) return null;
        const [side, far] = SIDES.map(([name]) => [name, Math.abs((name === 'left' || name === 'right' ? x : y) - frame.position(box, name))]).sort((a, b) => a[1] - b[1])[0];
        return far <= reach ? side : null;
      }
      ui.image.addEventListener('pointerdown', (event) => {
        if (box.mode === 'full' || event.button > 0) return;
        const at = place(event);
        const edge = fingers.size ? null : edgeAt(at);
        fingers.set(event.pointerId, at);
        try { ui.image.setPointerCapture(event.pointerId); } catch { /* scripted pointer */ }
        start = { box, edge, ...middle() };
      });
      ui.image.addEventListener('pointermove', (event) => {
        if (!fingers.has(event.pointerId)) return;
        fingers.set(event.pointerId, place(event));
        const to = middle();
        const [dx, dy] = [to.x - start.x, to.y - start.y];
        if (start.edge) { set(frame.adjust(start.box, start.edge, frame.position(start.box, start.edge) + (start.edge === 'left' || start.edge === 'right' ? dx : dy))); return; }
        const moved = frame.move(start.box, start.box.x + dx, start.box.y + dy);
        const k = start.spread ? to.spread / start.spread : 1;
        if (k === 1) set(moved);
        else if (box.mode === 'free') set(frame.resize(moved, clamp(start.box.width / k, frame.least.w, frame.width), clamp(start.box.height / k, frame.least.h, frame.height)));
        else set(frame.zoom(moved, (frame.fit(box.mode).width / start.box.width) * k));
      });
      for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) ui.image.addEventListener(type, (event) => {
        if (fingers.delete(event.pointerId) && fingers.size) start = { box, edge: null, ...middle() };
      });

      for (const chip of chips) onTap(chip, () => set(frame.fit(chip.dataset.mode)));
      onTap(ui.back, close);
      onTap(ui.done, () => {
        const whole = box.width === frame.width && box.height === frame.height;
        const crop = whole ? null : { ...box };
        const shown = whole ? option.src : cutPicture(image, box);
        close();
        onDone({ crop, shown });
      });
      update();
    },
  });
}
