/**
 * Pure landmark data table. A city may hold at most 2 landmarks ("choose 2 of 8").
 * Unlocked at Senate level 10. Costs are 5-8x a mid-level normal building; build times are hours.
 */

export const LANDMARK_RULES = {
  maxPerCity: 2,
  unlockSenateLevel: 10,
  maxLevel: 20,
  plots: 2,
  demolishRefund: 0.5,
  demolishCooldownSec: 6 * 3600,
  costGrowth: 1.16,
  timeGrowth: 1.06,
};

export const LANDMARK_ORDER = [
  "theater",
  "library",
  "harbor_beacon",
  "bronze_guardian",
  "oracle",
  "war_college",
  "treasury",
  "monument",
];

export const LANDMARK_DEFS = {
  theater: {
    id: "theater",
    name: "Theater",
    icon: "🎭",
    category: "Culture",
    baseCost: { wood: 2600, stone: 2200, silver: 1800 },
    baseTimeSec: 2 * 3600,
    effects: { moodRecoveryPerLevel: 0.04, festivalMood: 25, festivalSilver: 600, festivalCooldownSec: 4 * 3600 },
    effectLines: (lvl) => [
      `+${Math.round(lvl * 4)}% farming village mood recovery`,
      "Festival action: +" + 25 + " mood to all your villages (600 silver, 4h cooldown)",
    ],
  },
  library: {
    id: "library",
    name: "Library",
    icon: "📚",
    category: "Knowledge",
    baseCost: { wood: 2400, stone: 2600, silver: 2200 },
    baseTimeSec: 2.5 * 3600,
    effects: { researchSpeedPerLevel: 0.03, researchPointsPerLevel: 1 },
    effectLines: (lvl) => [`+${lvl * 3}% research speed`, `+${lvl} research points`],
  },
  harbor_beacon: {
    id: "harbor_beacon",
    name: "Harbor Beacon",
    icon: "🔥",
    category: "Naval",
    baseCost: { wood: 3000, stone: 2400, silver: 2000 },
    baseTimeSec: 3 * 3600,
    effects: { navalSpeedPerLevel: 0.02, tradeBonusPerLevel: 0.015, shipDefensePerLevel: 0.02 },
    effectLines: (lvl) => [
      `+${lvl * 2}% naval travel speed`,
      `+${(lvl * 1.5).toFixed(1)}% trade return`,
      `+${lvl * 2}% ship defense`,
    ],
  },
  bronze_guardian: {
    id: "bronze_guardian",
    name: "Bronze Guardian",
    icon: "🗿",
    category: "Defense",
    baseCost: { wood: 1800, stone: 3400, silver: 2600 },
    baseTimeSec: 3 * 3600,
    effects: { defensePerLevel: 0.025, moraleLossReductionPerLevel: 0.02 },
    effectLines: (lvl) => [`+${(lvl * 2.5).toFixed(1)}% city defense`, `Morale holds: defenders lose ${lvl * 2}% fewer troops when defeated`],
  },
  oracle: {
    id: "oracle",
    name: "Oracle",
    icon: "🔮",
    category: "Divine",
    baseCost: { wood: 2000, stone: 2200, silver: 3200 },
    baseTimeSec: 2.5 * 3600,
    effects: { favorPerLevel: 0.03, spellDiscountPerLevel: 0.015, warningMinutesPerLevel: 1 },
    effectLines: (lvl) => [
      `+${lvl * 3}% favor production`,
      `-${(lvl * 1.5).toFixed(1)}% spell & mythical unit favor cost`,
      `Reveals incoming attacks ${lvl} min earlier`,
    ],
  },
  war_college: {
    id: "war_college",
    name: "War College",
    icon: "🏛️",
    category: "Military",
    baseCost: { wood: 2800, stone: 2400, silver: 2800 },
    baseTimeSec: 3 * 3600,
    effects: { trainSpeedPerLevel: 0.02, militaryResearchPerLevel: 0.03 },
    effectLines: (lvl) => [`+${lvl * 2}% unit training speed`, `+${lvl * 3}% military research speed`],
  },
  treasury: {
    id: "treasury",
    name: "Treasury",
    icon: "💰",
    category: "Economy",
    baseCost: { wood: 2200, stone: 3000, silver: 2400 },
    baseTimeSec: 2.5 * 3600,
    effects: { storagePerLevel: 1500, silverPerLevel: 0.03, lootProtectionPerLevel: 0.02 },
    effectLines: (lvl) => [
      `+${(lvl * 1500).toLocaleString("en-US")} storage`,
      `+${lvl * 3}% silver production`,
      `${lvl * 2}% of resources protected from looting`,
    ],
  },
  monument: {
    id: "monument",
    name: "Monument",
    icon: "🏆",
    category: "Prestige",
    baseCost: { wood: 2500, stone: 3200, silver: 2500 },
    baseTimeSec: 3.5 * 3600,
    effects: { reputationPerLevel: 0.03, allianceProductionPerLevel: 0.005 },
    effectLines: (lvl) => [`+${lvl * 3}% reputation from battles`, `Alliance members +${(lvl * 0.5).toFixed(1)}% production`],
  },
};

export function getLandmarkCost(landmarkId, targetLevel) {
  const def = LANDMARK_DEFS[landmarkId];
  if (!def) return null;
  const mult = Math.pow(LANDMARK_RULES.costGrowth, Math.max(0, targetLevel - 1));
  return {
    wood: Math.round(def.baseCost.wood * mult),
    stone: Math.round(def.baseCost.stone * mult),
    silver: Math.round(def.baseCost.silver * mult),
    durationSec: Math.round(def.baseTimeSec * Math.pow(LANDMARK_RULES.timeGrowth, Math.max(0, targetLevel - 1))),
  };
}
