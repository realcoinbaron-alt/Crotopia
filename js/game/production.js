/**
 * Pure resource production, storage, population, upgrade, and recruitment math.
 * Zero browser/DOM/Three.js dependencies — runs identically in Node & browser.
 */

import { BUILDING_DEFS, BUILDING_ORDER } from "./data/buildings.js";
import { LAND_UNIT_ORDER, NAVAL_UNIT_ORDER, UNIT_DEFS } from "./data/units.js";

export { BUILDING_DEFS, BUILDING_ORDER, LAND_UNIT_ORDER, NAVAL_UNIT_ORDER, UNIT_DEFS };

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

export function getStorageCap(stateOrCity) {
  const city = resolveCity(stateOrCity);
  const senateLvl = city.buildings.senate?.level ?? 1;
  const farmLvl = city.buildings.farm?.level ?? 1;
  const warehouseLvl = city.buildings.warehouse?.level ?? 0;
  return 1000 + senateLvl * 400 + farmLvl * 150 + warehouseLvl * 900;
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

export function getPopulationStats(stateOrCity) {
  const city = resolveCity(stateOrCity);
  const farmLvl = city.buildings.farm?.level ?? 1;
  const max = 60 + farmLvl * 45;
  let used = 8; // Base townsfolk

  for (const id of BUILDING_ORDER) {
    const def = BUILDING_DEFS[id];
    if (!def) continue;
    const lvl = getEffectiveLevel(city, id);
    if (lvl > 0 && def.basePop > 0) {
      used += Math.round(def.basePop * lvl * 1.15);
    }
  }

  for (const [unitId, count] of Object.entries(city.units || {})) {
    const def = UNIT_DEFS[unitId];
    if (def && count > 0) used += def.pop * count;
  }

  for (const q of [...(city.recruitQueue || []), ...(city.navalQueue || [])]) {
    const def = UNIT_DEFS[q.unitId];
    if (def && q.remaining > 0) used += def.pop * q.remaining;
  }

  return { used, max, free: Math.max(0, max - used) };
}

export function getProductionRates(stateOrCity) {
  const city = resolveCity(stateOrCity);
  const timberLvl = city.buildings.timber?.level ?? 0;
  const quarryLvl = city.buildings.quarry?.level ?? 0;
  const harborLvl = city.buildings.harbor?.level ?? 0;
  const templeLvl = city.buildings.temple?.level ?? 0;
  const senateLvl = city.buildings.senate?.level ?? 1;

  const templeMult = 1 + templeLvl * 0.06;

  const baseWood = 6 + senateLvl * 2;
  const baseStone = 5 + senateLvl * 2;
  const baseSilver = 4 + senateLvl * 2;

  const woodPerMin =
    (baseWood + (timberLvl > 0 ? 18 * Math.pow(timberLvl, 1.32) : 0)) * templeMult;
  const stonePerMin =
    (baseStone + (quarryLvl > 0 ? 16 * Math.pow(quarryLvl, 1.32) : 0)) * templeMult;
  const silverPerMin =
    (baseSilver +
      (harborLvl > 0 ? 15 * Math.pow(harborLvl, 1.3) : 0) +
      quarryLvl * 3) *
    templeMult;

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
    templeBonusPct: templeLvl * 6,
  };
}

export function getUpgradeCost(stateOrCity, buildingId, targetLevel) {
  const city = resolveCity(stateOrCity);
  const def = BUILDING_DEFS[buildingId];
  if (!def) return null;
  const exp = Math.max(0, targetLevel - 1);
  const mult = Math.pow(def.costGrowth, exp);
  const senateLvl = city.buildings.senate?.level ?? 1;
  const speedMult = Math.max(0.52, 1 - (senateLvl - 1) * 0.03);

  return {
    wood: Math.round(def.baseCost.wood * mult),
    stone: Math.round(def.baseCost.stone * mult),
    silver: Math.round(def.baseCost.silver * mult),
    pop: def.basePop > 0 ? Math.round(def.basePop * 1.15) : 0,
    durationSec: Math.max(5, Math.round(def.baseTimeSec * Math.pow(1.38, exp) * speedMult)),
  };
}

export function getShipTimeSec(stateOrCity, unitId) {
  const city = resolveCity(stateOrCity);
  const def = UNIT_DEFS[unitId];
  if (!def) return 15;
  const harborLvl = city.buildings.harbor?.level ?? 1;
  const speedMult = Math.max(0.5, 1 - Math.max(0, harborLvl - 1) * 0.03);
  return Math.max(4, Math.round(def.trainTimeSec * speedMult));
}

export function getRecruitTimeSec(stateOrCity, unitId) {
  const city = resolveCity(stateOrCity);
  const def = UNIT_DEFS[unitId];
  if (!def) return 10;
  const barracksLvl = city.buildings.barracks?.level ?? 1;
  const speedMult = Math.max(0.5, 1 - Math.max(0, barracksLvl - 1) * 0.03);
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

export function applyProduction(city, dtSec) {
  if (dtSec <= 0) return;
  const { perSec } = getProductionRates(city);
  const cap = getStorageCap(city);

  city.resources.wood = Math.min(cap, city.resources.wood + perSec.wood * dtSec);
  city.resources.stone = Math.min(cap, city.resources.stone + perSec.stone * dtSec);
  city.resources.silver = Math.min(cap, city.resources.silver + perSec.silver * dtSec);
}
