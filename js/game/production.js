/**
 * Pure resource production, storage, population, upgrade, and recruitment math.
 * Zero browser/DOM/Three.js dependencies — runs identically in Node & browser.
 */

import { BUILDING_DEFS, BUILDING_ORDER } from "./data/buildings.js";
import { getCityIslandTrait, islandMultiplier } from "./data/islands.js";
import { landmarkLevel } from "./landmarks.js";
import { isBoosterActive } from "./boosters.js";
import { LANDMARK_DEFS } from "./data/landmarks.js";
import { LAND_UNIT_ORDER, NAVAL_UNIT_ORDER, UNIT_DEFS } from "./data/units.js";
import { RESEARCH_DEFS, RESEARCH_ORDER, RESEARCH_BRANCHES } from "./data/research.js";
import { GOD_DEFS, GOD_ORDER, MYTH_UNIT_DEFS, MYTH_UNIT_ORDER } from "./data/gods.js";

export { BUILDING_DEFS, BUILDING_ORDER, LAND_UNIT_ORDER, NAVAL_UNIT_ORDER, MYTH_UNIT_ORDER, MYTH_UNIT_DEFS, UNIT_DEFS, RESEARCH_DEFS, RESEARCH_ORDER, RESEARCH_BRANCHES, GOD_DEFS, GOD_ORDER };

/**
 * Helper to resolve a city from either a full state or a city object.
 */
export function resolveCity(stateOrCity, cityId) {
  if (!stateOrCity) return null;
  if (stateOrCity.cities) {
    const id = cityId || stateOrCity.activeCityId;
    return stateOrCity.cities[id] || Object.values(stateOrCity.cities)[0];
  }
  return stateOrCity;
}

export function getEffectiveLevel(stateOrCity, buildingId) {
  const city = resolveCity(stateOrCity);
  let lvl = city.buildings[buildingId]?.level ?? 0;
  for (const item of city.buildQueue || []) {
    if (item.buildingId === buildingId) {
      lvl = Math.max(lvl, item.targetLevel);
    }
  }
  return lvl;
}

/** Temple production bonus per Temple level (Option A balance). */
export const TEMPLE_BONUS_PER_LEVEL = 0.04;

export function getStorageCap(stateOrCity) {
  const city = resolveCity(stateOrCity);
  const senateLvl = city.buildings.senate?.level ?? 1;
  const farmLvl = city.buildings.farm?.level ?? 1;
  const warehouseLvl = city.buildings.warehouse?.level ?? 0;
  const ceramicsBonus = city.researched?.ceramics ? 1500 : 0;
  const treasuryMult = 1 + landmarkLevel(city, "treasury") * LANDMARK_DEFS.treasury.effects.storagePctPerLevel;
  const warehouseCap = warehouseLvl > 0 ? Math.round(1200 * Math.pow(warehouseLvl, 1.52)) : 0;
  return Math.round((1000 + senateLvl * 450 + farmLvl * 180 + warehouseCap + ceramicsBonus) * treasuryMult);
}

export function getTotalArmyCount(stateOrCity, category = "land") {
  const city = resolveCity(stateOrCity);
  let total = 0;
  for (const [id, count] of Object.entries(city.units || {})) {
    const def = UNIT_DEFS[id];
    if (def && (!category || def.category === category)) {
      total += count || 0;
    }
  }
  return total;
}

export function getPopulationStats(stateOrCity, gameState = null) {
  const city = resolveCity(stateOrCity);
  const farmLvl = city.buildings.farm?.level ?? 1;
  const plowBonus = city.researched?.plow ? 80 : 0;
  const islandStateTrait = gameState?.world?.islands?.find((i) => i.id === city.islandId)?.trait;
  const popMult = islandStateTrait ? 1 + (Number(islandStateTrait.modifiers?.population) || 0) / 100 : islandMultiplier(stateOrCity, "population");
  const max = Math.round((60 + farmLvl * 55 + plowBonus) * popMult);
  let used = 8; // Base townsfolk
  const breakdown = { townsfolk: 8, buildings: 0, units: 0, queued: 0, landmarks: 0, away: 0 };

  for (const id of BUILDING_ORDER) {
    const def = BUILDING_DEFS[id];
    if (!def) continue;
    const lvl = getEffectiveLevel(city, id);
    if (lvl > 0 && def.basePop > 0) {
      const add = Math.round(def.basePop * lvl * 1.15);
      used += add;
      breakdown.buildings += add;
    }
  }

  for (const [unitId, count] of Object.entries(city.units || {})) {
    const def = UNIT_DEFS[unitId];
    if (def && count > 0) { used += def.pop * count; breakdown.units += def.pop * count; }
  }

  for (const q of [...(city.recruitQueue || []), ...(city.navalQueue || [])]) {
    const def = UNIT_DEFS[q.unitId];
    if (def && q.remaining > 0) { used += def.pop * q.remaining; breakdown.queued += def.pop * q.remaining; }
  }

  for (const l of city.landmarks || []) {
    if (l && l.level >= 1) { const add = 4 + l.level; used += add; breakdown.landmarks += add; }
  }
  // Troops marching or stationed away still belong to this city's population.
  for (const mv of gameState?.movements || []) {
    if (mv.fromCityId !== city.id || mv.kind === "aiAttack") continue;
    for (const [unitId, count] of Object.entries(mv.units || {})) {
      const def = UNIT_DEFS[unitId];
      if (def && count > 0) { used += def.pop * count; breakdown.away += def.pop * count; }
    }
  }
  return { used, max, free: Math.max(0, max - used), breakdown };
}

