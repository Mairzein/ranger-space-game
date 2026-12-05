// Seeded randomness only. No Math.random anywhere in the graded path —
// determinism is by seed only, so two runs of the same session are identical.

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

// Index in [0, n) picked by the seed alone — call order never matters.
export function randomIndex(seed, n) {
  return Math.floor(mulberry32(seed)() * n);
}

export function range(rng, min, max) {
  return min + rng() * (max - min);
}

// Integer in [min, max], one rng() draw — same stream position as range().
export function rangeInt(rng, min, max) {
  return min + Math.floor(rng() * (max - min + 1));
}
