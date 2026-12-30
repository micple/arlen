import { t, onLang } from './i18n.js';
import config from '../../site.config.js';
import { initThemeSwitch } from './theme-switch.js';

document.documentElement.classList.remove('no-js');
initThemeSwitch();
const email = document.querySelector('[data-contact]');
const button = document.querySelector('.mail button');
const status = document.querySelector('.mail [role="status"]');
if (config.contactEmail) {
  email.textContent = config.contactEmail;
  email.href = 'mailto:' + config.contactEmail;
}
if (navigator.clipboard?.writeText) {
  button.hidden = false;
  button.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(email.textContent);
      status.textContent = t({ pl: 'Adres skopiowany', en: 'Address copied' });
    } catch {
      status.textContent = t({ pl: 'Zaznacz adres i skopiuj go ręcznie.', en: 'Select the address and copy it manually.' });
    }
  });
  onLang(() => { status.textContent = ''; });
}