export function getProductionRates(stateOrCity, now = Date.now()) {
  const city = resolveCity(stateOrCity);
  const timberLvl = city.buildings.timber?.level ?? 0;
  const quarryLvl = city.buildings.quarry?.level ?? 0;
  const harborLvl = city.buildings.harbor?.level ?? 0;
  const templeLvl = city.buildings.temple?.level ?? 0;
  const senateLvl = city.buildings.senate?.level ?? 1;

  const happyMult = city.activeBuffs?.happiness > now ? 1.5 : 1;
  const monumentMult = 1 + (city.monumentBonus || 0);
  const prodBoostMult = isBoosterActive(city, "production_boost", now) ? 1.3 : 1;
  const templeMult = (1 + templeLvl * TEMPLE_BONUS_PER_LEVEL) * happyMult * monumentMult * prodBoostMult;

  const baseWood = 6 + senateLvl * 2;
  const baseStone = 5 + senateLvl * 2;
  const baseSilver = 4 + senateLvl * 2;

  const island = getCityIslandTrait(stateOrCity);
  const islandPct = (key) => Number(island?.modifiers?.[key]) || 0;
  const woodBeforeIsland =
    (baseWood + (timberLvl > 0 ? 18 * Math.pow(timberLvl, 1.65) : 0)) * templeMult * (city.researched?.irrigation ? 1.08 : 1);
  const stoneBeforeIsland =
    (baseStone + (quarryLvl > 0 ? 16 * Math.pow(quarryLvl, 1.65) : 0)) * templeMult * (city.researched?.irrigation ? 1.08 : 1);
  const woodPerMin = woodBeforeIsland * (1 + islandPct("wood") / 100);
  const stonePerMin = stoneBeforeIsland * (1 + islandPct("stone") / 100);
  const treasuryMult = 1 + landmarkLevel(city, "treasury") * LANDMARK_DEFS.treasury.effects.silverPerLevel;
  const silverBeforeIsland =
    (baseSilver +
      (harborLvl > 0 ? 15 * Math.pow(harborLvl, 1.55) : 0) +
      3 * Math.pow(quarryLvl, 1.35)) *
    templeMult *
    treasuryMult *
    (city.researched?.coinage ? 1.1 : 1);
  const silverPerMin = silverBeforeIsland * (1 + islandPct("silver") / 100);
  const breakdown = {};
  for (const [key, before] of Object.entries({ wood: woodBeforeIsland, stone: stoneBeforeIsland, silver: silverBeforeIsland })) {
    breakdown[key] = {
      beforeIsland: before,
      islandPct: islandPct(key),
      islandDelta: before * islandPct(key) / 100,
      total: before * (1 + islandPct(key) / 100),
    };
  }

  return {
    perMin: {
      wood: Math.round(woodPerMin),
      stone: Math.round(stonePerMin),
      silver: Math.round(silverPerMin),
    },
    perSec: {
      wood: woodPerMin / 60,
      stone: stonePerMin / 60,
      silver: silverPerMin / 60,
    },
    templeBonusPct: templeLvl * TEMPLE_BONUS_PER_LEVEL * 100,
    island,
    breakdown,
  };
}

export function getUpgradeCost(stateOrCity, buildingId, targetLevel, now = Date.now()) {
  const city = resolveCity(stateOrCity);
  const def = BUILDING_DEFS[buildingId];
  if (!def) return null;
  const lvl = Math.max(1, targetLevel);
  const mult = def.costExp ? Math.pow(lvl, def.costExp) : Math.pow(def.costGrowth || 1.15, lvl - 1);
  const timeMult = def.timeExp ? Math.pow(lvl, def.timeExp) : Math.pow(def.timeGrowth || 1.11, lvl - 1);
  const senateLvl = city.buildings.senate?.level ?? 1;
  const craneMult = city.researched?.crane ? 0.85 : 1;
  const archMult = city.researched?.architecture ? 0.9 : 1;
  const buildBoostMult = isBoosterActive(city, "build_boost", now) ? 0.7 : 1;
  const speedMult = Math.max(0.25, (1 - (senateLvl - 1) * 0.015) * craneMult * buildBoostMult);

  return {
    wood: Math.round(def.baseCost.wood * mult * archMult),
    stone: Math.round(def.baseCost.stone * mult * archMult * (city.researched?.masonry ? 0.92 : 1)),
    silver: Math.round(def.baseCost.silver * mult * archMult),
    pop: def.basePop > 0 ? Math.round(def.basePop * 1.15) : 0,
    durationSec: Math.max(5, Math.round(def.baseTimeSec * timeMult * speedMult)),
  };
}

