/**
 * Pure quest chain definitions and evaluation.
 * Zero rendering dependencies.
 */

export const QUEST_DEFS = [
  {
    id: "q_timber_2",
    title: "Lumber for the Polis",
    description: "Upgrade your Timber Camp to Level 2 to boost wood production.",
    check: (state) => (state.buildings.timber?.level ?? 0) >= 2,
    progressText: (state) => `Timber Camp Lv. ${state.buildings.timber?.level ?? 0} / 2`,
    reward: { wood: 120, stone: 90, silver: 70 },
  },
  {
    id: "q_barracks_1",
    title: "Raise the Hoplites",
    description: "Construct the Barracks (Level 1) to strengthen your island garrison.",
    check: (state) => (state.buildings.barracks?.level ?? 0) >= 1,
    progressText: (state) => `Barracks Lv. ${state.buildings.barracks?.level ?? 0} / 1`,
    reward: { wood: 110, stone: 130, silver: 100 },
  },
  {
    id: "q_quarry_2",
    title: "Carve the Marble",
    description: "Upgrade the Quarry at the mountainside to Level 2.",
    check: (state) => (state.buildings.quarry?.level ?? 0) >= 2,
    progressText: (state) => `Quarry Lv. ${state.buildings.quarry?.level ?? 0} / 2`,
    reward: { wood: 150, stone: 110, silver: 90 },
  },
  {
    id: "q_farm_2",
    title: "Feed the Citizens",
    description: "Upgrade the Farm to Level 2 to support a larger population.",
    check: (state) => (state.buildings.farm?.level ?? 0) >= 2,
    progressText: (state) => `Farm Lv. ${state.buildings.farm?.level ?? 0} / 2`,
    reward: { wood: 150, stone: 150, silver: 120 },
  },
  {
    id: "q_temple_2",
    title: "Favor of Athena",
    description: "Upgrade the Temple to Level 2 to amplify divine production blessings.",
    check: (state) => (state.buildings.temple?.level ?? 0) >= 2,
    progressText: (state) => `Temple Lv. ${state.buildings.temple?.level ?? 0} / 2`,
    reward: { wood: 180, stone: 180, silver: 200 },
  },
  {
    id: "q_senate_2",
    title: "Seat of Power",
    description: "Expand the Senate to Level 2 to accelerate construction across your Polis.",
    check: (state) => (state.buildings.senate?.level ?? 0) >= 2,
    progressText: (state) => `Senate Lv. ${state.buildings.senate?.level ?? 0} / 2`,
    reward: { wood: 260, stone: 260, silver: 260 },
  },
];

/**
 * Updates state.quests completion flags based on current state.
 * Returns true if any quest changed status.
 */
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

/**
 * Returns the first unclaimed quest in the chain, or null if all are claimed.
 */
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
