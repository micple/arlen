/** coverTint() of CoverScene.kt: the strongest hue of a picture sampled at 32 x 32, or null for a nearly grey one. Loaded only for a book's own picture. */
const known = new Map();

function strongest(data) {
  const bins = Array.from({ length: 12 }, () => [0, 0, 0, 0]);
  for (let i = 0; i < data.length; i += 4) {
    const [r, g, b] = [data[i], data[i + 1], data[i + 2]];
    const hi = Math.max(r, g, b);
    const lo = Math.min(r, g, b);
    const w = hi - lo;
    if (w < 34 || hi < 58 || lo > 202) continue;
    const hue = hi === r ? (g - b) / w : hi === g ? (b - r) / w + 2 : (r - g) / w + 4;
    const bin = bins[(Math.floor(hue * 2 + 0.5) + 12) % 12];
    bin[0] += r * w; bin[1] += g * w; bin[2] += b * w; bin[3] += w;
  }
  const best = bins.reduce((a, b) => (b[3] > a[3] ? b : a));
  return best[3] > 1600 ? `rgb(${best.slice(0, 3).map((v) => Math.floor(v / best[3])).join(' ')})` : null;
}

/** Resolves to a CSS colour or null. The picture must come from this site or from a data: address. */
export function tintOf(url) {
  if (!known.has(url)) {
    known.set(url, (async () => {
      const image = new Image();
      image.src = url;
      await image.decode();
      const canvas = Object.assign(document.createElement('canvas'), { width: 32, height: 32 });
      const pen = canvas.getContext('2d', { willReadFrequently: true });
      pen.imageSmoothingQuality = 'high';
      pen.drawImage(image, 0, 0, 32, 32);
      return strongest(pen.getImageData(0, 0, 32, 32).data);
    })().catch(() => null));
  }
  return known.get(url);
}
