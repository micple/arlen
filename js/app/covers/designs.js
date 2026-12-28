/**
 * The app's 104 cover designs. Written by tools/app2/build/skin/generate.mjs from the app's assets/covers/catalog.json,
 * tools/app2/export/cover-tints.json and the names in docs/spec2/4-catalog-covers.md, 3.2. Pictures: assets/designs/<id>-s|m|l.webp.
 */
const STYLES = { l: 'literacki', k: 'klasyczny', p: 'prosty', m: 'mocny' };
/** Two letters of an id → the genre, in the app's order. */
export const SECTIONS = Object.freeze({
  LP: Object.freeze({ en: 'Literary fiction', pl: 'Literatura piękna' }),
  PS: Object.freeze({ en: 'Psychology', pl: 'Psychologia' }),
  FA: Object.freeze({ en: 'Fantasy', pl: 'Fantastyka' }),
  SF: Object.freeze({ en: 'Science fiction', pl: 'Science fiction' }),
  TH: Object.freeze({ en: 'Thriller', pl: 'Thriller' }),
  SE: Object.freeze({ en: 'Action', pl: 'Sensacja' }),
  HO: Object.freeze({ en: 'Horror', pl: 'Horror' }),
  KR: Object.freeze({ en: 'Crime', pl: 'Kryminał' }),
  RO: Object.freeze({ en: 'Romance', pl: 'Romans' }),
  PR: Object.freeze({ en: 'Travel and reportage', pl: 'Podróże i reportaż' }),
  UN: Object.freeze({ en: 'Universal', pl: 'Uniwersalne' }),
});
// id: [ink, style (< = set from the left), tint, English name, Polish name]
const TABLE = {
  LP01: ['#542c33', 'l', '#EBB475', 'Hills', 'Pagórki'],
  LP02: ['#fff0cc', 'l', '#11494E', 'Breeze', 'Powiew'],
  LP03: ['#143f58', 'l', '#EEBC8D', 'Clearing', 'Prześwit'],
  LP04: ['#57263f', 'l', '#EAA49C', 'Meadow', 'Łąka'],
  LP05: ['#f5da99', 'k<', '#1E284D', 'Dusk', 'Zmierzch'],
  LP06: ['#173747', 'l', '#4B909C', 'Rhythm of waves', 'Rytm fal'],
  LP07: ['#ffedb9', 'l', '#1F5D44', 'Foliage', 'Listowie'],
  LP08: ['#242947', 'l', null, 'Frost', 'Szron'],
  PS01: ['#2c2f42', 'p', '#F3CA9D', 'Layers', 'Warstwy'],
  PS02: ['#f8e6c4', 'l<', '#B05549', 'Threads', 'Nici'],
  PS03: ['#102a43', 'l', '#5FA7BA', 'Perspective', 'Perspektywa'],
  PS04: ['#512343', 'l', '#EA9686', 'Balance', 'Balans'],
  PS05: ['#15433f', 'p', '#EAE4BF', 'Circles', 'Kręgi'],
  PS06: ['#ffdfb4', 'k', '#562F6A', 'Attention', 'Uwaga'],
  PS07: ['#14423e', 'l', '#E8DCA4', 'Growth', 'Wzrost'],
  PS08: ['#26284f', 'l', '#F5D2AD', 'Dialogue', 'Dialog'],
  FA01: ['#ffe8aa', 'k', '#9F3939', 'Golden peaks', 'Złote szczyty'],
  FA02: ['#fff2c6', 'k', '#133954', 'Star gate', 'Gwiezdne wrota'],
  FA03: ['#ffe4a8', 'k', '#135853', 'Crescent', 'Sierp'],
  FA04: ['#ffe2bb', 'l', '#422658', 'Old forest', 'Stary las'],
  FA05: ['#18314a', 'l', '#A1DBD7', 'Above the clouds', 'Nad chmurami'],
  FA06: ['#ffe3a2', 'k', '#393B65', 'Feathers', 'Pióra'],
  FA07: ['#ffd199', 'k', '#48162F', 'Rosette', 'Rozeta'],
  FA08: ['#fce2ac', 'l', '#29265A', 'Aurora', 'Zorza'],
  SF01: ['#fce7bf', 'p', '#2D4162', 'Orbits', 'Orbity'],
  SF02: ['#162839', 'm', '#49748B', 'Blue horizon', 'Błękitny horyzont'],
  SF03: ['#fcebd6', 'p<', '#3D235D', 'Neon', 'Neony'],
  SF04: ['#421931', 'm', '#F7AE72', 'Dimensions', 'Wymiary'],
  SF05: ['#d4f8d3', 'p', '#266C75', 'Signals', 'Sygnały'],
  SF06: ['#ffdbc0', 'm<', '#3F244E', 'Network', 'Sieć'],
  SF07: ['#20363e', 'm', '#ECBC81', 'Flyby', 'Przelot'],
  SF08: ['#ffdfb6', 'p', '#AA5E53', 'Curvature', 'Zakrzywienie'],
  TH01: ['#f6e8cd', 'm', '#BB262A', 'Crevice', 'Szczelina'],
  TH02: ['#193135', 'm<', '#274F4F', 'Fog', 'Mgła'],
  TH03: ['#2b2023', 'm', '#E2C397', 'Gaze', 'Spojrzenie'],
  TH04: ['#f7d566', 'l', '#193345', 'Windows', 'Okna'],
  TH05: ['#0c2130', 'l', '#4D999C', 'Depth', 'Głębia'],
  TH06: ['#fff0ce', 'k', '#993935', 'Branches', 'Gałęzie'],
  TH07: ['#e5efdb', 'm', '#A44944', 'Shards', 'Odłamki'],
  TH08: ['#fff2ce', 'l<', '#184050', 'Rain', 'Deszcz'],
  SE01: ['#371936', 'm', '#F7B367', 'Streaks', 'Smugi'],
  SE02: ['#221f27', 'm', '#E4974B', 'Ridge', 'Grań'],
  SE03: ['#fff0ce', 'm', '#1E4561', 'Spotlights', 'Reflektory'],
  SE04: ['#b9fae4', 'p', '#1E6977', 'Radar', 'Radar'],
  SE05: ['#1f2027', 'm<', '#D23F2A', 'Acceleration', 'Przyspieszenie'],
  SE06: ['#1a3246', 'p', '#87C0C1', 'Crossing', 'Przeprawa'],
  SE07: ['#ffdfac', 'm<', '#D1733C', 'Sparks', 'Iskry'],
  SE08: ['#b5f0e2', 'p', '#1C3D52', 'Tunnel', 'Tunel'],
  HO01: ['#e4e6cc', 'k', '#2C4B4E', 'Black forest', 'Czarny bór'],
  HO02: ['#ffe4c5', 'm', '#8A1A1D', 'Eclipse', 'Zaćmienie'],
  HO03: ['#fbd4b2', 'k', '#983B3C', 'Thresholds', 'Progi'],
  HO04: ['#301e28', 'k', '#D8CDA2', 'Thorn', 'Cierń'],
  HO05: ['#d7e2df', 'p', '#1C3751', 'Echo', 'Echo'],
  HO06: ['#f7d8b8', 'm<', '#B13833', 'Slash', 'Rozcięcie'],
  HO07: ['#ffe0bd', 'k', '#962B2C', 'Flock', 'Stado'],
  HO08: ['#c6e5cb', 'l', '#992B34', 'Thicket', 'Gęstwina'],
  KR01: ['#e5e5c4', 'm', '#19303E', 'Fingerprints', 'Linie papilarne'],
  KR02: ['#25242a', 'l', '#D3BC9E', 'Connections', 'Powiązania'],
  KR03: ['#ffdfa1', 'k', '#C48153', 'Back alley', 'Zaułek'],
  KR04: ['#eadfb9', 'p<', '#223E4E', 'Street map', 'Plan ulic'],
  KR05: ['#1a252f', 'm', '#CDB06A', 'Light and shadow', 'Światłocień'],
  KR06: ['#ffe9c0', 'l', '#B62E2F', 'Halftone', 'Raster'],
  KR07: ['#ffedbd', 'k', '#1B5352', 'Close-up', 'Zbliżenie'],
  KR08: ['#21232c', 'm', '#D9A742', 'Boundary', 'Granica'],
  RO01: ['#ffdfb4', 'l', '#642142', 'Bouquet', 'Bukiet'],
  RO02: ['#592138', 'l', '#E9827F', 'Ribbons', 'Wstążki'],
  RO03: ['#512349', 'l', '#C382A2', 'Down', 'Puch'],
  RO04: ['#ffedcc', 'k', '#184043', 'Petals', 'Płatki'],
  RO05: ['#ffe7ce', 'l', '#472C58', 'Constellations', 'Konstelacje'],
  RO06: ['#782036', 'l', '#F0D0A6', 'Embroidery', 'Haft'],
  RO07: ['#54233d', 'k', '#EF8E94', 'Spring', 'Wiosna'],
  RO08: ['#ffefcf', 'l', '#C6515A', 'Two waves', 'Dwie fale'],
  PR01: ['#593122', 'm', '#EFB26C', 'Dunes', 'Wydmy'],
  PR02: ['#122f4a', 'l', '#225979', 'Glaciers', 'Lodowce'],
  PR03: ['#fff2c2', 'p<', '#377A62', 'Trail', 'Szlak'],
  PR04: ['#0b4552', 'l', '#FDD998', 'Headlands', 'Przylądki'],
  PR05: ['#18384b', 'p', '#EAB77B', 'Tiles', 'Kafelki'],
  PR06: ['#fff4ce', 'k', '#19435E', 'North', 'Północ'],
  PR07: ['#193a31', 'l', '#E8DB92', 'Meanders', 'Meandry'],
  PR08: ['#243644', 'k', '#D9AB78', 'Directions', 'Kierunki'],
  UN01: ['#203541', 'l', '#F0C090', 'Arc', 'Łuk'],
  UN02: ['#e9f8dd', 'p', '#153047', 'Pulse', 'Puls'],
  UN03: ['#303126', 'l', '#EAB887', 'Arrangement', 'Układ'],
  UN04: ['#f8debf', 'k', '#975657', 'Weave', 'Splot'],
  UN05: ['#143d3b', 'p', '#A9D1BC', 'Mosaic', 'Mozaika'],
  UN06: ['#ffe9d0', 'p', '#2D2B5F', 'Prism', 'Pryzmat'],
  UN07: ['#381f35', 'm', '#E9AE67', 'Fluting', 'Ryfle'],
  UN08: ['#feedc7', 'l', '#215965', 'Bands', 'Wstęgi'],
  UN09: ['#302d2b', 'l', '#E8B58B', 'Accordion', 'Harmonijka'],
  UN10: ['#f0efda', 'p<', '#1B3B4B', 'Cutout', 'Wykrój'],
  UN11: ['#1b384f', 'k', '#678FA8', 'Tracing', 'Kalka'],
  UN12: ['#ffead1', 'm<', '#D2473C', 'Overlap', 'Zakładka'],
  UN13: ['#203b31', 'k', '#CACFAA', 'Herbarium', 'Zielnik'],
  UN14: ['#f9e3bc', 'l', '#212E46', 'Filigree', 'Filigran'],
  UN15: ['#253d5c', 'p', '#E0C49F', 'Azulejo', 'Azulejo'],
  UN16: ['#f6dfc9', 'k', '#5F3045', 'Palmette', 'Palmeta'],
  UN17: ['#292f2f', 'p', null, 'Contour lines', 'Warstwice'],
  UN18: ['#ecedca', 'k', '#346C62', 'Incision', 'Nacięcie'],
  UN19: ['#3c234a', 'l<', '#D1777C', 'Ellipses', 'Elipsy'],
  UN20: ['#f4e7c9', 'm<', '#B68560', 'Greek key', 'Meander'],
  UN21: ['#292422', 'k', '#DBBC9A', 'Ink', 'Tusz'],
  UN22: ['#f3e7d4', 'p', '#9E6E4E', 'Warp', 'Osnowa'],
  UN23: ['#173740', 'l<', '#457174', 'Terrazzo', 'Lastryko'],
  UN24: ['#f7edda', 'l', '#203853', 'Marble', 'Marmur'],
};
/** { id, section, ink, style, left, tint, name: { en, pl } }. tint is null for the two designs without a strong colour: the app uses its muted colour then. */
export const DESIGNS = Object.freeze(Object.entries(TABLE).map(([id, [ink, style, tint, en, pl]]) => Object.freeze({
  id, section: id.slice(0, 2), ink, style: STYLES[style[0]], left: style.endsWith('<'), tint, name: Object.freeze({ en, pl }),
})));
const byId = new Map(DESIGNS.map((d) => [d.id, d]));
export const design = (id) => byId.get(id) ?? null;

const FOLDER = new URL('../../../assets/designs/', import.meta.url).href;
/** The picture without words. size: 's' 150, 'm' 300, 'l' 600 px wide. */
export const designUrl = (id, size = 'm') => `${FOLDER}${id}-${size}.webp`;

/** Java's String.hashCode as an unsigned number: the app picks designs and scenes by it. */
export function javaHash(text) {
  let hash = 0;
  for (let i = 0; i < text.length; i++) hash = (Math.imul(hash, 31) + text.charCodeAt(i)) >>> 0;
  return hash;
}
/** The stand-in of a recording without a picture (CoverPolicy.kt): the same one in the catalogue and in the library. */
export function standIn(id, section = 'UN') {
  const pool = DESIGNS.filter((d) => d.section === (SECTIONS[section] ? section : 'UN'));
  return pool[javaHash(String(id)) % pool.length].id;
}
