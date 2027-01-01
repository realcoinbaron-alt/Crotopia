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
  costGrowth: 1.09,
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
    baseCost: { wood: 34000, stone: 29000, silver: 24000 },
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
    baseCost: { wood: 32000, stone: 34000, silver: 28000 },
    baseTimeSec: 2.5 * 3600,
    effects: { researchSpeedPerLevel: 0.03, researchPointsPerLevel: 1 },
    effectLines: (lvl) => [`+${lvl * 3}% research speed`, `+${lvl} research points`],
  },
  harbor_beacon: {
    id: "harbor_beacon",
    name: "Harbor Beacon",
    icon: "🔥",
    category: "Naval",
    baseCost: { wood: 38000, stone: 32000, silver: 28000 },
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
    baseCost: { wood: 28000, stone: 42000, silver: 34000 },
    baseTimeSec: 3 * 3600,
    effects: { defensePerLevel: 0.025, moraleLossReductionPerLevel: 0.02 },
    effectLines: (lvl) => [`+${(lvl * 2.5).toFixed(1)}% city defense`, `Morale holds: defenders lose ${lvl * 2}% fewer troops when defeated`],
  },
  oracle: {
    id: "oracle",
    name: "Oracle",
    icon: "🔮",
    category: "Divine",
    baseCost: { wood: 28000, stone: 30000, silver: 40000 },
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
    baseCost: { wood: 36000, stone: 34000, silver: 30000 },
    baseTimeSec: 3 * 3600,
    effects: { trainSpeedPerLevel: 0.02, militaryResearchPerLevel: 0.03 },
    effectLines: (lvl) => [`+${lvl * 2}% unit training speed`, `+${lvl * 3}% military research speed`],
  },
  treasury: {
    id: "treasury",
    name: "Treasury",
    icon: "💰",
    category: "Economy",
    baseCost: { wood: 30000, stone: 38000, silver: 32000 },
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
    baseCost: { wood: 34000, stone: 40000, silver: 38000 },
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
