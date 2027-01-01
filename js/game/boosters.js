/**
 * Pure booster inventory & active-buff helpers.
 * Zero DOM / Three.js dependencies.
 */
import { BOOSTER_DEFS, BOOSTER_ORDER } from "./data/boosters.js";

export { BOOSTER_DEFS, BOOSTER_ORDER };

export function createInitialBoostersState() {
  const inventory = {};
  for (const id of BOOSTER_ORDER) inventory[id] = 0;
  return { inventory, active: {} };
}

export function ensureBoostersState(state) {
  if (!state.boosters || typeof state.boosters !== "object") {
    state.boosters = createInitialBoostersState();
  }
  if (!state.boosters.inventory || typeof state.boosters.inventory !== "object") state.boosters.inventory = {};
  if (!state.boosters.active || typeof state.boosters.active !== "object") state.boosters.active = {};
  for (const id of BOOSTER_ORDER) {
    state.boosters.inventory[id] = Math.max(0, Math.floor(Number(state.boosters.inventory[id]) || 0));
  }
  return state.boosters;
}

export function grantBooster(state, boosterId, count = 1) {
  if (!BOOSTER_DEFS[boosterId]) return false;
  const b = ensureBoostersState(state);
  b.inventory[boosterId] = (b.inventory[boosterId] || 0) + Math.max(1, Math.floor(count));
  return true;
}

export function activateBooster(state, boosterId, now = Date.now()) {
  const def = BOOSTER_DEFS[boosterId];
  if (!def) return { ok: false, error: "Unknown booster" };
  const b = ensureBoostersState(state);
  if ((b.inventory[boosterId] || 0) < 1) return { ok: false, error: "You don't own any " + def.name };
  b.inventory[boosterId] -= 1;
  const base = Math.max(now, Number(b.active[boosterId]) || 0);
  b.active[boosterId] = base + def.durationSec * 1000;
  syncBoostersToCities(state);
  return { ok: true, boosterId, expiresAt: b.active[boosterId] };
}

export function isBoosterActive(stateOrCity, boosterId, now = Date.now()) {
  const active = stateOrCity?.boosters?.active || stateOrCity?._activeBoosters || {};
  return (Number(active[boosterId]) || 0) > now;
}

export function getActiveBoosters(state, now = Date.now()) {
  const b = ensureBoostersState(state);
  const out = [];
  for (const id of BOOSTER_ORDER) {
    const exp = Number(b.active[id]) || 0;
    if (exp > now) out.push({ ...BOOSTER_DEFS[id], expiresAt: exp, remainingMs: exp - now });
  }
  return out;
}

export function getTotalBoosterCount(state) {
  const b = ensureBoostersState(state);
  return BOOSTER_ORDER.reduce((sum, id) => sum + (b.inventory[id] || 0), 0);
}

/** Copies active booster timestamps onto every city so pure city-level helpers read them seamlessly. */
export function syncBoostersToCities(state) {
  const b = ensureBoostersState(state);
  for (const city of Object.values(state.cities || {})) {
    city._activeBoosters = b.active;
  }
}

export function getBoosterInventory(state) {
  return ensureBoostersState(state).inventory;
}
