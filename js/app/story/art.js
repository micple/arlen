/** The drawn pictures (StoryArt.kt, VolumeArt.kt) as addresses of small SVG pictures, each made once. Path data: data/story/drawings.json. */
import { drawings as d } from './data.js';

const MIDNIGHT = '#12242F';
const GILT = '#FFDB93';
const BRONZE = '#A35917';
const PARCHMENT = '#FFDEA1';
const BRASS = '#BC7932';
const made = new Map();
function picture(key, w, h, body) {
  if (!made.has(key)) {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w * 4}" height="${h * 4}" viewBox="0 0 ${w} ${h}" fill="none" stroke-linecap="round" stroke-linejoin="round">${body()}</svg>`;
    made.set(key, `data:image/svg+xml,${encodeURIComponent(svg)}`);
  }
  return made.get(key);
}
const line = (id, [x1, y1], [x2, y2], colours) => `<linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}">${stops(colours)}</linearGradient>`;
const round = (id, x, y, r, colours) => `<radialGradient id="${id}" gradientUnits="userSpaceOnUse" cx="${x}" cy="${y}" r="${r}">${stops(colours)}</radialGradient>`;
const stops = (colours) => colours.map((c, i) => `<stop offset="${i / (colours.length - 1)}" stop-color="${c}"/>`).join('');
const GOLD = line('g', [14, 18], [80, 86], ['#FFECB0', '#E9A953', '#FFE6A3', '#C07832']);
const disc = (r, fill, y = 50) => `<circle cx="50" cy="${y}" r="${r}" fill="${fill}"/>`;
const ring = (r, stroke, width, y = 50, more = '') => `<circle cx="50" cy="${y}" r="${r}" stroke="${stroke}" stroke-width="${width}"${more}/>`;
const path = (data, stroke, width, more = '') => `<path d="${data}" stroke="${stroke}" stroke-width="${width}"${more}/>`;
const constellation = (r, colour) => Array.from({ length: 24 }, (_, i) => `<g transform="rotate(${i * 15} 50 50) translate(50 ${50 - r})" fill="${colour}">${i % 6 ? '<circle r=".85"/>' : `<path d="${d.spark}"/>`}</g>`).join('');

/** The closed side of a secret: only its section shows. */
export const secretBack = (chapter) => picture(`back:${chapter}`, 100, 100, () => `<defs>${GOLD}${round('n', 50, 50, 36, ['#37505A', MIDNIGHT])}</defs>
${disc(46.5, MIDNIGHT)}${ring(45, 'url(#g)', 1.7)}${disc(36, 'url(#n)')}${ring(35, GILT, 0.6, 50, ' stroke-opacity=".35"')}${constellation(40, GILT)}${path(d.sections[chapter], 'url(#g)', 2.7)}
<path d="${d.shield}" fill="#BD3A12" stroke="${GILT}" stroke-width="1.2"/><path d="M46 87V91M50 85V93M54 87V91" stroke="${GILT}" stroke-width="2"/>`);

function waxOutline() {
  const points = Array.from({ length: 181 }, (_, i) => {
    const t = (i * Math.PI) / 90;
    const r = 45 + 1.5 * Math.sin(7 * t) + 1.4 * Math.cos(11 * t) + 0.6 * Math.sin(17 * t);
    return `${(50 + r * Math.cos(t)).toFixed(2)} ${(49 + r * Math.sin(t)).toFixed(2)}`;
  });
  return `M${points.join('L')}Z`;
}
export const waxSeal = () => picture('wax', 100, 100, () => {
  const wax = waxOutline();
  return `<defs>${GOLD}${line('w', [20, 2], [74, 96], ['#E18F2B', '#FFEE9B', '#B5590E', '#FFD466', BRONZE])}${round('m', 42, 40, 49, ['#FFDF83', '#FABC51', '#C27318', BRONZE])}</defs>
<path d="${wax}" transform="translate(0 2)" fill="#73350F"/><path d="${wax}" fill="url(#w)" stroke="#8F4409" stroke-width=".65"/>
${disc(37, 'url(#m)')}${ring(38, '#773811', 1.7, 49)}${ring(38, 'url(#g)', 2.7)}${ring(33, 'url(#g)', 1)}${constellation(33, '#90460F')}
${path(d.bookStamp, '#FFECA8', 2.7, ' transform="translate(0 1.5)"')}${path(d.bookStamp, '#863F0B', 2.7)}`;
});
/** Stands where a picture is still loading. */
export const blank = () => picture('blank', 100, 100, () => `<defs>${GOLD}</defs>${disc(42, MIDNIGHT)}${ring(41, 'url(#g)', 1.7)}${path(d.bookStamp, GILT, 2.7)}`);

