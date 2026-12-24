/**
 * Photo fingerprints (dHash): 256 bits as 64 hex characters. Two photos whose
 * fingerprints differ in only a few bits are the same picture, even after
 * resizing or re-compressing. Calibrated on the archive: the same photo
 * scores 0, or about 8 against a 120px, heavily compressed gallery
 * thumbnail; different looks shot from the same spot on a plain runway
 * score 59 or more. (A 64-bit fingerprint could not tell those apart.) This file has no dependencies, so the build
 * checks can compare fingerprints without loading sharp.
 */
const POP = Array.from({ length: 16 }, (_, n) => (n & 1) + ((n >> 1) & 1) + ((n >> 2) & 1) + ((n >> 3) & 1));

/** Number of differing bits between two 16-hex fingerprints (0 = identical). */
export function hamming(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) return 64;
  let n = 0;
  for (let i = 0; i < a.length; i++) n += POP[parseInt(a[i], 16) ^ parseInt(b[i], 16)];
  return n;
}

/** Same photo: at most this many bits apart. */
export const SAME_PHOTO = 24;
