/**
 * Pure, serializable game state and action/command dispatcher.
 * Zero Three.js or DOM dependencies (except optional localStorage persistence helper).
 * Designed so the same state & command logic can move to a multiplayer server later.
 */

import {
  BUILDING_DEFS,
  BUILDING_ORDER,
  applyProduction,
  canAfford,
  getEffectiveLevel,
  getPopulationStats,
  getStorageCap,
  getUpgradeCost,
} from "./production.js";
import { QUEST_DEFS, evaluateQuests } from "./quests.js";

export const STORAGE_KEY = "grepolis_polis_state_v1";
export const MAX_BUILD_QUEUE = 2;

export function createInitialState(now = Date.now()) {
  const buildings = {};
  for (const id of BUILDING_ORDER) {
    buildings[id] = { level: BUILDING_DEFS[id].startLevel };
  }

  const quests = {};
  for (const q of QUEST_DEFS) {
    quests[q.id] = { completed: false, claimed: false };
  }

  return {
    version: 1,
    cityName: "Crotopia",
    createdAt: now,
    lastTickAt: now,
    resources: {
      wood: 220,
      stone: 200,
      silver: 160,
    },
    buildings,
    buildQueue: [], // [{ buildingId, targetLevel, startedAt, finishesAt, durationSec, cost }]
    quests,
  };
}

export function loadState(storage = typeof localStorage !== "undefined" ? localStorage : null) {
  const now = Date.now();
  if (!storage) return createInitialState(now);
  try {
    const raw = storage.getItem(STORAGE_KEY);
    if (!raw) return createInitialState(now);
    const parsed = JSON.parse(raw);
    if (!parsed || parsed.version !== 1 || !parsed.buildings || !parsed.resources) {
      return createInitialState(now);
    }
    // Ensure all defined buildings & quests exist even after schema additions
    for (const id of BUILDING_ORDER) {
      if (!parsed.buildings[id]) {
        parsed.buildings[id] = { level: BUILDING_DEFS[id].startLevel };
      }
    }
    parsed.quests = parsed.quests || {};
    for (const q of QUEST_DEFS) {
      if (!parsed.quests[q.id]) {
        parsed.quests[q.id] = { completed: false, claimed: false };
      }
    }
    parsed.buildQueue = Array.isArray(parsed.buildQueue) ? parsed.buildQueue : [];
    parsed.lastTickAt = typeof parsed.lastTickAt === "number" ? parsed.lastTickAt : now;
    return parsed;
  } catch {
    return createInitialState(now);
  }
}

export function saveState(state, storage = typeof localStorage !== "undefined" ? localStorage : null) {
  if (!storage) return;
  try {
    storage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore quota/private-mode storage errors
  }
}

/**
 * Creates a reactive command-driven game store.
 */