const box = (x, y, w, h, r, more) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" ${more}/>`;
/** A volume of "My story", 120 x 162. design: 0 Forest, 1 Burgundy, 2 Midnight. */
export const volumeArt = (volume, design) => picture(`volume:${volume}:${design}`, 120, 162, () => {
  const { leather, edge } = d.bindings[design];
  const crest = d.crests[Math.min(volume, d.crests.length) - 1];
  const rays = Array.from({ length: 36 }, (_, i) => `<path d="M0 22V${i % 2 ? 32 : 37}" transform="rotate(${i * 10})"/>`).join('');
  const dots = Array.from({ length: 24 }, (_, i) => `<circle cx="50" cy="8" r="${i % 6 ? 0.65 : 1.8}" transform="rotate(${i * 15} 50 50)" fill="${PARCHMENT}"/>`).join('');
  const diamonds = [-11, 0, 11].map((x) => { const r = x ? 1.6 : 3.8; return `<rect x="${x - r}" y="${-r}" width="${2 * r}" height="${2 * r}" transform="rotate(45 ${x} 0)" fill="${PARCHMENT}"/>`; }).join('');
  return `<defs>${line('c', [8, 0], [112, 152], [leather, edge, leather])}${line('s', [3, 0], [20, 0], [edge, leather, edge, leather])}${line('p', [5, 10], [80, 75], [PARCHMENT, BRASS, PARCHMENT])}</defs>
${box(3, 6, 114, 155, 7, `fill="${edge}"`)}${box(7, 8, 108, 151, 5, `fill="${PARCHMENT}"`)}<path d="M12 154H111M12 155.5H111M12 157H111" stroke="${BRASS}" stroke-width=".45"/>
${box(3, 1, 114, 152, 5, 'fill="url(#c)"')}${box(3, 1, 17, 152, 5, 'fill="url(#s)"')}<path d="M4 14H18M4 19H18M4 134H18M4 139H18" stroke="${BRASS}" stroke-width="1.5" stroke-linecap="butt"/>
${box(23, 8, 86, 137, 2, `stroke="${PARCHMENT}"`)}${box(26, 11, 80, 131, 14, `stroke="${BRASS}" stroke-width=".7"`)}
<g transform="translate(66 76)"><g stroke="${BRASS}" stroke-opacity=".7" stroke-width=".55">${rays}</g>
<g transform="translate(-30 -30) scale(.6)">${disc(48, 'url(#p)')}${disc(45, '#132D30')}${ring(39, 'url(#p)', 1.3)}${dots}${path(crest, PARCHMENT, 2.4)}</g>
${[-47, 47].map((y) => `<g transform="translate(0 ${y})"><path d="M-24 0H24" stroke="${BRASS}" stroke-width=".9"/>${diamonds}</g>`).join('')}</g>`;
});

/** What a rank's book gains with every level inside its rank; in the accent, so it is part of the page. */
export function ornament(step) {
  if (step < 2) return '';
  const corners = [0, 90, 180, 270].map((a) => `<path d="${d.corner}" transform="rotate(${a} 50 50)"/>`).join('');
  return `<svg class="sy-ornament" viewBox="0 0 100 100" fill="none" stroke="currentColor" stroke-width=".7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d.rule}"/>${step >= 3 ? corners : ''}${step >= 4 ? '<rect x="4" y="4" width="92" height="92" stroke-opacity=".46" stroke-width=".55"/>' : ''}${step >= 5 ? `<path d="${d.ribbon}" fill="currentColor" stroke="none"/>` : ''}</svg>`;
}
