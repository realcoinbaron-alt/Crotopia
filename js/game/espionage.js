/**
 * Pure espionage rules (Grepolis-style): success depends on silver spent vs the target Cave's silver.
 */
import { nextRandom } from "./rng.js";

export const SPY_RULES = { minSilver: 50, baseChance: 0.5 };

/** Chance in [0.05, 0.95]. Equal silver gives 50%. */
export function spySuccessChance(spent, defenderCaveSilver, cryptoBonus = 0) {
  const a = Math.max(0, Number(spent) || 0);
  const d = Math.max(0, Number(defenderCaveSilver) || 0);
  let p = a + d <= 0 ? SPY_RULES.baseChance : a / (a + d);
  if (d <= 0) p = Math.max(p, 0.6 + Math.min(0.3, a / 2000));
  p += cryptoBonus;
  return Math.max(0.05, Math.min(0.95, p));
}

export function resolveSpyMission(state, { spent, attackerName, attackerCity, target, targetName, targetOwner, now }) {
  const cave = target.buildings?.cave?.level ?? 0;
  const defSilver = cave > 0 ? Number(target.caveSilver) || 0 : 0;
  const chance = spySuccessChance(spent, defSilver, attackerCity?.researched?.cryptography ? 0.15 : 0);
  const roll = nextRandom(state);
  const success = roll < chance;
  const report = {
    id: "spy_" + now + "_" + Math.floor(roll * 1000),
    type: "spy",
    isSpyReport: true,
    at: now,
    timestamp: now,
    attackerName,
    defenderName: targetName,
    targetOwner: targetOwner || "AI",
    spent,
    defenderCaveSilver: defSilver,
    chance: Math.round(chance * 100),
    success,
    attackerWon: success,
  };
  if (success) {
    report.units = { ...(target.units || {}) };
    report.buildings = Object.fromEntries(Object.entries(target.buildings || {}).map(([k, v]) => [k, typeof v === "object" ? v.level : v]));
    if (!target.buildings && typeof target.wallLevel === "number") report.buildings = { wall: target.wallLevel };
    report.resources = { wood: Math.floor(target.resources?.wood || 0), stone: Math.floor(target.resources?.stone || 0), silver: Math.floor(target.resources?.silver || 0) };
    report.caveSilver = defSilver;
  }
  return report;
}
