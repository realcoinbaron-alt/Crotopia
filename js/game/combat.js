/**
 * Pure, deterministic Grepolis-style naval & land combat resolution,
 * travel time computation, loot calculation, and AI city simulation.
 * Zero DOM / Three.js dependencies.
 */

import { UNIT_DEFS } from "./data/units.js";
import { isBoosterActive } from "./boosters.js";
import { nextRandom, randomInt } from "./rng.js";
import { getDistance } from "./world.js";
import { islandMultiplier } from "./data/islands.js";

export function computeTravelSec(origin, target, units, options = {}) {
  const base = computeBaseTravelSec(origin, target, units, options);
  const mult = islandMultiplier(origin, "naval");
  if (mult === 1 || options.kind === "village") return base;
  const sameIsland = Boolean(origin?.islandId && target?.islandId && origin.islandId === target.islandId);
  const naval = (origin?.islandId && target?.islandId && !sameIsland) ||
    Object.entries(units || {}).some(([id, count]) => count > 0 && UNIT_DEFS[id]?.category === "naval");
  return naval && !sameIsland ? Math.max(4, Math.round(base / mult)) : base;
}

function computeBaseTravelSec(origin, target, units, options = {}) {
  const dist = Math.max(4, getDistance(origin, target));
  let slowest = 30;
  for (const [id, count] of Object.entries(units || {})) {
    if (count > 0 && UNIT_DEFS[id]) {
      slowest = Math.min(slowest, UNIT_DEFS[id].speed || 10);
    }
  }
  // Starter training battles stay fast (2-4 minutes) so new players can practice quickly.
  if (options.kind === "training" || target?.isTrainingOutpost) {
    return Math.max(90, Math.min(240, Math.round((dist / Math.max(2, slowest)) * 45)));
  }
  // Home-island village raids stay quick (8-16s) for active play.
  if (options.kind === "village") {
    return Math.max(8, Math.min(16, Math.round((dist / Math.max(2, slowest)) * 6)));
  }
  const sameIsland = Boolean(origin?.islandId && target?.islandId && origin.islandId === target.islandId);
  if (sameIsland) {
    // Same-island marches take 3-12 minutes
    return Math.max(180, Math.min(720, Math.round((dist / Math.max(2, slowest)) * 120)));
  }
  // Cross-sea island-to-island attacks take 20-90 minutes so Oracle early warning matters!
  return Math.max(1200, Math.min(5400, Math.round((dist / Math.max(2, slowest)) * 420)));
}

export function getLandUnitCount(units) {
  let n = 0;
  for (const [id, c] of Object.entries(units || {})) {
    if (c > 0 && UNIT_DEFS[id]?.category === "land") n += c;
  }
  return n;
}

export function getTransportCapacity(units) {
  return (units?.transport || 0) * (UNIT_DEFS.transport?.capacity || 20);
}

function applyProportionalLosses(units, lossRatio, category) {
  const losses = {};
  const survivors = { ...units };
  for (const [id, count] of Object.entries(units || {})) {
    if (!count || UNIT_DEFS[id]?.category !== category) continue;
    const lost = lossRatio >= 1 ? count : Math.min(count, Math.round(count * lossRatio));
    losses[id] = lost;
    survivors[id] = count - lost;
  }
  return { losses, survivors };
}

/**
 * Resolves a battle between attackerUnits and a defender city/AI city.
 * Mutates defender units/resources/wallLevel and returns a structured Battle Report.
 */
