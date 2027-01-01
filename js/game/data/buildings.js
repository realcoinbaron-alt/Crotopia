/**
 * Pure building data table (13 Greek Polis buildings, 40 levels each, 5 visual eras).
 */

export const BUILDING_MAX_LEVEL = 40;

export const BUILDING_ERAS = [
  { era: 0, name: "Unbuilt", minLevel: 0, maxLevel: 0 },
  { era: 1, name: "Primitive Era", minLevel: 1, maxLevel: 9 },
  { era: 2, name: "Village Era", minLevel: 10, maxLevel: 19 },
  { era: 3, name: "Classical Era", minLevel: 20, maxLevel: 29 },
  { era: 4, name: "Golden Age", minLevel: 30, maxLevel: 39 },
  { era: 5, name: "Monumental Age", minLevel: 40, maxLevel: 40 },
];

export function getBuildingEra(level) {
  const l = Math.max(0, Math.min(BUILDING_MAX_LEVEL, Math.floor(Number(level) || 0)));
  if (l <= 0) return BUILDING_ERAS[0];
  if (l <= 9) return BUILDING_ERAS[1];
  if (l <= 19) return BUILDING_ERAS[2];
  if (l <= 29) return BUILDING_ERAS[3];
  if (l <= 39) return BUILDING_ERAS[4];
  return BUILDING_ERAS[5];
}

export const BUILDING_ORDER = [
  "senate",
  "timber",
  "quarry",
  "harbor",
  "farm",
  "warehouse",
  "barracks",
  "temple",
  "academy",
  "marketplace",
  "wall",
  "cave",
  "tower",
];

