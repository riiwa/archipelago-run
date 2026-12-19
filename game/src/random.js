// Seeded randomness. One clear job: every procedural choice in the world
// (field colours, river bends, cloud placement) comes from here, so the
// same seed always builds the same islands and the screenshots are stable.

// mulberry32: small, fast, deterministic.
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Deterministic 2D hash: the same (x, z) cell always answers the same
// value in [0, 1), with no stored table. Used for field colours so the
// terrain is stable across frames and runs.
export function hash2(x, z, seed) {
  let h = (x * 374761393 + z * 668265263 + seed * 974634211) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

// A smooth 1D value-noise wander for the river and the road: value at
// integer knots, cosine-interpolated between them.
export function wander(z, seed, scale, amp) {
  const k = Math.floor(z / scale);
  const f = z / scale - k;
  const a = hash2(k, 7, seed) * 2 - 1;
  const b = hash2(k + 1, 7, seed) * 2 - 1;
  const u = (1 - Math.cos(f * Math.PI)) / 2;
  return (a + (b - a) * u) * amp;
}
