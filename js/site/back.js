/** Keep the pre-release message until Google Play has a public listing. */
import config from '../../site.config.js';
import { t, onLang } from './i18n.js';

const PRIVACY = { en: 'Privacy policy', pl: 'Polityka prywatności' };

function link(href, label) {
  const a = document.createElement('a');
  const render = () => {
    a.href = typeof href === 'string' ? href : t(href);
    a.textContent = typeof label === 'string' ? label : t(label);
  };
  render();
  onLang(render);
  return a;
}

export function initBack() {
  if (config.storeUrl) {
    for (const a of document.querySelectorAll('[data-store-link]')) {
      a.href = config.storeUrl;
      a.hidden = false;
    }
    for (const note of document.querySelectorAll('[data-store-soon]')) note.hidden = true;
    document.querySelector('.cover__how').classList.add('button--quiet');
  }
  const links = document.querySelector('[data-links]');
  const contact = links.querySelector('[data-contact]');
  if (config.contactEmail) {
    contact.href = `mailto:${config.contactEmail}`;
    contact.textContent = config.contactEmail;
  } else contact.remove();
  if (config.privacyUrl) links.append(link(config.privacyUrl, PRIVACY));
}
