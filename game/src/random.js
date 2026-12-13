// Ember Pact — seeded randomness (mulberry32) so runs and screenshots
// are reproducible from a seed.

export function makeRng(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function rngInt(rng, min, max) {
  return min + Math.floor(rng() * (max - min + 1));
}

export function rngPick(rng, arr) {
  return arr[Math.floor(rng() * arr.length)];
}

export function rngShuffle(rng, arr) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// Weighted pick: entries are { ..., w }.
export function rngWeighted(rng, entries) {
  let total = 0;
  for (const e of entries) total += e.w ?? 1;
  let roll = rng() * total;
  for (const e of entries) {
    roll -= e.w ?? 1;
    if (roll <= 0) return e;
  }
  return entries[entries.length - 1];
}
