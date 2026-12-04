// FARLIGHT DRIFT — seeded randomness only. No Math.random anywhere in
// the graded path: the same seed builds the same sector, every run.

// mulberry32: small, fast, deterministic. Seed is the entry seed.
export function makeRng(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0;
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Uniform value in [min, max) from a seeded rng.
export function range(rng, min, max) {
  return min + rng() * (max - min);
}

// Integer in [min, max] inclusive, from a seeded rng.
// A reversed range is a caller bug: fail loudly instead of returning
// a silently wrong number.
export function intRange(rng, min, max) {
  if (max < min) throw new Error(`intRange: max ${max} < min ${min}`);
  return min + Math.floor(rng() * (max - min + 1));
}

// Pick one element of an array, from a seeded rng.
export function pick(rng, arr) {
  return arr[Math.floor(rng() * arr.length)];
}

// Deterministic shuffle (Fisher-Yates on a copy), from a seeded rng.
export function shuffle(rng, arr) {
  const out = arr.slice();
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = out[i];
    out[i] = out[j];
    out[j] = tmp;
  }
  return out;
}