export function createGameStore(initialState = loadState()) {
  let state = initialState;
  const listeners = new Set();
  let lastSavedAt = 0;

  function emit(event = { type: "update" }) {
    for (const fn of listeners) {
      fn(state, event);
    }
  }

  function persist(force = false, now = Date.now()) {
    if (force || now - lastSavedAt >= 3000) {
      saveState(state);
      lastSavedAt = now;
    }
  }

  function tick(now = Date.now()) {
    const rawDt = (now - state.lastTickAt) / 1000;
    if (rawDt <= 0) return { completedBuilds: [], questUnlocked: false };

    // Clamp offline catch-up to 24 hours
    const dt = Math.min(rawDt, 86400);
    state.lastTickAt = now;

    applyProduction(state, dt);

    const completedBuilds = [];
    while (state.buildQueue.length > 0 && state.buildQueue[0].finishesAt <= now) {
      const done = state.buildQueue.shift();
      state.buildings[done.buildingId].level = done.targetLevel;
      completedBuilds.push(done);
    }

    const questUnlocked = evaluateQuests(state);

    if (completedBuilds.length > 0 || questUnlocked) {
      persist(true, now);
      emit({ type: "milestone", completedBuilds, questUnlocked });
    } else {
      persist(false, now);
      emit({ type: "tick" });
    }

    return { completedBuilds, questUnlocked };
  }

  /**
   * Action/command dispatcher:
   * - { type: 'upgrade', building: 'farm' }
   * - { type: 'cancelUpgrade', index: 0 }
   * - { type: 'claimQuest', questId: 'q_timber_2' }
   * - { type: 'reset' }
   */
  function dispatch(action, now = Date.now()) {
    if (!action || !action.type) return { ok: false, error: "Invalid action" };

    // Bring simulation up to date before validating commands
    tick(now);

    if (action.type === "upgrade") {
      const buildingId = action.building;
      const def = BUILDING_DEFS[buildingId];
      if (!def) return { ok: false, error: "Unknown building" };

      if (state.buildQueue.length >= MAX_BUILD_QUEUE) {
        return { ok: false, error: `Build queue full (max ${MAX_BUILD_QUEUE})` };
      }

      const currentEffective = getEffectiveLevel(state, buildingId);
      const targetLevel = currentEffective + 1;
      if (targetLevel > def.maxLevel) {
        return { ok: false, error: "Already at maximum level" };
      }

      const cost = getUpgradeCost(state, buildingId, targetLevel);
      if (!canAfford(state.resources, cost)) {
        return { ok: false, error: "Not enough resources" };
      }

      const pop = getPopulationStats(state);
      if (cost.pop > pop.free) {
        return { ok: false, error: "Not enough population — upgrade Farm" };
      }

      state.resources.wood -= cost.wood;
      state.resources.stone -= cost.stone;
      state.resources.silver -= cost.silver;

      const lastFinish =
        state.buildQueue.length > 0
          ? state.buildQueue[state.buildQueue.length - 1].finishesAt
          : now;
      const startedAt = Math.max(now, lastFinish);
      const finishesAt = startedAt + cost.durationSec * 1000;

      const entry = {
        buildingId,
        targetLevel,
        startedAt,
        finishesAt,
        durationSec: cost.durationSec,
        cost,
      };
      state.buildQueue.push(entry);

      persist(true, now);
      emit({ type: "action", action, entry });
      return { ok: true, entry };
    }

    if (action.type === "cancelUpgrade") {
      const idx = action.index;
      if (idx < 0 || idx >= state.buildQueue.length) {
        return { ok: false, error: "Invalid queue index" };
      }
      const [removed] = state.buildQueue.splice(idx, 1);
      const cap = getStorageCap(state);
      // Refund 80% of resources
      state.resources.wood = Math.min(cap, state.resources.wood + Math.round(removed.cost.wood * 0.8));
      state.resources.stone = Math.min(cap, state.resources.stone + Math.round(removed.cost.stone * 0.8));
      state.resources.silver = Math.min(cap, state.resources.silver + Math.round(removed.cost.silver * 0.8));

      // Reschedule remaining queued items sequentially
      let cursor = now;
      for (const item of state.buildQueue) {
        if (item.startedAt > cursor) {
          item.startedAt = cursor;
          item.finishesAt = cursor + item.durationSec * 1000;
        }
        cursor = item.finishesAt;
      }

      persist(true, now);
      emit({ type: "action", action, removed });
      return { ok: true, removed };
    }

    if (action.type === "claimQuest") {
      const def = QUEST_DEFS.find((q) => q.id === action.questId);
      if (!def) return { ok: false, error: "Unknown quest" };
      const qState = state.quests[def.id];
      if (!qState || !qState.completed || qState.claimed) {
        return { ok: false, error: "Quest is not ready to claim" };
      }
      qState.claimed = true;
      const cap = getStorageCap(state);
      state.resources.wood = Math.min(cap, state.resources.wood + def.reward.wood);
      state.resources.stone = Math.min(cap, state.resources.stone + def.reward.stone);
      state.resources.silver = Math.min(cap, state.resources.silver + def.reward.silver);

      persist(true, now);
      emit({ type: "action", action, quest: def });
      return { ok: true, reward: def.reward };
    }

    if (action.type === "reset") {
      state = createInitialState(now);
      persist(true, now);
      emit({ type: "reset" });
      return { ok: true };
    }

    return { ok: false, error: `Unhandled action: ${action.type}` };
  }

  function subscribe(fn) {
    listeners.add(fn);
    return () => listeners.delete(fn);
  }

  return {
    getState: () => state,
    dispatch,
    tick,
    subscribe,
    serialize: () => JSON.stringify(state),
    reset: () => dispatch({ type: "reset" }),
  };
}
