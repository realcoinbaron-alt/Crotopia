/**
 * Pure 10-step onboarding & first-attack learning quest chain.
 * Includes declarative guide targets (view, target, buttonSelector) for guided learning.
 * Zero DOM / Three.js dependencies.
 */

import { getTotalArmyCount, resolveCity } from "./production.js";

export const QUEST_DEFS = [
  {
    id: "q_timber_2",
    title: "Lumber for Crotopia",
    description: "Upgrade your Timber Camp to Level 2 to boost wood production.",
    check: (state) => (resolveCity(state).buildings.timber?.level ?? 0) >= 2,
    progressText: (state) => `Timber Camp Lv. ${resolveCity(state).buildings.timber?.level ?? 0} / 2`,
    reward: { wood: 140, stone: 100, silver: 90 },
    guide: { view: "city", target: "building:timber", button: '[data-upgrade="timber"]' },
  },
  {
    id: "q_recruit_swords",
    title: "Raise Your First Squad",
    description: "Recruit 5 Swordsmen at the Barracks to prepare for your first raid.",
    check: (state) => (resolveCity(state).units?.swordsman ?? 0) >= 5 || getTotalArmyCount(resolveCity(state), "land") >= 8,
    progressText: (state) => `Swordsmen ${resolveCity(state).units?.swordsman ?? 0} / 5`,
    reward: { wood: 150, stone: 120, silver: 140 },
    guide: { view: "city", target: "building:barracks", button: '[data-recruit="swordsman"][data-count="5"]' },
  },
  {
    id: "q_bandit_1",
    title: "Battle at Bandit Hold",
    description: "Inspect the enemy garrison at Bandit Hold on the World Map, pick counter units, and win Stage 1.",
    check: (state) => (state.training?.completed?.length ?? 0) >= 1,
    progressText: (state) => `Training Battles ${state.training?.completed?.length ?? 0} / 1`,
    reward: { wood: 180, stone: 160, silver: 150 },
    guide: { view: "map", target: "ai:ai_bandit_hold", button: "[data-training-attack]" },
  },
  {
    id: "q_demand_village",
    title: "Tribute from Olympos Hamlet",
    description: "Open the World Map, tap a Farming Village on your home island, and Demand resources.",
    check: (state) => (state.stats?.demandedCount ?? 0) >= 1,
    progressText: (state) => `Demands ${Math.min(1, state.stats?.demandedCount ?? 0)} / 1`,
    reward: { wood: 120, stone: 120, silver: 100 },
    guide: { view: "map", target: "village:v_delos_1", button: "[data-village-demand]" },
  },
  {
    id: "q_raid_village",
    title: "Your First Island Raid!",
    description: "On the World Map, tap a Farming Village and send your troops to Raid it.",
    check: (state) => (state.stats?.raidedCount ?? 0) >= 1,
    progressText: (state) => `Village Raids ${Math.min(1, state.stats?.raidedCount ?? 0)} / 1`,
    reward: { wood: 180, stone: 160, silver: 160 },
    guide: { view: "map", target: "village:v_delos_1", button: "[data-open-raid]" },
  },
  {
    id: "q_upgrade_village",
    title: "Invest in a Farming Village",
    description: "On the World Map, send resources to upgrade a Farming Village on your island.",
    check: (state) => (state.stats?.villageUpgrades ?? 0) >= 1,
    progressText: (state) => `Village Upgrades ${Math.min(1, state.stats?.villageUpgrades ?? 0)} / 1`,
    reward: { wood: 160, stone: 150, silver: 140 },
    guide: { view: "map", target: "village:v_delos_1", button: "[data-village-upgrade]" },
  },
  {
    id: "q_claim_village",
    title: "Unlock a Farming Village",
    description: "Open the World Map and unlock one of the 6 inland farming villages on your island — your first village is FREE! Further villages there cost resources only.",
    check: (state) => (state.world?.villages || []).some((v) => Object.values(state.cities || {}).some((c) => c.islandId === v.islandId) && (state.unlockedVillages?.[v.id] || v.owner === "self")),
    progressText: (state) => `Villages unlocked ${Math.min(1, state.stats?.villagesClaimed ?? 0)} / 1`,
    reward: { wood: 180, stone: 160, silver: 150 },
    guide: { view: "map", target: "village:v_delos_1", button: "[data-unlock-village]" },
  },
  {
    id: "q_read_report",
    title: "Inspect the Battle Report",
    description: "Tap the Reports scroll (📜) at the bottom to review your raid results.",
    check: (state) => (state.stats?.reportsRead ?? 0) >= 1,
    progressText: (state) => `Reports Read ${Math.min(1, state.stats?.reportsRead ?? 0)} / 1`,
    reward: { wood: 130, stone: 130, silver: 130 },
    guide: { view: "city", target: "ui:#reports-fab", button: "#reports-fab" },
  },
  {
    id: "q_quarry_2",
    title: "Carve the Marble",
    description: "Upgrade the Quarry at the mountainside to Level 2.",
    check: (state) => (resolveCity(state).buildings.quarry?.level ?? 0) >= 2,
    progressText: (state) => `Quarry Lv. ${resolveCity(state).buildings.quarry?.level ?? 0} / 2`,
    reward: { wood: 160, stone: 140, silver: 120 },
    guide: { view: "city", target: "building:quarry", button: '[data-upgrade="quarry"]' },
  },
  {
    id: "q_build_transport",
    title: "Launch a Transport Boat",
    description: "Build 1 Transport Boat at the Harbor so your army can cross the sea.",
    check: (state) => (resolveCity(state).units?.transport ?? 0) >= 1,
    progressText: (state) => `Transports ${resolveCity(state).units?.transport ?? 0} / 1`,
    reward: { wood: 200, stone: 180, silver: 160 },
    guide: { view: "city", target: "building:harbor", button: '[data-build-ship="transport"][data-count="1"]' },
  },
  {
    id: "q_remote_takeover",
    title: "Reputation Across the Sea",
    description: "Raid a farming village on an island where you have no city to clear its defenders, then take it over with reputation earned in battle.",
    check: (state) => Object.values(state.takenOverVillages || {}).some(Boolean),
    progressText: (state) => "Remote villages taken over " + Math.min(1, Object.values(state.takenOverVillages || {}).filter(Boolean).length) + " / 1 · Reputation " + Math.floor(state.reputation || 0),
    reward: { wood: 250, stone: 220, silver: 200 },
    guide: { view: "map", target: "village:v_syros_1", button: "[data-village-takeover]", dynamicRemoteVillage: true },
  },
  {
    id: "q_choose_god",
    title: "Choose a Patron God",
    description: "Visit the Temple of Olympus and worship one of the five gods.",
    check: (state) => Boolean(resolveCity(state).god),
    progressText: (state) => (resolveCity(state).god ? "God Chosen 1 / 1" : "God Chosen 0 / 1"),
    reward: { wood: 160, stone: 160, silver: 180 },
    guide: { view: "city", target: "building:temple", button: "[data-choose-god]" },
  },
  {
    id: "q_cast_spell",
    title: "Invoke Divine Power",
    description: "Cast your first Divine Spell at the Temple using Favor.",
    check: (state) => (state.stats?.spellsCast ?? 0) >= 1,
    progressText: (state) => `Spells Cast ${Math.min(1, state.stats?.spellsCast ?? 0)} / 1`,
    reward: { wood: 200, stone: 200, silver: 220 },
    guide: { view: "city", target: "building:temple", button: "[data-cast-spell]" },
  },
  {
    id: "q_world_attack",
    title: "Strike Across the Aegean",
    description: "Zoom out to the World Map and launch an attack on a rival AI city.",
    check: (state) => (state.stats?.aiAttacksSent ?? 0) >= 1,
    progressText: (state) => `Rival Attacks ${Math.min(1, state.stats?.aiAttacksSent ?? 0)} / 1`,
    reward: { wood: 320, stone: 320, silver: 320 },
    guide: { view: "map", target: "ai:ai_sparta", button: "[data-attack-all]" },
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

export function getAllQuests(state) {
  return QUEST_DEFS.map((def) => {
    const entry = state.quests[def.id] ?? { completed: false, claimed: false };
    return {
      ...def,
      completed: entry.completed,
      claimed: entry.claimed,
      progress: def.progressText(state),
    };
  });
}
