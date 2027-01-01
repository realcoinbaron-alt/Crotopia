/**
 * Pure landmark rules: plots, construction, upgrades, demolition, and effect lookups.
 * No DOM / Three.js dependencies.
 */
import { LANDMARK_DEFS, LANDMARK_ORDER, LANDMARK_RULES, getLandmarkCost } from "./data/landmarks.js";
function canAfford(resources, cost) {
  return resources.wood >= cost.wood && resources.stone >= cost.stone && resources.silver >= cost.silver;
}

export { LANDMARK_DEFS, LANDMARK_ORDER, LANDMARK_RULES, getLandmarkCost };

export function ensureLandmarks(city) {
  if (!Array.isArray(city.landmarks)) city.landmarks = [];
  for (let i = 0; i < LANDMARK_RULES.plots; i++) {
    const slot = city.landmarks[i];
    if (slot && (!LANDMARK_DEFS[slot.id] || typeof slot.level !== "number")) city.landmarks[i] = null;
    else if (slot === undefined) city.landmarks[i] = null;
  }
  city.landmarks.length = LANDMARK_RULES.plots;
  if (typeof city.landmarkCooldownUntil !== "number") city.landmarkCooldownUntil = 0;
  if (typeof city.festivalReadyAt !== "number") city.festivalReadyAt = 0;
  return city.landmarks;
}

/** Completed landmarks (level >= 1) in this city. */
export function cityLandmarks(city) {
  return (city?.landmarks || []).filter((l) => l && l.level >= 1);
}

export function landmarkLevel(city, id) {
  const l = cityLandmarks(city).find((x) => x.id === id);
  return l ? l.level : 0;
}

/** Highest level of a landmark across all of the player's cities (player-wide effects). */
export function bestLandmarkLevel(state, id) {
  let best = 0;
  for (const city of Object.values(state?.cities || {})) best = Math.max(best, landmarkLevel(city, id));
  return best;
}

export function landmarkEffect(state, id, key) {
  const lvl = bestLandmarkLevel(state, id);
  if (!lvl) return 0;
  return (LANDMARK_DEFS[id].effects[key] || 0) * lvl;
}

export function countCityLandmarks(city) {
  return (city?.landmarks || []).filter((l) => l).length;
}

export function validateLandmarkChoice(state, city, slot, landmarkId, now) {
  ensureLandmarks(city);
  if (!Number.isInteger(slot) || slot < 0 || slot >= LANDMARK_RULES.plots) return "Unknown landmark plot";
  const def = LANDMARK_DEFS[landmarkId];
  if (!def) return "Unknown landmark";
  const senate = city.buildings?.senate?.level ?? 0;
  if (senate < LANDMARK_RULES.unlockSenateLevel) return `Landmarks unlock at Senate Lv.${LANDMARK_RULES.unlockSenateLevel} (now ${senate})`;
  if (city.landmarks[slot]) return "This plot already holds a landmark";
  if (city.landmarkCooldownUntil > now) return "The builders are still clearing the demolished plot";
  if ((city.landmarks || []).some((l) => l && l.id === landmarkId)) return `${def.name} already stands in this city`;
  if (countCityLandmarks(city) >= LANDMARK_RULES.maxPerCity) return `A city can have at most ${LANDMARK_RULES.maxPerCity} landmarks`;
  return null;
}

export function startLandmark(state, city, slot, landmarkId, now) {
  const err = validateLandmarkChoice(state, city, slot, landmarkId, now);
  if (err) return { ok: false, error: err };
  const cost = getLandmarkCost(landmarkId, 1);
  if (!canAfford(city.resources, cost)) return { ok: false, error: "Not enough resources" };
  city.resources.wood -= cost.wood;
  city.resources.stone -= cost.stone;
  city.resources.silver -= cost.silver;
  city.landmarks[slot] = {
    id: landmarkId,
    level: 0,
    build: { targetLevel: 1, startedAt: now, finishesAt: now + cost.durationSec * 1000, cost },
  };
  return { ok: true, slot, landmarkId, cost };
}

export function upgradeLandmark(city, slot, now) {
  ensureLandmarks(city);
  const l = city.landmarks[slot];
  if (!l) return { ok: false, error: "No landmark on this plot" };
  if (l.build) return { ok: false, error: "Construction already in progress" };
  if (l.level >= LANDMARK_RULES.maxLevel) return { ok: false, error: "Already at maximum level" };
  const cost = getLandmarkCost(l.id, l.level + 1);
  if (!canAfford(city.resources, cost)) return { ok: false, error: "Not enough resources" };
  city.resources.wood -= cost.wood;
  city.resources.stone -= cost.stone;
  city.resources.silver -= cost.silver;
  l.build = { targetLevel: l.level + 1, startedAt: now, finishesAt: now + cost.durationSec * 1000, cost };
  return { ok: true, slot, landmarkId: l.id, cost };
}