export function resolveBattle(state, { attackerName, attackerCity, attackerUnits, defender, defenderName, isSea, now, defenderMods }) {
  const mods = defenderMods || {};
  const luckPct = Math.round((nextRandom(state) * 24 - 12)); // -12% to +12% deterministic
  const luckMult = 1 + luckPct / 100;

  let curAtt = { ...attackerUnits };
  let curDef = { ...(defender.units || {}) };
  let seaLossesAtt = {};
  let seaLossesDef = {};
  let navalBlocked = false;

  // 1. Naval Battle (if sea route or warships present)
  if (isSea) {
    let navAtk = 0;
    let navDef = 0;
    const atkBoostMult = (isBoosterActive(attackerCity, "attack_boost", now) || isBoosterActive(state, "attack_boost", now)) ? 1.2 : 1;
    const windMult = (attackerCity?.activeBuffs?.fair_wind > now ? 1.15 : 1) * atkBoostMult;
    for (const [id, c] of Object.entries(curAtt)) {
      if (c > 0 && UNIT_DEFS[id]?.category === "naval") navAtk += UNIT_DEFS[id].attack * c * windMult * (attackerCity?.researched?.bireme_hulls ? 1.1 : 1);
    }
    for (const [id, c] of Object.entries(curDef)) {
      if (c > 0 && UNIT_DEFS[id]?.category === "naval") navDef += (UNIT_DEFS[id].defense?.naval || 0) * c * (mods.shipDefenseMult || 1) * (defender.researched?.bireme_hulls ? 1.1 : 1);
    }

    if (navDef > 0) {
      const effAtk = navAtk * luckMult;
      if (effAtk > navDef) {
        const ratio = Math.pow(navDef / Math.max(1, effAtk), 1.2);
        const resA = applyProportionalLosses(curAtt, ratio, "naval");
        const resD = applyProportionalLosses(curDef, 1, "naval");
        curAtt = resA.survivors;
        curDef = resD.survivors;
        seaLossesAtt = resA.losses;
        seaLossesDef = resD.losses;
      } else {
        const ratio = Math.pow(effAtk / Math.max(1, navDef), 1.2);
        const resA = applyProportionalLosses(curAtt, 1, "naval");
        const resD = applyProportionalLosses(curDef, ratio, "naval");
        curAtt = resA.survivors;
        curDef = resD.survivors;
        seaLossesAtt = resA.losses;
        seaLossesDef = resD.losses;
        navalBlocked = true;
      }
    }
  }

  // 2. Land Battle
  let landLossesAtt = {};
  let landLossesDef = {};
  let attackerWon = false;
  let wallDamaged = 0;
  let loot = { wood: 0, stone: 0, silver: 0 };

  if (!navalBlocked) {
    const atkByType = { blunt: 0, sharp: 0, distance: 0 };
    const phalanxMult = attackerCity?.researched?.phalanx ? 1.1 : 1;
    const ballisticsMult = attackerCity?.researched?.slinger_tactics ? 1.1 : 1;
    const atkBoostMult = (isBoosterActive(attackerCity, "attack_boost", now) || isBoosterActive(state, "attack_boost", now)) ? 1.2 : 1;
    const heroicMult = (attackerCity?.activeBuffs?.heroic_power > now ? 1.15 : 1) * atkBoostMult;

    for (const [id, c] of Object.entries(curAtt)) {
      const d = UNIT_DEFS[id];
      if (c > 0 && d?.category === "land") {
        const distBonus = d.attackType === "distance" ? ballisticsMult : 1;
        atkByType[d.attackType] += d.attack * c * phalanxMult * distBonus * heroicMult;
      }
    }
    const totalAtk = (atkByType.blunt + atkByType.sharp + atkByType.distance) * luckMult;

    // Weight defender's defense by incoming attack type proportions
    const rawSum = Math.max(1, atkByType.blunt + atkByType.sharp + atkByType.distance);
    const wB = atkByType.blunt / rawSum;
    const wS = atkByType.sharp / rawSum;
    const wD = atkByType.distance / rawSum;

    let baseDef = 0;
    for (const [id, c] of Object.entries(curDef)) {
      const d = UNIT_DEFS[id];
      if (c > 0 && d?.category === "land") {
        baseDef += ((d.defense.blunt || 0) * wB + (d.defense.sharp || 0) * wS + (d.defense.distance || 0) * wD) * c;
      }
    }
    const wallLvl = defender.wallLevel ?? defender.buildings?.wall?.level ?? 0;
    const towerLvl = defender.buildings?.tower?.level ?? 0;
    const defMult = (1 + wallLvl * 0.04 + towerLvl * 0.1) * (defender.researched?.hoplite_drill ? 1.08 : 1);
    const totalDef = (baseDef + wallLvl * 10) * defMult * (mods.defenseMult || 1);

    if (totalAtk > totalDef) {
      attackerWon = true;
      const lossRatio = totalDef <= 0 ? 0 : Math.pow(totalDef / Math.max(1, totalAtk), 1.25);
      const resA = applyProportionalLosses(curAtt, lossRatio, "land");
      const resD = applyProportionalLosses(curDef, 1 - (mods.moraleLossReduction || 0), "land");
      curAtt = resA.survivors;
      curDef = resD.survivors;
      landLossesAtt = resA.losses;
      landLossesDef = resD.losses;

      // Catapult wall damage
      if ((curAtt.catapult || 0) > 0 && wallLvl > 0) {
        wallDamaged = Math.min(wallLvl, Math.max(1, Math.floor((curAtt.catapult / 2) * (attackerCity?.researched?.siegecraft ? 2 : 1))));
        if (typeof defender.wallLevel === "number") defender.wallLevel -= wallDamaged;
        else if (defender.buildings?.wall) defender.buildings.wall.level -= wallDamaged;
      }

      // Compute loot
      let cap = 0;
      const bootyMult = attackerCity?.researched?.booty ? 1.3 : 1;
      for (const [id, c] of Object.entries(curAtt)) {
        if (c > 0 && UNIT_DEFS[id]?.loot) cap += UNIT_DEFS[id].loot * c * bootyMult;
      }
      cap = Math.round(cap);
      const prot = mods.lootProtection || 0;
      const safe = (defender.buildings?.warehouse?.level ?? 0) * 100;
      const safeW = safe + Math.floor((defender.resources?.wood || 0) * prot);
      const safeS = safe + Math.floor((defender.resources?.stone || 0) * prot);
      const safeG = safe + Math.floor((defender.resources?.silver || 0) * prot);
      const availW = Math.max(0, Math.floor((defender.resources?.wood || 0) - safeW));
      const availS = Math.max(0, Math.floor((defender.resources?.stone || 0) - safeS));
      const availG = Math.max(0, Math.floor((defender.resources?.silver || 0) - safeG));
      const each = Math.floor(cap / 3);
      loot.wood = Math.min(availW, each);
      loot.stone = Math.min(availS, each);
      loot.silver = Math.min(availG, each);
      if (defender.resources) {
        defender.resources.wood -= loot.wood;
        defender.resources.stone -= loot.stone;
        defender.resources.silver -= loot.silver;
      }
    } else {
      attackerWon = false;
      const lossRatio = totalAtk <= 0 ? 0 : Math.pow(totalAtk / Math.max(1, totalDef), 1.25);
      const resA = applyProportionalLosses(curAtt, 1, "land");
      const resD = applyProportionalLosses(curDef, lossRatio, "land");
      curAtt = resA.survivors;
      curDef = resD.survivors;
      landLossesAtt = resA.losses;
      landLossesDef = resD.losses;
    }
  } else {
    // Naval defeat sinks accompanying transports/troops
    const resA = applyProportionalLosses(curAtt, 1, "land");
    curAtt = resA.survivors;
    landLossesAtt = resA.losses;
  }

  defender.units = curDef;

  return {
    id: `rep_${now}_${randomInt(state, 100, 999)}`,
    at: now,
    read: false,
    attackerName,
    defenderName,
    attackerWon,
    navalBlocked,
    luckPct,
    wallDamaged,
    loot,
    seaLossesAtt,
    seaLossesDef,
    landLossesAtt,
    landLossesDef,
    survivors: curAtt,
  };
}

