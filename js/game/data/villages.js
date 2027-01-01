/**
 * Farming village balance. Levels run from 1 to 6.
 * Upgrade costs are the resources sent to reach that level.
 */

export const VILLAGE_MAX_LEVEL = 6;

export const VILLAGE_LEVELS = {
  1: { cost: null, durationSec: 0, demandMult: 1, tradeRatio: 1.15, storage: 400, moodPerMin: 2 },
  2: { cost: { wood: 180, stone: 160, silver: 140 }, durationSec: 20, demandMult: 1.25, tradeRatio: 1.18, storage: 560, moodPerMin: 2.6 },
  3: { cost: { wood: 320, stone: 300, silver: 260 }, durationSec: 35, demandMult: 1.5, tradeRatio: 1.21, storage: 740, moodPerMin: 3.2 },
  4: { cost: { wood: 520, stone: 480, silver: 420 }, durationSec: 50, demandMult: 1.8, tradeRatio: 1.24, storage: 940, moodPerMin: 3.8 },
  5: { cost: { wood: 780, stone: 740, silver: 660 }, durationSec: 70, demandMult: 2.15, tradeRatio: 1.27, storage: 1160, moodPerMin: 4.4 },
  6: { cost: { wood: 1100, stone: 1040, silver: 960 }, durationSec: 90, demandMult: 2.55, tradeRatio: 1.3, storage: 1400, moodPerMin: 5 },
};

export function getVillageLevelDef(level) {
  const lvl = Math.max(1, Math.min(VILLAGE_MAX_LEVEL, Math.floor(Number(level) || 1)));
  return VILLAGE_LEVELS[lvl];
}

export function getVillageUpgradeCost(currentLevel) {
  const next = Math.floor(Number(currentLevel) || 1) + 1;
  if (next > VILLAGE_MAX_LEVEL) return null;
  return VILLAGE_LEVELS[next];
}

/** Reputation cost to take over or found a village. Scales with villages already controlled. */
export const VILLAGE_CLAIM = {
  baseReputation: 8,
  perControlled: 6,
};

export function getVillageClaimCost(controlledCount) {
  const n = Math.max(0, Math.floor(Number(controlledCount) || 0));
  return VILLAGE_CLAIM.baseReputation + VILLAGE_CLAIM.perControlled * n;
}
