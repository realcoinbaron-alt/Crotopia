/**
 * Pure quest chain definitions and evaluation.
 * Zero rendering dependencies — Node & browser safe.
 */

import { getTotalArmyCount, resolveCity } from "./production.js";

export const QUEST_DEFS = [
  {
    id: "q_timber_2",
    title: "Lumber for Crotopia",
    description: "Upgrade your Timber Camp to Level 2 to boost wood production.",
    check: (state) => (resolveCity(state).buildings.timber?.level ?? 0) >= 2,
    progressText: (state) => `Timber Camp Lv. ${resolveCity(state).buildings.timber?.level ?? 0} / 2`,
    reward: { wood: 120, stone: 90, silver: 70 },
  },
  {
    id: "q_recruit_army",
    title: "Muster the Garrison",
    description: "Recruit soldiers at the Barracks until your army reaches 6 troops.",
    check: (state) => getTotalArmyCount(resolveCity(state), "land") >= 6,
    progressText: (state) => `Army ${getTotalArmyCount(resolveCity(state), "land")} / 6`,
    reward: { wood: 130, stone: 130, silver: 120 },
  },
  {
    id: "q_quarry_2",
    title: "Carve the Marble",
    description: "Upgrade the Quarry at the mountainside to Level 2.",
    check: (state) => (resolveCity(state).buildings.quarry?.level ?? 0) >= 2,
    progressText: (state) => `Quarry Lv. ${resolveCity(state).buildings.quarry?.level ?? 0} / 2`,
    reward: { wood: 150, stone: 110, silver: 90 },
  },
  {
    id: "q_farm_2",
    title: "Feed the Citizens",
    description: "Upgrade the Farm to Level 2 to support a larger army.",
    check: (state) => (resolveCity(state).buildings.farm?.level ?? 0) >= 2,
    progressText: (state) => `Farm Lv. ${resolveCity(state).buildings.farm?.level ?? 0} / 2`,
    reward: { wood: 150, stone: 150, silver: 120 },
  },
  {
    id: "q_barracks_2",
    title: "Cavalry Stables",
    description: "Upgrade the Barracks to Level 2 to unlock Horsemen.",
    check: (state) => (resolveCity(state).buildings.barracks?.level ?? 0) >= 2,
    progressText: (state) => `Barracks Lv. ${resolveCity(state).buildings.barracks?.level ?? 0} / 2`,
    reward: { wood: 180, stone: 160, silver: 180 },
  },
  {
    id: "q_senate_2",
    title: "Seat of Power",
    description: "Expand the Senate to Level 2 to accelerate construction across Crotopia.",
    check: (state) => (resolveCity(state).buildings.senate?.level ?? 0) >= 2,
    progressText: (state) => `Senate Lv. ${resolveCity(state).buildings.senate?.level ?? 0} / 2`,
    reward: { wood: 260, stone: 260, silver: 260 },
  },
];

export function evaluateQuests(state) {
  let changed = false;
  for (const def of QUEST_DEFS) {
    const entry = state.quests[def.id] ?? { completed: false, claimed: false };
    if (!entry.completed && def.check(state)) {
      entry.completed = true;
      changed = true;
    }
    state.quests[def.id] = entry;
  }
  return changed;
}

export function getActiveQuest(state) {
  for (const def of QUEST_DEFS) {
    const entry = state.quests[def.id] ?? { completed: false, claimed: false };
    if (!entry.claimed) {
      return {
        ...def,
        completed: entry.completed,
        claimed: entry.claimed,
        progress: def.progressText(state),
      };
    }
  }
  return null;
}