/**
 * Deterministic timestamp-driven AI city growth & occasional raids on the player.
 */
export function tickAiCities(state, now) {
  const aiCities = state.world?.aiCities;
  if (!aiCities) return [];
  const launched = [];
  for (const ai of Object.values(aiCities)) {
    if (!ai.nextAiActionAt) ai.nextAiActionAt = now + 120000;
    if (now < ai.nextAiActionAt) continue;

    // Schedule next AI decision deterministically (90s..180s)
    ai.nextAiActionAt = now + randomInt(state, 90, 180) * 1000;

    // Grow AI resources & garrison modestly
    ai.resources.wood = Math.min(2500, (ai.resources.wood || 0) + 80);
    ai.resources.stone = Math.min(2500, (ai.resources.stone || 0) + 80);
    ai.resources.silver = Math.min(2500, (ai.resources.silver || 0) + 70);
    const pool = ["swordsman", "slinger", "archer", "hoplite"];
    const pick = pool[randomInt(state, 0, pool.length - 1)];
    if (Object.values(ai.units).reduce((a, b) => a + b, 0) < 35) {
      ai.units[pick] = (ai.units[pick] || 0) + 1;
    }

    // 18% chance on same island to launch a small raid against player's active city
    const playerCity = state.cities[state.activeCityId];
    if (playerCity && ai.islandId === playerCity.islandId && nextRandom(state) < 0.18) {
      const raidUnits = {};
      if ((ai.units.slinger || 0) >= 2) {
        raidUnits.slinger = 2;
        ai.units.slinger -= 2;
      } else if ((ai.units.hoplite || 0) >= 2) {
        raidUnits.hoplite = 2;
        ai.units.hoplite -= 2;
      }
      if (Object.keys(raidUnits).length > 0) {
        const travelSec = computeTravelSec(ai, playerCity, raidUnits);
        const mv = {
          id: `mv_ai_${now}_${randomInt(state, 100, 999)}`,
          kind: "aiAttack",
          fromAiId: ai.id,
          fromName: ai.name,
          toCityId: playerCity.id,
          toName: playerCity.name,
          isSea: false,
          units: raidUnits,
          departedAt: now,
          arrivesAt: now + travelSec * 1000,
          returning: false,
        };
        state.movements.push(mv);
        launched.push(mv);
      }
    }
  }
  return launched;
}