export function demolishLandmark(city, slot, now) {
  ensureLandmarks(city);
  const l = city.landmarks[slot];
  if (!l) return { ok: false, error: "No landmark on this plot" };
  // Refund 50% of everything invested (the other half is lost), then a cooldown.
  const refund = { wood: 0, stone: 0, silver: 0 };
  const upTo = l.level;
  for (let lv = 1; lv <= upTo; lv++) {
    const c = getLandmarkCost(l.id, lv);
    refund.wood += c.wood;
    refund.stone += c.stone;
    refund.silver += c.silver;
  }
  if (l.build && l.level === 0) {
    const c = l.build.cost || getLandmarkCost(l.id, 1);
    refund.wood += c.wood;
    refund.stone += c.stone;
    refund.silver += c.silver;
  }
  for (const k of ["wood", "stone", "silver"]) refund[k] = Math.floor(refund[k] * LANDMARK_RULES.demolishRefund);
  city.resources.wood += refund.wood;
  city.resources.stone += refund.stone;
  city.resources.silver += refund.silver;
  city.landmarks[slot] = null;
  city.landmarkCooldownUntil = now + LANDMARK_RULES.demolishCooldownSec * 1000;
  return { ok: true, refund, landmarkId: l.id };
}

/** Finish timestamped landmark construction. Returns completed entries. */
export function tickLandmarks(city, now) {
  ensureLandmarks(city);
  const done = [];
  city.landmarks.forEach((l, slot) => {
    if (l?.build && l.build.finishesAt <= now) {
      l.level = l.build.targetLevel;
      done.push({ slot, landmarkId: l.id, level: l.level });
      l.build = null;
    }
  });
  return done;
}

/** Theater festival: raises mood of every farming village the player controls. */
export function holdFestival(state, city, now, controlsVillage) {
  ensureLandmarks(city);
  const lvl = landmarkLevel(city, "theater");
  if (!lvl) return { ok: false, error: "Build a Theater first" };
  if (city.festivalReadyAt > now) return { ok: false, error: "The city is still preparing the next festival" };
  const fx = LANDMARK_DEFS.theater.effects;
  if (city.resources.silver < fx.festivalSilver) return { ok: false, error: `Need ${fx.festivalSilver} silver` };
  city.resources.silver -= fx.festivalSilver;
  let touched = 0;
  for (const v of state.world?.villages || []) {
    if (controlsVillage(state, v)) {
      const moodBoost = fx.festivalMood + lvl * (fx.festivalMoodPerLevel || 0);
      v.mood = Math.min(100, v.mood + moodBoost);
      touched++;
    }
  }
  city.festivalReadyAt = now + fx.festivalCooldownSec * 1000;
  return { ok: true, villages: touched, mood: fx.festivalMood + lvl * (fx.festivalMoodPerLevel || 0) };
}

/** Combat modifiers granted by a defending city's landmarks. */
export function landmarkDefenseMods(city) {
  return {
    defenseMult: 1 + landmarkLevel(city, "bronze_guardian") * LANDMARK_DEFS.bronze_guardian.effects.defensePerLevel,
    moraleLossReduction: Math.min(0.6, landmarkLevel(city, "bronze_guardian") * LANDMARK_DEFS.bronze_guardian.effects.moraleLossReductionPerLevel),
    shipDefenseMult: 1 + landmarkLevel(city, "harbor_beacon") * LANDMARK_DEFS.harbor_beacon.effects.shipDefensePerLevel,
    lootProtection: Math.min(0.8, landmarkLevel(city, "treasury") * LANDMARK_DEFS.treasury.effects.lootProtectionPerLevel),
  };
}

function hasNaval(units) {
  return Object.entries(units || {}).some(([id, c]) => c > 0 && ["transport", "bireme", "trireme", "fire_ship", "colony_ship", "fast_transport"].includes(id));
}

/** Harbor Beacon speeds up sea movements leaving this city. */
export function landmarkTravelSec(city, units, travelSec, isSea) {
  const lvl = landmarkLevel(city, "harbor_beacon");
  if (!lvl || !(isSea || hasNaval(units))) return travelSec;
  return Math.max(4, Math.round(travelSec / (1 + lvl * LANDMARK_DEFS.harbor_beacon.effects.navalSpeedPerLevel)));
}

/** Oracle: incoming attacks are revealed this many minutes earlier (base window 10 min). */
export function oracleWarningMinutes(city) {
  return 15 + landmarkLevel(city, "oracle") * LANDMARK_DEFS.oracle.effects.warningMinutesPerLevel;
}

export function incomingVisible(mv, city, now) {
  if (!mv || (mv.kind !== "aiAttack" && mv.kind !== "pvpAttack")) return true;
  if (!city) return true;
  return (mv.arrivesAt || 0) - now <= oracleWarningMinutes(city) * 60000;
}
