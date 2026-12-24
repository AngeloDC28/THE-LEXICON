/**
 * Compute a photo's fingerprint (dHash, 17×16 greyscale, 256 bits): see hamming.mjs.
 * Used by image-extras.mjs (every archive photo) and gallery.mjs (gallery
 * looks), so both sides are fingerprinted the same way.
 */
import sharp from 'sharp';
export { hamming, SAME_PHOTO } from './hamming.mjs';

export async function dhash(input) {
  const W = 17, H = 16;
  const px = await sharp(input, { failOn: 'none' }).rotate().grayscale().resize(W, H, { fit: 'fill' }).raw().toBuffer();
  let hex = '', nibble = 0, bits = 0;
  for (let y = 0; y < H; y++) for (let x = 0; x < W - 1; x++) {
    nibble = (nibble << 1) | (px[y * W + x] < px[y * W + x + 1] ? 1 : 0);
    if (++bits % 4 === 0) { hex += nibble.toString(16); nibble = 0; }
  }
  return hex; // 64 hex characters
}
