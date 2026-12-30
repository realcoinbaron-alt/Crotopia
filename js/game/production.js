/**
 * Pure resource production, storage, population, and upgrade cost calculations.
 * Zero rendering dependencies — safe to run on a multiplayer server.
 */

export const BUILDING_ORDER = [
  "senate",
  "timber",
  "quarry",
  "harbor",
  "farm",
  "temple",
  "barracks",
];

export const BUILDING_DEFS = {
  senate: {
    id: "senate",
    name: "Senate",
    icon: "🏛️",
    maxLevel: 20,
    startLevel: 1,
    description:
      "The political heart of your Polis. Expanding the Senate speeds up construction and increases resource storage.",
    baseCost: { wood: 90, stone: 90, silver: 70 },
    costGrowth: 1.55,
    basePop: 4,
    baseTimeSec: 12,
    effectSummary: (lvl) =>
      `-${Math.min(45, (lvl - 1) * 3)}% build time · +${lvl * 400} storage`,
  },
  timber: {
    id: "timber",
    name: "Timber Camp",
    icon: "🪵",
    maxLevel: 20,
    startLevel: 1,
    description:
      "Woodcutters fell Mediterranean pines and cypresses to supply timber for buildings and ships.",
    baseCost: { wood: 55, stone: 45, silver: 30 },
    costGrowth: 1.48,
    basePop: 3,
    baseTimeSec: 8,
    effectSummary: (lvl) => `+${Math.round(18 * Math.pow(lvl, 1.32))} wood/min`,
  },
  quarry: {
    id: "quarry",
    name: "Quarry",
    icon: "🪨",
    maxLevel: 20,
    startLevel: 1,
    description:
      "Stonecutters carve limestone and marble from the mountainside, unearthing occasional silver veins.",
    baseCost: { wood: 65, stone: 40, silver: 35 },
    costGrowth: 1.48,
    basePop: 3,
    baseTimeSec: 9,
    effectSummary: (lvl) =>
      `+${Math.round(16 * Math.pow(lvl, 1.32))} stone/min · +${Math.round(3 * lvl)} silver/min`,
  },
  harbor: {
    id: "harbor",
    name: "Harbor",
    icon: "⚓",
    maxLevel: 20,
    startLevel: 1,
    description:
      "Merchant vessels dock in your sheltered cove, bringing silver coins through Aegean maritime trade.",
    baseCost: { wood: 85, stone: 70, silver: 55 },
    costGrowth: 1.52,
    basePop: 4,
    baseTimeSec: 11,
    effectSummary: (lvl) => `+${Math.round(15 * Math.pow(lvl, 1.3))} silver/min`,
  },
  farm: {
    id: "farm",
    name: "Farm",
    icon: "🌾",
    maxLevel: 20,
    startLevel: 1,
    description:
      "Golden wheat fields and olive groves sustain your growing citizenry and army.",
    baseCost: { wood: 50, stone: 55, silver: 30 },
    costGrowth: 1.46,
    basePop: 0,
    baseTimeSec: 8,
    effectSummary: (lvl) => `${40 + lvl * 30} max population`,
  },
  temple: {
    id: "temple",
    name: "Temple",
    icon: "⚡",
    maxLevel: 20,
    startLevel: 1,
    description:
      "Dedicated to the Olympian gods. Divine favor blesses all island resource production.",
    baseCost: { wood: 80, stone: 100, silver: 90 },
    costGrowth: 1.56,
    basePop: 5,
    baseTimeSec: 13,
    effectSummary: (lvl) => `+${lvl * 6}% all resource output`,
  },
  barracks: {
    id: "barracks",
    name: "Barracks",
    icon: "🛡️",
    maxLevel: 20,
    startLevel: 0,
    description:
      "Trains and quarters Hoplite soldiers to patrol and defend your island Polis.",
    baseCost: { wood: 75, stone: 85, silver: 65 },
    costGrowth: 1.52,
    basePop: 6,
    baseTimeSec: 10,
    effectSummary: (lvl) =>
      lvl === 0
        ? "Unbuilt — construct to train Hoplites"
        : `${3 + lvl} Hoplite guards patrolling`,
  },
};

/**
 * Returns the level a building will reach after all currently queued upgrades for it finish.
 */
export function getEffectiveLevel(state, buildingId) {
  let lvl = state.buildings[buildingId]?.level ?? 0;
  for (const item of state.buildQueue) {
    if (item.buildingId === buildingId) {
      lvl = Math.max(lvl, item.targetLevel);
    }
  }
  return lvl;
}

/**
 * Compute storage cap from Senate & Farm levels.
 */
export function getStorageCap(state) {
  const senateLvl = state.buildings.senate?.level ?? 1;
  const farmLvl = state.buildings.farm?.level ?? 1;
  return 1000 + senateLvl * 400 + farmLvl * 150;
}

/**
 * Compute used and maximum population.
 */
export function getPopulationStats(state) {
  const farmLvl = state.buildings.farm?.level ?? 1;
  const max = 40 + farmLvl * 30;
  let used = 8; // Base townsfolk
  for (const id of BUILDING_ORDER) {
    const def = BUILDING_DEFS[id];
    const lvl = getEffectiveLevel(state, id);
    if (lvl > 0 && def.basePop > 0) {
      used += Math.round(def.basePop * lvl * 1.15);
    }
  }
  return { used, max, free: Math.max(0, max - used) };
}

/**
 * Compute current resource production rates (per minute and per second).
 */
export function getProductionRates(state) {
  const timberLvl = state.buildings.timber?.level ?? 0;
  const quarryLvl = state.buildings.quarry?.level ?? 0;
  const harborLvl = state.buildings.harbor?.level ?? 0;
  const templeLvl = state.buildings.temple?.level ?? 0;
  const senateLvl = state.buildings.senate?.level ?? 1;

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

/**
 * Compute the upgrade cost and duration for reaching targetLevel.
 */
export function getUpgradeCost(state, buildingId, targetLevel) {
  const def = BUILDING_DEFS[buildingId];
  if (!def) return null;
  const exp = Math.max(0, targetLevel - 1);
  const mult = Math.pow(def.costGrowth, exp);
  const senateLvl = state.buildings.senate?.level ?? 1;
  const speedMult = Math.max(0.55, 1 - (senateLvl - 1) * 0.03);

  return {
    wood: Math.round(def.baseCost.wood * mult),
    stone: Math.round(def.baseCost.stone * mult),
    silver: Math.round(def.baseCost.silver * mult),
    pop: def.basePop > 0 ? Math.round(def.basePop * 1.15) : 0,
    durationSec: Math.max(5, Math.round(def.baseTimeSec * Math.pow(1.38, exp) * speedMult)),
  };
}

export function canAfford(resources, cost) {
  return (
    resources.wood >= cost.wood &&
    resources.stone >= cost.stone &&
    resources.silver >= cost.silver
  );
}

/**
 * Advance resource stockpiles by dtSec seconds, clamped to storage cap.
 */
export function applyProduction(state, dtSec) {
  if (dtSec <= 0) return;
  const { perSec } = getProductionRates(state);
  const cap = getStorageCap(state);

  state.resources.wood = Math.min(cap, state.resources.wood + perSec.wood * dtSec);
  state.resources.stone = Math.min(cap, state.resources.stone + perSec.stone * dtSec);
  state.resources.silver = Math.min(cap, state.resources.silver + perSec.silver * dtSec);
}
