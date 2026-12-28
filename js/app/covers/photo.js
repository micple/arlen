/** Pictures of the visitor's own: checked as the app checks them, made small and kept in the browser. Nothing is sent anywhere. */

const MOST_BYTES = 8 * 1024 * 1024;
const MOST_EDGE = 8192;
const MOST_PIXELS = 32_000_000;
/** The app keeps at most 1200 px. A cover on this page is never drawn that large, and the browser's storage is small. */
const KEPT_EDGE = 800;

/** The reason is the key of the app's own words for it. */
export class InvalidPicture extends Error {
  constructor(key) { super(key); this.key = key; }
}

function known(bytes) {
  const starts = (...codes) => codes.every((code, i) => bytes[i] === code);
  return starts(0xff, 0xd8, 0xff) || starts(0x89, 0x50, 0x4e, 0x47) || (starts(0x52, 0x49, 0x46, 0x46) && String.fromCharCode(...bytes.slice(8, 12)) === 'WEBP');
}

/** WebP where the browser can write it, otherwise JPEG on white. */
function encode(canvas) {
  const webp = canvas.toDataURL('image/webp', 0.86);
  if (webp.startsWith('data:image/webp')) return webp;
  const flat = Object.assign(document.createElement('canvas'), { width: canvas.width, height: canvas.height });
  const pen = flat.getContext('2d');
  pen.fillStyle = '#fff';
  pen.fillRect(0, 0, flat.width, flat.height);
  pen.drawImage(canvas, 0, 0);
  return flat.toDataURL('image/jpeg', 0.86);
}
function draw(source, x, y, width, height, w = width, h = height) {
  const canvas = Object.assign(document.createElement('canvas'), { width: w, height: h });
  const pen = canvas.getContext('2d');
  pen.imageSmoothingQuality = 'high';
  pen.drawImage(source, x, y, width, height, 0, 0, w, h);
  return encode(canvas);
}

/** A file the visitor picked → a data: address of its small copy. Throws InvalidPicture. */
export async function readPicture(file) {
  if (file.size > MOST_BYTES) throw new InvalidPicture('queue_cover_large');
  let head;
  try { head = new Uint8Array(await file.slice(0, 12).arrayBuffer()); } catch { throw new InvalidPicture('queue_cover_access'); }
  if (!head.length) throw new InvalidPicture('queue_cover_damaged');
  if (!known(head)) throw new InvalidPicture('queue_cover_format');
  let image;
  try { image = await createImageBitmap(file, { imageOrientation: 'from-image' }); } catch { throw new InvalidPicture('queue_cover_damaged'); }
  try {
    const { width, height } = image;
    if (Math.max(width, height) > MOST_EDGE) throw new InvalidPicture('queue_cover_edge');
    if (width * height > MOST_PIXELS) throw new InvalidPicture('queue_cover_pixels');
    const k = Math.min(1, KEPT_EDGE / Math.max(width, height));
    return draw(image, 0, 0, width, height, Math.max(1, Math.round(width * k)), Math.max(1, Math.round(height * k)));
  } finally { image.close(); }
}

/** An address → the picture, decoded. */
export async function loadPicture(url) {
  const image = new Image();
  image.src = url;
  await image.decode();
  return image;
}

/** The part of a picture inside `crop`, as a data: address. */
export const cutPicture = (image, { x, y, width, height }) => draw(image, x, y, width, height);