export function getShipTimeSec(stateOrCity, unitId, now = Date.now()) {
  const city = resolveCity(stateOrCity);
  const def = UNIT_DEFS[unitId];
  if (!def) return 15;
  const harborLvl = city.buildings.harbor?.level ?? 1;
  const swMult = city.researched?.shipwright ? 0.85 : 1;
  const oceanMult = city.activeBuffs?.call_ocean > now ? 0.6 : 1;
  const recBoostMult = isBoosterActive(city, "recruit_boost", now) ? 0.75 : 1;
  const speedMult = Math.max(0.24, (1 - Math.max(0, harborLvl - 1) * 0.015) * swMult * oceanMult * recBoostMult);
  return Math.max(4, Math.round(def.trainTimeSec * speedMult));
}

export function getRecruitTimeSec(stateOrCity, unitId, now = Date.now()) {
  const city = resolveCity(stateOrCity);
  const def = UNIT_DEFS[unitId];
  if (!def) return 10;
  const barracksLvl = city.buildings.barracks?.level ?? 1;
  const growthMult = city.activeBuffs?.pop_growth > now ? 0.6 : 1;
  const recBoostMult = isBoosterActive(city, "recruit_boost", now) ? 0.75 : 1;
  const speedMult = Math.max(0.24, (1 - Math.max(0, barracksLvl - 1) * 0.015) * growthMult * recBoostMult);
  return Math.max(2, Math.round(def.trainTimeSec * speedMult));
}

export function getRecruitCost(unitId, count = 1) {
  const def = UNIT_DEFS[unitId];
  if (!def) return null;
  const n = Math.max(1, Math.floor(count));
  return {
    wood: def.cost.wood * n,
    stone: def.cost.stone * n,
    silver: def.cost.silver * n,
    pop: def.pop * n,
  };
}

export function checkBuildingRequirements(stateOrCity, buildingId) {
  const city = resolveCity(stateOrCity);
  const def = BUILDING_DEFS[buildingId];
  if (!def || !def.requires) return { met: true, missing: [] };
  const missing = [];
  for (const [reqId, reqLvl] of Object.entries(def.requires)) {
    const have = city.buildings[reqId]?.level ?? 0;
    if (have < reqLvl) {
      missing.push({ id: reqId, name: BUILDING_DEFS[reqId]?.name || reqId, need: reqLvl, have });
    }
  }
  return { met: missing.length === 0, missing };
}

export function getResearchPoints(stateOrCity) {
  const city = resolveCity(stateOrCity);
  const acadLvl = city.buildings.academy?.level ?? 0;
  const total = acadLvl * 4 + landmarkLevel(city, "library") * LANDMARK_DEFS.library.effects.researchPointsPerLevel;
  let spent = 0;
  for (const [techId, done] of Object.entries(city.researched || {})) {
    if (done && RESEARCH_DEFS[techId]) spent += RESEARCH_DEFS[techId].rpCost;
  }
  for (const q of city.researchQueue || []) {
    if (RESEARCH_DEFS[q.techId]) spent += RESEARCH_DEFS[q.techId].rpCost;
  }
  return { total, spent, free: Math.max(0, total - spent) };
}

export function getCaveCap(stateOrCity) {
  const city = resolveCity(stateOrCity);
  const lvl = city.buildings.cave?.level ?? 0;
  if (lvl <= 0) return 0;
  if (lvl >= 10) return Infinity;
  return lvl * 1000;
}

export function canAfford(resources, cost) {
  return (
    resources.wood >= cost.wood &&
    resources.stone >= cost.stone &&
    resources.silver >= cost.silver
  );
}

export function getFavorRatePerMin(stateOrCity, now = Date.now()) {
  const city = resolveCity(stateOrCity);
  if (!city.god) return 0;
  const templeLvl = city.buildings.temple?.level ?? 0;
  if (templeLvl <= 0) return 0;
  const oracleMult = 1 + landmarkLevel(city, "oracle") * LANDMARK_DEFS.oracle.effects.favorPerLevel;
  const favorBoostMult = isBoosterActive(city, "favor_boost", now) ? 1.4 : 1;
  return Math.round(8 * Math.sqrt(templeLvl) * oracleMult * (city.researched?.mysteries ? 1.1 : 1) * favorBoostMult * islandMultiplier(stateOrCity, "favor") * 10) / 10;
}

export function applyProduction(city, dtSec, now = Date.now()) {
  if (dtSec <= 0) return;
  const { perSec } = getProductionRates(city, now);
  const cap = getStorageCap(city);

  city.resources.wood = Math.min(cap, city.resources.wood + perSec.wood * dtSec);
  city.resources.stone = Math.min(cap, city.resources.stone + perSec.stone * dtSec);
  city.resources.silver = Math.min(cap, city.resources.silver + perSec.silver * dtSec);
  const favorPerMin = getFavorRatePerMin(city, now);
  if (favorPerMin > 0) {
    city.favor = Math.min(500, (city.favor || 0) + (favorPerMin / 60) * dtSec);
  }
}
