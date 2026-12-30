/**
 * Seeded deterministic PRNG (Mulberry32) stored in game state.
 * Identical results across browser and Node authoritative server.
 */

export function nextRandom(state) {
  let t = (state.rngSeed = (state.rngSeed + 0x6d2b79f5) >>> 0);
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

export function randomInt(state, min, max) {
  return min + Math.floor(nextRandom(state) * (max - min + 1));
}
