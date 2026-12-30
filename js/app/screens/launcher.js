/**
 * A plain Android home screen, to show Arlen being closed and opened again.
 * The other icons are neutral drawings of our own; only Arlen's responds.
 */
import { keyOf } from '../edition.js';
import { registerScreen } from '../phone.js';
import { onTap, render, setText } from '../dom.js';

const ARLEN = new URL('../../../assets/brand/arlen-icon.svg', import.meta.url).href;
const tile = (key, d, label) => `<span class="ap-app"><span class="ap-app-icon ap-app-${key}"><svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${d}</svg></span><span class="ap-app-name">${label}</span></span>`;

registerScreen('launcher', {
  statusInk: 'light',
  mount(el, phone) {
    const { t } = phone;
    const ui = render(el, `
<div class="ap-home">
  <div class="ap-home-clock" aria-hidden="true"><p data-ref="time"></p><p data-ref="date"></p></div>
  <div class="ap-home-grid">
    <div class="ap-home-row" aria-hidden="true">
      ${tile('calendar', '<path d="M5 6h14v13H5zM5 10h14M9 4v3M15 4v3"/>', t('sys_calendar'))}
      ${tile('photos', '<path d="M4 6h16v12H4zM4 16l5-5 4 4 2-2 5 4"/><circle cx="15.500" cy="9.500" r="1.300"/>', t('sys_photos'))}
      ${tile('clock', '<circle cx="12" cy="12" r="8"/><path d="M12 7.500V12l3 2"/>', t('sys_clock'))}
      ${tile('files', '<path d="M4 7a2 2 0 0 1 2-2h4l2 2h6a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2z"/>', t('sys_files'))}
    </div>
    <div class="ap-home-row">
      ${`<span aria-hidden="true">${tile('phone', '<path d="M6 4h3l2 5-2.500 1.500a11 11 0 0 0 5 5L15 13l5 2v3a2 2 0 0 1-2 2A14 14 0 0 1 4 6a2 2 0 0 1 2-2z"/>', t('sys_phone'))}</span>`}
      ${`<span aria-hidden="true">${tile('messages', '<path d="M5 5h14v11H10l-5 4z"/>', t('sys_messages'))}</span>`}
      ${`<span aria-hidden="true">${tile('camera', '<path d="M4 8h4l1.500-2h5L16 8h4v11H4z"/><circle cx="12" cy="13" r="3.200"/>', t('sys_camera'))}</span>`}
      <button type="button" class="ap-btn ap-app" data-act="open-arlen" data-ref="arlen"><img class="ap-app-icon" src="${ARLEN}" width="56" height="56" alt="" draggable="false"><span class="ap-app-name">Arlen</span></button>
    </div>
  </div>
</div>`);
    // "Screen on launch" (screens/settings.js keeps it). A demonstration has its own script.
    const first = () => { try { return !phone.scripting && JSON.parse(localStorage.getItem(keyOf('arlen-site:settings:v1')))?.start === 'library' ? 'library' : 'player'; } catch { return 'player'; } };
    onTap(ui.arlen, () => phone.show(first(), { transition: 'app' }));
    const tell = () => {
      const now = new Date();
      const lang = phone.el.lang || 'en';
      let date = '';
      try { date = now.toLocaleDateString(lang, { weekday: 'long', day: 'numeric', month: 'long' }); } catch { date = now.toLocaleDateString(); }
      setText(ui.time, `${now.getHours()}:${String(now.getMinutes()).padStart(2, '0')}`);
      setText(ui.date, date);
    };
    return { update: tell };
  },
});
