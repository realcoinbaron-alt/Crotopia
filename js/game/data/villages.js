/**
 * Farming village balance, unique trade offers, and Grepolis-style per-player unlock costs.
 * Levels run from 1 to 6. Upgrade costs are the resources sent to reach that level.
 */

export const VILLAGE_MAX_LEVEL = 6;
export const VILLAGES_PER_ISLAND = 6;
export const CITY_SPOTS_PER_ISLAND = 12;

export const VILLAGE_LEVELS = {
  1: { cost: null, durationSec: 0, demandMult: 1, tradeRatio: 1.15, storage: 400, moodPerMin: 2 },
  2: { cost: { wood: 180, stone: 160, silver: 140 }, durationSec: 20, demandMult: 1.25, tradeRatio: 1.18, storage: 560, moodPerMin: 2.6 },
  3: { cost: { wood: 320, stone: 300, silver: 260 }, durationSec: 35, demandMult: 1.5, tradeRatio: 1.21, storage: 740, moodPerMin: 3.2 },
  4: { cost: { wood: 520, stone: 480, silver: 420 }, durationSec: 50, demandMult: 1.8, tradeRatio: 1.24, storage: 940, moodPerMin: 3.8 },
  5: { cost: { wood: 780, stone: 740, silver: 660 }, durationSec: 70, demandMult: 2.15, tradeRatio: 1.27, storage: 1160, moodPerMin: 4.4 },
  6: { cost: { wood: 1100, stone: 1040, silver: 960 }, durationSec: 90, demandMult: 2.55, tradeRatio: 1.3, storage: 1400, moodPerMin: 5 },
};

/** All 6 unique directed resource trades — each of the 6 villages on an island gets one, shuffled deterministically. */
export const VILLAGE_TRADE_PAIRS = [
  { give: "wood", receive: "stone" },
  { give: "stone", receive: "wood" },
  { give: "wood", receive: "silver" },
  { give: "silver", receive: "wood" },
  { give: "stone", receive: "silver" },
  { give: "silver", receive: "stone" },
];

/**
 * Grepolis-style per-player village unlocking on an island:
 * 1st village is FREE (0x), each subsequent village costs steeply more resources.
 * Unlocks cost resources only. Reputation is used to take over villages on islands where the player has no city.
 */
export const VILLAGE_UNLOCK_CONFIG = {
  useReputation: false,
  baseCost: { wood: 160, stone: 140, silver: 120 },
  multipliers: [0, 1, 2.5, 5, 9, 15],
  reputationBase: 8,
  reputationPerControlled: 6,
};

export function getVillageUnlockCost(unlockedOnIslandCount, config = VILLAGE_UNLOCK_CONFIG) {
  const idx = Math.max(0, Math.floor(Number(unlockedOnIslandCount) || 0));
  const mults = config.multipliers || VILLAGE_UNLOCK_CONFIG.multipliers;
  const mult = idx < mults.length ? mults[idx] : mults[mults.length - 1] * Math.pow(1.6, idx - mults.length + 1);
  const wood = Math.round(config.baseCost.wood * mult);
  const stone = Math.round(config.baseCost.stone * mult);
  const silver = Math.round(config.baseCost.silver * mult);
  const reputation = config.useReputation && mult > 0
    ? Math.round(config.reputationBase + config.reputationPerControlled * Math.max(0, idx - 1))
    : 0;
  return {
    wood,
    stone,
    silver,
    reputation,
    multiplier: mult,
    isFree: wood === 0 && stone === 0 && silver === 0 && reputation === 0,
  };
}

export function getVillageLevelDef(level) {
  const lvl = Math.max(1, Math.min(VILLAGE_MAX_LEVEL, Math.floor(Number(level) || 1)));
  return VILLAGE_LEVELS[lvl];
}

export function getVillageUpgradeCost(currentLevel) {
  const next = Math.floor(Number(currentLevel) || 1) + 1;
  if (next > VILLAGE_MAX_LEVEL) return null;
  return VILLAGE_LEVELS[next];
}

/** Reputation cost to take over a village on an island where the player has no city. */
export const VILLAGE_CLAIM = {
  baseReputation: 8,
  perControlled: 6,
};

/** Merchant deliveries to and from remote villages. */
export const REMOTE_VILLAGE_DELIVERY = { baseSec: 20, secPerDistance: 1.5 };

export function getVillageClaimCost(controlledCount) {
  const n = Math.max(0, Math.floor(Number(controlledCount) || 0));
  return VILLAGE_CLAIM.baseReputation + VILLAGE_CLAIM.perControlled * n;
}

/** Computes effective trade ratio for a village (combines its base ratio bonus with village level). */
export function getVillageTradeRatio(village) {
  const lvlDef = getVillageLevelDef(village?.level || 1);
  const bonus = Number(village?.trade?.ratioBonus) || 0;
  return Math.round((lvlDef.tradeRatio + bonus) * 100) / 100;
}
