/**
 * Pure building data table (13 Greek Polis buildings with prerequisites).
 */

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
    maxLevel: 25,
    startLevel: 1,
    requires: {},
    description:
      "The political heart of Crotopia. Expanding the Senate speeds up construction and unlocks advanced buildings.",
    baseCost: { wood: 90, stone: 90, silver: 70 },
    costGrowth: 1.55,
    basePop: 4,
    baseTimeSec: 12,
    effectSummary: (lvl) =>
      `-${Math.min(48, Math.max(0, lvl - 1) * 3)}% build time · +${lvl * 400} base storage`,
  },
  timber: {
    id: "timber",
    name: "Timber Camp",
    icon: "🪵",
    maxLevel: 30,
    startLevel: 1,
    requires: {},
    description:
      "Woodcutters fell Mediterranean pines and cypresses to supply timber for buildings, troops, and ships.",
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
    maxLevel: 30,
    startLevel: 1,
    requires: {},
    description:
      "Stonecutters carve limestone and marble from the mountainside, unearthing silver veins.",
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
    maxLevel: 25,
    startLevel: 1,
    requires: {},
    description:
      "Merchant vessels dock in your cove, generating silver through Aegean maritime trade and building your fleet.",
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
    maxLevel: 30,
    startLevel: 1,
    requires: {},
    description:
      "Golden wheat fields and olive groves sustain your growing citizenry, army, and fleet.",
    baseCost: { wood: 50, stone: 55, silver: 30 },
    costGrowth: 1.46,
    basePop: 0,
    baseTimeSec: 8,
    effectSummary: (lvl) => `${60 + lvl * 45} max population`,
  },
  warehouse: {
    id: "warehouse",
    name: "Warehouse",
    icon: "🏺",
    maxLevel: 30,
    startLevel: 0,
    requires: { senate: 1 },
    description:
      "Amphora vaults expand your city storage capacity and shield a portion of goods from raiders.",
    baseCost: { wood: 60, stone: 70, silver: 35 },
    costGrowth: 1.45,
    basePop: 0,
    baseTimeSec: 9,
    effectSummary: (lvl) =>
      lvl === 0 ? "Unbuilt — +900 storage/lvl" : `+${lvl * 900} storage · ${lvl * 100} raid-safe`,
  },
  barracks: {
    id: "barracks",
    name: "Barracks",
    icon: "🛡️",
    maxLevel: 25,
    startLevel: 1,
    requires: {},
    description:
      "Recruits and trains land forces — from Swordsmen and Hoplites to Horsemen, Chariots, and Catapults.",
    baseCost: { wood: 75, stone: 85, silver: 65 },
    costGrowth: 1.52,
    basePop: 4,
    baseTimeSec: 10,
    effectSummary: (lvl) =>
      lvl === 0
        ? "Unbuilt — construct to train land troops"
        : `-${Math.min(45, (lvl - 1) * 3)}% troop train time`,
  },
  temple: {
    id: "temple",
    name: "Temple",
    icon: "⚡",
    maxLevel: 25,
    startLevel: 1,
    requires: {},
    description:
      "Dedicated to the Olympian gods. Divine favor blesses resource production and grants mighty spells.",
    baseCost: { wood: 80, stone: 100, silver: 90 },
    costGrowth: 1.56,
    basePop: 5,
    baseTimeSec: 13,
    effectSummary: (lvl) => `+${lvl * 6}% resource output`,
  },
  academy: {
    id: "academy",
    name: "Academy",
    icon: "📜",
    maxLevel: 20,
    startLevel: 0,
    requires: { senate: 2, farm: 2 },
    description:
      "Greek scholars study military tactics, shipbuilding, and civic sciences, unlocking technologies.",
    baseCost: { wood: 130, stone: 120, silver: 110 },
    costGrowth: 1.55,
    basePop: 4,
    baseTimeSec: 14,
    effectSummary: (lvl) =>
      lvl === 0 ? "Unbuilt — unlocks Research Tree" : `${lvl * 4} research points`,
  },
  marketplace: {
    id: "marketplace",
    name: "Marketplace",
    icon: "⚖️",
    maxLevel: 20,
    startLevel: 0,
    requires: { senate: 2, warehouse: 1 },
    description:
      "Bustling agora where merchants exchange wood, stone, and silver with neighboring cities.",
    baseCost: { wood: 110, stone: 95, silver: 100 },
    costGrowth: 1.5,
    basePop: 3,
    baseTimeSec: 12,
    effectSummary: (lvl) =>
      lvl === 0 ? "Unbuilt — enables inter-city trade" : `${lvl * 500} trade capacity`,
  },
  wall: {
    id: "wall",
    name: "City Wall",
    icon: "🧱",
    maxLevel: 25,
    startLevel: 0,
    requires: { senate: 2, quarry: 2 },
    description:
      "Fortified limestone ramparts that dramatically boost your defending garrison against enemy attacks.",
    baseCost: { wood: 70, stone: 140, silver: 55 },
    costGrowth: 1.52,
    basePop: 2,
    baseTimeSec: 13,
    effectSummary: (lvl) =>
      lvl === 0 ? "Unbuilt — +4% city defense/lvl" : `+${lvl * 4}% defense · +${lvl * 10} base def`,
  },
  cave: {
    id: "cave",
    name: "Cave",
    icon: "🕳️",
    maxLevel: 10,
    startLevel: 0,
    requires: { senate: 2, quarry: 1 },
    description:
      "Hidden mountainside vault to conceal silver coins from plunderers and fund espionage.",
    baseCost: { wood: 90, stone: 110, silver: 80 },
    costGrowth: 1.5,
    basePop: 1,
    baseTimeSec: 11,
    effectSummary: (lvl) =>
      lvl === 0
        ? "Unbuilt — hides silver from raids"
        : lvl >= 10
        ? "Unlimited hidden silver"
        : `Hides up to ${lvl * 1000} silver`,
  },
  tower: {
    id: "tower",
    name: "Tower",
    icon: "🗼",
    maxLevel: 5,
    startLevel: 0,
    requires: { senate: 4, wall: 2 },
    description:
      "Commanding coastal watchtower that fortifies your entire garrison by +10% defense per level.",
    baseCost: { wood: 260, stone: 320, silver: 220 },
    costGrowth: 1.7,
    basePop: 10,
    baseTimeSec: 22,
    effectSummary: (lvl) =>
      lvl === 0 ? "Unbuilt — +10% garrison defense/lvl" : `+${lvl * 10}% defensive strength`,
  },
};