export const BUILDING_DEFS = {
  senate: {
    id: "senate",
    name: "Senate",
    icon: "🏛️",
    maxLevel: 40,
    startLevel: 1,
    requires: {},
    description:
      "The political heart of Crotopia. Expanding the Senate speeds up construction and unlocks advanced buildings.",
    baseCost: { wood: 90, stone: 90, silver: 70 },
    costGrowth: 1.15,
    timeGrowth: 1.11,
    basePop: 3,
    baseTimeSec: 12,
    effectSummary: (lvl) =>
      `-${Math.min(60, Math.round(Math.max(0, lvl - 1) * 1.5))}% build time · +${lvl * 450} base storage`,
  },
  timber: {
    id: "timber",
    name: "Timber Camp",
    icon: "🪵",
    maxLevel: 40,
    startLevel: 1,
    requires: {},
    description:
      "Woodcutters fell Mediterranean pines and cypresses to supply timber for buildings, troops, and ships.",
    baseCost: { wood: 55, stone: 45, silver: 30 },
    costGrowth: 1.075,
    timeGrowth: 1.1,
    basePop: 2,
    baseTimeSec: 8,
    effectSummary: (lvl) => `+${Math.round(18 * Math.pow(lvl, 1.65))} wood/min`,
  },
  quarry: {
    id: "quarry",
    name: "Quarry",
    icon: "🪨",
    maxLevel: 40,
    startLevel: 1,
    requires: {},
    description:
      "Stonecutters carve limestone and marble from the mountainside, unearthing silver veins.",
    baseCost: { wood: 65, stone: 40, silver: 35 },
    costGrowth: 1.075,
    timeGrowth: 1.1,
    basePop: 2,
    baseTimeSec: 9,
    effectSummary: (lvl) =>
      `+${Math.round(16 * Math.pow(lvl, 1.65))} stone/min · +${Math.round(3 * Math.pow(lvl, 1.35))} silver/min`,
  },
  harbor: {
    id: "harbor",
    name: "Harbor",
    icon: "⚓",
    maxLevel: 40,
    startLevel: 1,
    requires: {},
    description:
      "Merchant vessels dock in your cove, generating silver through Aegean maritime trade and building your fleet.",
    baseCost: { wood: 85, stone: 70, silver: 55 },
    costGrowth: 1.07,
    timeGrowth: 1.11,
    basePop: 3,
    baseTimeSec: 11,
    effectSummary: (lvl) =>
      `+${Math.round(15 * Math.pow(lvl, 1.55))} silver/min · -${Math.min(60, Math.round(Math.max(0, lvl - 1) * 1.5))}% ship time`,
  },
  farm: {
    id: "farm",
    name: "Farm",
    icon: "🌾",
    maxLevel: 40,
    startLevel: 1,
    requires: {},
    description:
      "Golden wheat fields and olive groves sustain your growing citizenry, army, and fleet.",
    baseCost: { wood: 50, stone: 55, silver: 30 },
    costGrowth: 1.14,
    timeGrowth: 1.1,
    basePop: 0,
    baseTimeSec: 8,
    effectSummary: (lvl) => `${60 + lvl * 55} max population`,
  },
  warehouse: {
    id: "warehouse",
    name: "Warehouse",
    icon: "🏺",
    maxLevel: 40,
    startLevel: 0,
    requires: { senate: 1 },
    description:
      "Amphora vaults expand your city storage capacity and shield a portion of goods from raiders.",
    baseCost: { wood: 60, stone: 70, silver: 35 },
    costGrowth: 1.14,
    timeGrowth: 1.1,
    basePop: 0,
    baseTimeSec: 9,
    effectSummary: (lvl) =>
      lvl === 0 ? "Unbuilt — +1,200 storage/lvl" : `+${(lvl * 1200).toLocaleString()} storage · ${lvl * 150} raid-safe`,
  },
  barracks: {
    id: "barracks",
    name: "Barracks",
    icon: "🛡️",
    maxLevel: 40,
    startLevel: 1,
    requires: {},
    description:
      "Recruits and trains land forces — from Swordsmen and Hoplites to Horsemen, Chariots, and Catapults.",
    baseCost: { wood: 75, stone: 85, silver: 65 },
    costGrowth: 1.15,
    timeGrowth: 1.11,
    basePop: 3,
    baseTimeSec: 10,
    effectSummary: (lvl) =>
      lvl === 0
        ? "Unbuilt — construct to train land troops"
        : `-${Math.min(60, Math.round((lvl - 1) * 1.5))}% troop train time`,
  },
  temple: {
    id: "temple",
    name: "Temple",
    icon: "⚡",
    maxLevel: 40,
    startLevel: 1,
    requires: {},
    description:
      "Dedicated to the Olympian gods. Divine favor blesses resource production and grants mighty spells.",
    baseCost: { wood: 80, stone: 100, silver: 90 },
    costGrowth: 1.15,
    timeGrowth: 1.11,
    basePop: 3,
    baseTimeSec: 13,
    effectSummary: (lvl) => `+${lvl * 4}% resource output`,
  },
  academy: {
    id: "academy",
    name: "Academy",
    icon: "📜",
    maxLevel: 40,
    startLevel: 0,
    requires: { senate: 2, farm: 2 },
    description:
      "Greek scholars study military tactics, shipbuilding, and civic sciences, unlocking technologies.",
    baseCost: { wood: 130, stone: 120, silver: 110 },
    costGrowth: 1.15,
    timeGrowth: 1.11,
    basePop: 3,
    baseTimeSec: 14,
    effectSummary: (lvl) =>
      lvl === 0 ? "Unbuilt — unlocks Research Tree" : `${lvl * 4} research points`,
  },
  marketplace: {
    id: "marketplace",
    name: "Marketplace",
    icon: "⚖️",
    maxLevel: 40,
    startLevel: 0,
    requires: { senate: 2, warehouse: 1 },
    description:
      "Bustling agora where merchants exchange wood, stone, and silver with neighboring cities.",
    baseCost: { wood: 110, stone: 95, silver: 100 },
    costGrowth: 1.14,
    timeGrowth: 1.1,
    basePop: 2,
    baseTimeSec: 12,
    effectSummary: (lvl) =>
      lvl === 0 ? "Unbuilt — enables inter-city trade" : `${(lvl * 500).toLocaleString()} trade capacity`,
  },
  wall: {
    id: "wall",
    name: "City Wall",
    icon: "🧱",
    maxLevel: 40,
    startLevel: 0,
    requires: { senate: 2, quarry: 2 },
    description:
      "Fortified limestone ramparts that dramatically boost your defending garrison against enemy attacks.",
    baseCost: { wood: 70, stone: 140, silver: 55 },
    costGrowth: 1.15,
    timeGrowth: 1.11,
    basePop: 2,
    baseTimeSec: 13,
    effectSummary: (lvl) =>
      lvl === 0 ? "Unbuilt — +3% city defense/lvl" : `+${lvl * 3}% defense · +${lvl * 10} base def`,
  },
  cave: {
    id: "cave",
    name: "Cave",
    icon: "🕳️",
    maxLevel: 40,
    startLevel: 0,
    requires: { senate: 2, quarry: 1 },
    description:
      "Hidden mountainside vault to conceal silver coins from plunderers and fund espionage.",
    baseCost: { wood: 90, stone: 110, silver: 80 },
    costGrowth: 1.14,
    timeGrowth: 1.1,
    basePop: 1,
    baseTimeSec: 11,
    effectSummary: (lvl) =>
      lvl === 0
        ? "Unbuilt — hides silver from raids"
        : lvl >= 10
        ? `Unlimited hidden silver · +${(lvl - 10) * 5}% spy defense`
        : `Hides up to ${(lvl * 1000).toLocaleString()} silver`,
  },
  tower: {
    id: "tower",
    name: "Tower",
    icon: "🗼",
    maxLevel: 40,
    startLevel: 0,
    requires: { senate: 4, wall: 2 },
    description:
      "Commanding coastal watchtower that fortifies your entire garrison against sea and land assaults.",
    baseCost: { wood: 180, stone: 220, silver: 150 },
    costGrowth: 1.15,
    timeGrowth: 1.11,
    basePop: 4,
    baseTimeSec: 18,
    effectSummary: (lvl) =>
      lvl === 0 ? "Unbuilt — +4% garrison defense/lvl" : `+${lvl * 4}% defensive strength`,
  },
};
