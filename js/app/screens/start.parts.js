/** The line about covers that stands under the demonstration and in the import window (CollectionImportSheet.kt: AutomaticCoverNote). */
import { paintCover } from '../index.js';

export const coverNote = (t) => `<div class="sg-note"><span class="sg-note-cover" aria-hidden="true"></span><p>${t('ux_import_covers')}</p></div>`;
export function paintNotes(el, t) {
  for (const slot of el.querySelectorAll('.sg-note-cover')) paintCover(slot, { id: 'demo-north', title: t('demo_north'), author: '' }, { look: { design: 'LP01' } });
}
