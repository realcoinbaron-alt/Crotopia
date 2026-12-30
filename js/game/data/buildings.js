/**
 * Pure building data table.
 * All balance numbers live here so client & server share one source of truth.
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
};
