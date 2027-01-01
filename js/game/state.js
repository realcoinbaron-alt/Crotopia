import { createInitialWondersState, donateToWonder, tickWonders, migrateWonders, checkWonderUnlock } from "./wonders.js";
/**
 * Pure, serializable, versioned game state and action/command dispatcher.
 * Zero Three.js or DOM dependencies — runs unchanged in Node & browser.
 */

import { BUILDING_DEFS, BUILDING_ORDER } from "./data/buildings.js";
import { resolveSpyMission, SPY_RULES } from "./espionage.js";
import { createInitialTrainingState, ensureTrainingState, getCurrentTrainingStage, TRAINING_OUTPOST_ID, TRAINING_STAGES } from "./training.js";
import { createInitialBoostersState, ensureBoostersState, grantBooster, activateBooster, syncBoostersToCities, BOOSTER_DEFS } from "./boosters.js";
import { createInitialStoriesState, ensureStoriesState, tickStoryEvents } from "./stories.js";
import { landmarkTravelSec, landmarkDefenseMods, ensureLandmarks, tickLandmarks, startLandmark, upgradeLandmark, demolishLandmark, holdFestival, landmarkLevel, bestLandmarkLevel } from "./landmarks.js";
import { LANDMARK_DEFS } from "./data/landmarks.js";
import { UNIT_DEFS, createEmptyUnits } from "./data/units.js";
import { RESEARCH_DEFS } from "./data/research.js";
import { GOD_DEFS, MYTH_UNIT_DEFS, findSpell } from "./data/gods.js";
import { nextRandom, randomInt } from "./rng.js";
import { createInitialWorld, findNearestEmptySpot, migrateIslandLayout } from "./world.js";
import { DEFAULT_WORLD_SEED, syncIslandTraits, islandMultiplier } from "./data/islands.js";
import { computeTravelSec, getLandUnitCount, getTransportCapacity, resolveBattle, tickAiCities } from "./combat.js";
import {
  applyProduction,
  canAfford,
  checkBuildingRequirements,
  getCaveCap,
  getEffectiveLevel,
  getPopulationStats,
  getRecruitCost,
  getRecruitTimeSec,
  getResearchPoints,
  getShipTimeSec,
  getStorageCap,
  getUpgradeCost,
  resolveCity,
} from "./production.js";
import { QUEST_DEFS, evaluateQuests } from "./quests.js";
import { VILLAGE_MAX_LEVEL, VILLAGE_UNLOCK_CONFIG, getVillageLevelDef, getVillageUpgradeCost, getVillageClaimCost, getVillageUnlockCost, getVillageTradeRatio, REMOTE_VILLAGE_DELIVERY } from "./data/villages.js";
import { REPUTATION_FROM_KILLS } from "./data/reputation.js";

export const STORAGE_KEY = "crotopia_state";
export const LEGACY_STORAGE_KEY = "grepolis_polis_state_v1";
export const STATE_VERSION = 22;
export const MAX_BUILD_QUEUE = 2;
export const MAX_RECRUIT_QUEUE = 4;

export function createCityState(id = "city_1", name = "Crotopia", coords = { islandId: "isl_delos", x: -1.5, z: 1.2 }) {
  const buildings = {};
  for (const bId of BUILDING_ORDER) {
    buildings[bId] = { level: BUILDING_DEFS[bId].startLevel };
  }
  const units = createEmptyUnits();
  // Start with a small town guard of 3 Hoplites
  units.hoplite = 3;

  return {
    id,
    name,
    islandId: coords.islandId,
    x: coords.x,
    z: coords.z,
    resources: {
      wood: 260,
      stone: 240,
      silver: 220,
    },
    buildings,
    buildQueue: [],
    units,
    recruitQueue: [],
    navalQueue: [],
    caveSilver: 0,
    researched: {},
    researchQueue: [],
    god: null,
    favor: 0,
    activeBuffs: {},
    landmarks: [null, null],
    landmarkCooldownUntil: 0,
    festivalReadyAt: 0,
  };
}


export function createInitialSocial(now = Date.now()) {
  return {
    playerAllianceId: null,
    alliances: {
      al_delian: { id: "al_delian", name: "Delian League", tag: "DEL", members: ["Pericles (AI)", "Pittacus (AI)"], points: 1400 },
      al_spartan: { id: "al_spartan", name: "Spartan Hegemony", tag: "SPA", members: ["Leonidas (AI)", "Epaminondas (AI)"], points: 1010 },
      al_aegean: { id: "al_aegean", name: "Aegean Merchants", tag: "AEG", members: ["Periander (AI)", "Diagoras (AI)"], points: 1620 },
    },
    allianceChat: [
      { from: "Herald", text: "Welcome to the Aegean! Join an alliance or found your own.", at: now },
    ],
    messages: [
      { id: "msg_welcome", from: "Oracle of Delos", to: "Archon", text: "May the Olympians favor Crotopia. Build a Marketplace to trade across the islands!", at: now },
    ],
  };
}

export function createInitialState(now = Date.now(), seed = 133742, worldSeed = DEFAULT_WORLD_SEED) {
  const quests = {};
  for (const q of QUEST_DEFS) {
    quests[q.id] = { completed: false, claimed: false };
  }

  const world = createInitialWorld(now, worldSeed);
  const starterSpot = world.colonySpots.find((s) => s.islandId === "isl_delos" && s.slotIndex === 0) || world.colonySpots[0];
  const primary = createCityState("city_1", "Crotopia", {
    islandId: starterSpot?.islandId || "isl_delos",
    x: starterSpot?.x ?? -1.5,
    z: starterSpot?.z ?? 1.2,
    spotId: starterSpot?.id || null,
  });
  primary.spotId = starterSpot?.id || null;
  const initState = {
    version: STATE_VERSION,
    rngSeed: seed >>> 0,
    playerName: "Archon",
    reputation: 0,
    unlockedVillages: {},
    takenOverVillages: {},
    startingChoiceAvailable: true,
    training: createInitialTrainingState(),
    boosters: createInitialBoostersState(),
    stories: createInitialStoriesState(),
    activeCityId: primary.id,
    cities: {
      [primary.id]: primary,
    },
    createdAt: now,
    lastTickAt: now,
    quests,
    stats: { demandedCount: 0, raidedCount: 0, reportsRead: 0, spellsCast: 0, aiAttacksSent: 0, attackFightPoints: 0, defenseFightPoints: 0 },
    world,
    movements: [],
    stationedSupport: [],
    reports: [],
    wonders: createInitialWondersState(now),
    social: createInitialSocial(now),
  };
  syncIslandTraits(initState);
  tickStoryEvents(initState, now);
  syncBoostersToCities(initState);
  return initState;
}

/**
 * Pure schema migration function. Upgrades v1 (flat city) or partial saves to STATE_VERSION.
 */
export function migrate(raw, now = Date.now()) {
  if (!raw || typeof raw !== "object") {
    return createInitialState(now);
  }

  let data = raw;
  const oldVersion = Number(raw.version) || 1;

  // v1 -> v2: wrap flat city fields into state.cities.city_1 + add units & recruitQueue + rngSeed
  if (!data.version || data.version < 2) {
    const base = createInitialState(now);
    const city = base.cities.city_1;
    if (data.cityName) city.name = data.cityName;
    if (data.resources) {
      city.resources = {
        wood: Number(data.resources.wood) || 0,
        stone: Number(data.resources.stone) || 0,
        silver: Number(data.resources.silver) || 0,
      };
    }
    if (data.buildings) {
      for (const bId of BUILDING_ORDER) {
        if (data.buildings[bId] && typeof data.buildings[bId].level === "number") {
          city.buildings[bId] = { level: data.buildings[bId].level };
        }
      }
      // Ensure Barracks is at least level 1 if unbuilt in old v1 save? Keep player's level cleanly.
    }
    if (Array.isArray(data.buildQueue)) {
      city.buildQueue = data.buildQueue;
    }
    if (data.quests && typeof data.quests === "object") {
      for (const q of QUEST_DEFS) {
        if (data.quests[q.id]) base.quests[q.id] = data.quests[q.id];
      }
    }
    if (typeof data.createdAt === "number") base.createdAt = data.createdAt;
    if (typeof data.lastTickAt === "number") base.lastTickAt = data.lastTickAt;
    data = base;
  }

  // Ensure all required fields & new data-table entries exist on every city
  if (!data.cities || Object.keys(data.cities).length === 0) {
    return createInitialState(now);
  }
  if (!data.activeCityId || !data.cities[data.activeCityId]) {
    data.activeCityId = Object.keys(data.cities)[0];
  }
  if (typeof data.rngSeed !== "number") data.rngSeed = 133742;
  data.reputation = Math.max(0, Number(data.reputation) || 0);
  ensureTrainingState(data);
  ensureBoostersState(data);
  ensureStoriesState(data);
  syncBoostersToCities(data);

  if (typeof data.lastTickAt !== "number") data.lastTickAt = now;

  for (const city of Object.values(data.cities)) {
    city.buildings = city.buildings || {};
    for (const bId of BUILDING_ORDER) {
      if (!city.buildings[bId]) {
        city.buildings[bId] = { level: BUILDING_DEFS[bId].startLevel };
      }
    }
    ensureLandmarks(city);
    city.buildQueue = Array.isArray(city.buildQueue) ? city.buildQueue : [];
    city.units = { ...createEmptyUnits(), ...(city.units || {}) };
    city.recruitQueue = Array.isArray(city.recruitQueue) ? city.recruitQueue : [];
    city.navalQueue = Array.isArray(city.navalQueue) ? city.navalQueue : [];
    city.caveSilver = Number(city.caveSilver) || 0;
    city.researched = city.researched && typeof city.researched === "object" ? city.researched : {};
    city.researchQueue = Array.isArray(city.researchQueue) ? city.researchQueue : [];
    city.god = city.god && GOD_DEFS[city.god] ? city.god : null;
    city.favor = Number(city.favor) || 0;
    city.activeBuffs = city.activeBuffs && typeof city.activeBuffs === "object" ? city.activeBuffs : {};
  }

  data.quests = data.quests || {};
  for (const q of QUEST_DEFS) {
    if (!data.quests[q.id]) {
      data.quests[q.id] = { completed: false, claimed: false };
    }
  }

  data.unlockedVillages = data.unlockedVillages && typeof data.unlockedVillages === "object" ? data.unlockedVillages : {};
  if (!data.world || !Array.isArray(data.world.islands)) {
    data.world = createInitialWorld(now);
  } else {
    const freshWorld = createInitialWorld(now);
    const oldVillagesById = new Map((data.world.villages || []).map((v) => [v.id, v]));
    const oldOwnedIds = new Set((data.world.villages || []).filter((v) => v.owner === "self").map((v) => v.id));

    if (oldVersion < 20) {
      // v20 world rework: larger islands, 6 inland villages per island with unique trades, 12 coastal city spots
      data.world.islands = freshWorld.islands;
      data.world.villages = freshWorld.villages.map((fv) => {
        const prev = oldVillagesById.get(fv.id);
        if (prev) {
          if (prev.owner === "self") data.unlockedVillages[fv.id] = true;
          return {
            ...fv,
            level: Math.max(1, Math.min(VILLAGE_MAX_LEVEL, Math.floor(Number(prev.level) || 1))),
            mood: Math.max(0, Math.min(100, Number(prev.mood) ?? fv.mood)),
            cooldownUntil: prev.cooldownUntil || 0,
            owner: prev.owner === "self" ? "self" : (prev.owner ?? fv.owner),
            defenders: prev.owner === "self" ? 0 : (prev.defenders ?? fv.defenders),
            upgrade: prev.upgrade || null,
          };
        }
        return fv;
      });
      data.world.villageSpots = [];
      // Reset colonySpots to the 12 coastal spots per island, keeping AI spots claimed
      data.world.colonySpots = freshWorld.colonySpots.map((sp) => ({
        ...sp,
        claimedBy: sp.claimedBy === "self" ? null : sp.claimedBy,
      }));
      // Re-position AI cities onto their new coastal spots
      data.world.aiCities = data.world.aiCities || {};
      for (const [aid, fai] of Object.entries(freshWorld.aiCities)) {
        if (data.world.aiCities[aid]) {
          data.world.aiCities[aid].x = fai.x;
          data.world.aiCities[aid].z = fai.z;
          data.world.aiCities[aid].spotId = fai.spotId;
        } else if (aid === TRAINING_OUTPOST_ID || oldVersion < 11) {
          data.world.aiCities[aid] = fai;
        }
      }
      // Migrate every existing player city to the nearest unclaimed coastal spot on its island
      for (const city of Object.values(data.cities)) {
        const islExists = data.world.islands.some((i) => i.id === city.islandId);
        const targetIsl = islExists ? city.islandId : "isl_delos";
        const spot = findNearestEmptySpot(data.world, targetIsl, city.x ?? 0, city.z ?? 0)
          || findNearestEmptySpot(data.world, null, city.x ?? 0, city.z ?? 0);
        if (spot) {
          spot.claimedBy = "self";
          city.islandId = spot.islandId;
          city.x = spot.x;
          city.z = spot.z;
          city.spotId = spot.id;
        }
      }
    } else {
      const haveIsl = new Set(data.world.islands.map((i) => i.id));
      for (const isl of freshWorld.islands) {
        if (!haveIsl.has(isl.id)) data.world.islands.push(isl);
      }
      const haveV = new Set((data.world.villages || []).map((v) => v.id));
      for (const v of freshWorld.villages) {
        if (!haveV.has(v.id)) data.world.villages.push(v);
      }
      const freshVMap = new Map(freshWorld.villages.map((v) => [v.id, v]));
      for (const v of data.world.villages || []) {
        if (!v.trade && freshVMap.has(v.id)) v.trade = { ...freshVMap.get(v.id).trade };
        if (v.owner === "self") data.unlockedVillages[v.id] = true;
      }
      const haveSp = new Set((data.world.colonySpots || []).map((s) => s.id));
      for (const sp of freshWorld.colonySpots) {
        if (!haveSp.has(sp.id)) data.world.colonySpots.push(sp);
      }
      data.world.aiCities = data.world.aiCities || {};
      if (!data.world.aiCities[TRAINING_OUTPOST_ID] && freshWorld.aiCities[TRAINING_OUTPOST_ID]) {
        data.world.aiCities[TRAINING_OUTPOST_ID] = freshWorld.aiCities[TRAINING_OUTPOST_ID];
      }
    }
    for (const id of oldOwnedIds) data.unlockedVillages[id] = true;
  }
  const freshOwners = new Map(createInitialWorld(now).villages.map((v) => [v.id, v]));
  for (const v of data.world.villages || []) {
    if (v.owner === undefined) {
      const fresh = freshOwners.get(v.id);
      v.owner = fresh ? fresh.owner : "self";
      if (v.defenders === undefined) v.defenders = fresh ? fresh.defenders : 0;
    }
    v.defenders = Math.max(0, Math.floor(Number(v.defenders) || 0));
    v.level = Math.max(1, Math.min(VILLAGE_MAX_LEVEL, Math.floor(Number(v.level) || 1)));
    v.mood = Math.max(0, Math.min(100, Number(v.mood) || 0));
    if (v.upgrade && typeof v.upgrade === "object" && typeof v.upgrade.arrivesAt === "number") {
      v.upgrade.targetLevel = Math.max(v.level + 1, Math.min(VILLAGE_MAX_LEVEL, Math.floor(Number(v.upgrade.targetLevel) || v.level + 1)));
    } else {
      v.upgrade = null;
    }
  }
  for (const city of Object.values(data.cities)) {
    for (const [bId, bDef] of Object.entries(BUILDING_DEFS)) {
      if (!city.buildings[bId]) city.buildings[bId] = { level: bDef.startLevel };
      city.buildings[bId].level = Math.max(0, Math.min(bDef.maxLevel, Math.floor(Number(city.buildings[bId].level) || 0)));
    }
    if (!city.islandId) {
      city.islandId = "isl_delos";
      city.x = -1.5;
      city.z = 1.2;
    }
  }
  if (!Array.isArray(data.movements)) data.movements = [];
  if (!data.takenOverVillages || typeof data.takenOverVillages !== "object" || Array.isArray(data.takenOverVillages)) {
    data.takenOverVillages = {};
  }
  if (oldVersion < 21) {
    // Preserve all previously controlled villages.
    for (const v of data.world?.villages || []) {
      if (data.unlockedVillages[v.id] || v.owner === "self") {
        data.unlockedVillages[v.id] = true;
        if (!Object.values(data.cities || {}).some((c) => c.islandId === v.islandId)) {
          data.takenOverVillages[v.id] = true;
        }
      }
    }
  }
  if (!Array.isArray(data.stationedSupport)) data.stationedSupport = [];
  if (!Array.isArray(data.reports)) data.reports = [];
  if (!data.stats || typeof data.stats !== "object") data.stats = { demandedCount: 0, raidedCount: 0, reportsRead: 0, spellsCast: 0, aiAttacksSent: 0 };
  if (!data.social || !data.social.alliances) data.social = createInitialSocial(now);
  if (data.world && (oldVersion < 22 || data.world.layoutVersion !== 22)) {
    migrateIslandLayout(data, now);
  }
  syncIslandTraits(data);
  migrateWonders(data, now, oldVersion);
  data.version = STATE_VERSION;
  return data;
}

export function getActiveCity(state) {
  return resolveCity(state);
}

export function loadState(storage = typeof localStorage !== "undefined" ? localStorage : null) {
  const now = Date.now();
  if (!storage) return createInitialState(now);
  try {
    let rawStr = storage.getItem(STORAGE_KEY);
    let migratedFromLegacy = false;
    if (!rawStr) {
      rawStr = storage.getItem(LEGACY_STORAGE_KEY);
      migratedFromLegacy = Boolean(rawStr);
    }
    if (!rawStr) return createInitialState(now);
    const state = migrate(JSON.parse(rawStr), now);
    if (migratedFromLegacy || JSON.parse(rawStr).version !== STATE_VERSION) {
      storage.setItem(STORAGE_KEY, JSON.stringify(state));
    }
    return state;
  } catch {
    return createInitialState(now);
  }
}

export function saveState(state, storage = typeof localStorage !== "undefined" ? localStorage : null) {
  if (!storage) return;
  try {
    storage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore quota/private-mode errors
  }
}

/**
 * Pure timestamp-based simulation step for all cities.
 * Handles offline catch-up for resource production, building queues, and recruitment queues.
 */
export function tickState(state, now = Date.now(), options = {}) {
  const rawDt = (now - state.lastTickAt) / 1000;
  if (rawDt <= 0) {
    return { completedBuilds: [], trainedUnits: [], completedResearch: [], newReports: [], questUnlocked: false };
  }

  const dt = Math.min(rawDt, 86400);
  state.lastTickAt = now;

  const completedBuilds = [];
  const trainedUnits = [];
  const completedResearch = [];
  const newReports = [];

  syncIslandTraits(state);
  syncBoostersToCities(state);
  tickStoryEvents(state, now);
  const monumentBonus = bestLandmarkLevel(state, "monument") * LANDMARK_DEFS.monument.effects.allianceProductionPerLevel + (Number(options.allianceMonumentBonus) || 0);
  for (const city of Object.values(state.cities)) {
    city.monumentBonus = monumentBonus;
    applyProduction(city, dt, now);

    // Process research queue
    while (city.researchQueue.length > 0 && city.researchQueue[0].finishesAt <= now) {
      const done = city.researchQueue.shift();
      city.researched[done.techId] = true;
      completedResearch.push({ cityId: city.id, ...done });
    }

    for (const done of tickLandmarks(city, now)) completedBuilds.push({ cityId: city.id, buildingId: "landmark:" + done.landmarkId, targetLevel: done.level, landmark: true });

    // Process build queue
    while (city.buildQueue.length > 0 && city.buildQueue[0].finishesAt <= now) {
      const done = city.buildQueue.shift();
      city.buildings[done.buildingId].level = done.targetLevel;
      completedBuilds.push({ cityId: city.id, ...done });
    }

    // Process land & naval queues (timestamp-driven, unit-by-unit catch-up)
    for (const queue of [city.recruitQueue, city.navalQueue]) {
      while (queue.length > 0) {
        const order = queue[0];
        const unitMs = order.unitTimeSec * 1000;
        let spawned = 0;
        while (order.remaining > 0 && order.nextUnitAt <= now) {
          city.units[order.unitId] = (city.units[order.unitId] || 0) + 1;
          order.remaining -= 1;
          spawned += 1;
          order.nextUnitAt += unitMs;
        }
        if (spawned > 0) {
          trainedUnits.push({ cityId: city.id, unitId: order.unitId, count: spawned });
        }
        if (order.remaining <= 0) queue.shift();
        else break;
      }
    }
  }

  // Recover farming village mood over real time; higher levels recover faster.
  // Finish timestamped village upgrades sent by the player.
  if (state.world?.villages) {
    for (const v of state.world.villages) {
      if (v.upgrade && v.upgrade.arrivesAt <= now) {
        v.level = Math.min(VILLAGE_MAX_LEVEL, v.upgrade.targetLevel || v.level + 1);
        v.upgrade = null;
        state.stats = state.stats || {};
        state.stats.villageUpgrades = (state.stats.villageUpgrades || 0) + 1;
      }
      const moodRate = getVillageLevelDef(v.level).moodPerMin * (Object.values(state.cities).some((c) => c.researched?.diplomacy) ? 1.15 : 1) * (1 + bestLandmarkLevel(state, "theater") * LANDMARK_DEFS.theater.effects.moodRecoveryPerLevel);
      if (v.mood < 100) {
        v.mood = Math.min(100, v.mood + (moodRate / 60) * dt);
      }
    }
    evaluateQuests(state);
  }

  // Process timestamped troop movements (attacks, returns, AI raids)
  const remainingMovements = [];
  for (const mv of state.movements || []) {
    if (mv.visualOnly) {
      if (!mv.returning && mv.arrivesAt <= now) continue;
      remainingMovements.push(mv);
      continue;
    }
    if (!mv.returning && mv.arrivesAt <= now) {
      if (mv.kind === "villageDelivery") {
        const dest = state.cities[mv.fromCityId] || state.cities[state.activeCityId] || Object.values(state.cities)[0];
        if (dest) {
          const cap = getStorageCap(dest);
          for (const res of ["wood", "stone", "silver"]) {
            dest.resources[res] = Math.min(cap, (dest.resources[res] || 0) + (mv.resources?.[res] || 0));
          }
        }
        continue;
      }
      if (mv.kind === "spy") {
        const origin = state.cities[mv.fromCityId];
        const target = state.world?.aiCities?.[mv.targetId];
        if (origin && target) {
          const rep = resolveSpyMission(state, { spent: mv.silver, attackerName: origin.name, attackerCity: origin, target, targetName: target.name, targetOwner: target.owner || "AI", now });
          state.reports.unshift(rep);
          newReports.push(rep);
        }
        continue;
      }
      if (mv.kind === "storyMission") {
        const origin = state.cities[mv.fromCityId];
        if (origin) {
          for (const [u, c] of Object.entries(mv.units || {})) {
            if (c > 0) origin.units[u] = (origin.units[u] || 0) + c;
          }
        }
        grantBooster(state, mv.rewardBooster, 1);
        const stories = ensureStoriesState(state);
        stories.completedCount += 1;
        stories.events = stories.events.filter((e) => e.id !== mv.storyId);
        const bDef = BOOSTER_DEFS[mv.rewardBooster];
        const rep = {
          id: "rep_story_" + now + "_" + randomInt(state, 100, 999),
          at: now,
          read: false,
          attackerName: mv.fromName,
          defenderName: mv.toName,
          attackerWon: true,
          luckPct: 0,
          wallDamaged: 0,
          loot: { wood: 0, stone: 0, silver: 0 },
          note: "Story quest complete! Earned " + (bDef ? bDef.icon + " " + bDef.name : mv.rewardBooster) + ".",
        };
        state.reports.unshift(rep);
        newReports.push(rep);
        continue;
      }
      if (mv.kind === "training") {
        const origin = state.cities[mv.fromCityId];
        const stage = getCurrentTrainingStage(state);
        const outpost = state.world?.aiCities?.[TRAINING_OUTPOST_ID];
        if (origin && stage) {
          const defProxy = {
            id: TRAINING_OUTPOST_ID,
            name: "Bandit Hold — " + stage.title,
            wallLevel: stage.wallLevel || 0,
            units: { ...stage.garrison },
            resources: { wood: 0, stone: 0, silver: 0 },
          };
          const rep = resolveBattle(state, {
            attackerName: origin.name,
            attackerCity: origin,
            attackerUnits: mv.units,
            defender: defProxy,
            defenderName: "Bandit Hold (Stage " + stage.stage + ")",
            isSea: false,
            now,
          });
          rep.isTraining = true;
          rep.stage = stage.stage;
          rep.lesson = stage.lesson;
          if (rep.attackerWon) {
            const tr = ensureTrainingState(state);
            if (!tr.completed.includes(stage.stage)) tr.completed.push(stage.stage);
            tr.stage = Math.min(TRAINING_STAGES.length, Math.max(tr.stage, stage.stage));
            tr.lastLesson = stage.lesson;
            const cap = getStorageCap(origin);
            const rw = stage.reward || {};
            if (rw.wood) origin.resources.wood = Math.min(cap, origin.resources.wood + rw.wood);
            if (rw.stone) origin.resources.stone = Math.min(cap, origin.resources.stone + rw.stone);
            if (rw.silver) origin.resources.silver = Math.min(cap, origin.resources.silver + rw.silver);
            if (rw.units) {
              for (const [u, c] of Object.entries(rw.units)) origin.units[u] = (origin.units[u] || 0) + c;
            }
            if (rw.reputation) {
              const repGain = grantReputation(state, rw.reputation);
              rep.reputationGained = (rep.reputationGained || 0) + repGain;
            }
            rep.trainingReward = rw;
            const nextStage = getCurrentTrainingStage(state);
            if (outpost) {
              outpost.units = nextStage ? { ...nextStage.garrison } : {};
              outpost.wallLevel = nextStage ? nextStage.wallLevel : 0;
            }
          } else {
            ensureTrainingState(state).lastLesson = "Tip: " + stage.hint;
          }
          for (const [u, c] of Object.entries(rep.survivors || {})) {
            if (c > 0) origin.units[u] = (origin.units[u] || 0) + c;
          }
          state.reports.unshift(rep);
          newReports.push(rep);
        }
        continue;
      }
      if (mv.kind === "attack") {
        const origin = state.cities[mv.fromCityId];
        const target = state.world?.aiCities?.[mv.targetId];
        if (origin && target) {
          const rep = resolveBattle(state, {
            attackerName: origin.name,
            attackerCity: origin,
            attackerUnits: mv.units,
            defender: target,
            defenderName: target.name,
            isSea: mv.isSea,
            now,
          });
          awardBattleReputation(rep, state, null);
          state.reports.unshift(rep);
          if (state.reports.length > 30) state.reports.length = 30;
          newReports.push(rep);

          // Survivors march home with loot
          const hasSurvivors = Object.values(rep.survivors).some((c) => c > 0);
          if (hasSurvivors) {
            const travelMs = Math.max(5000, mv.arrivesAt - mv.departedAt);
            mv.returning = true;
            mv.units = rep.survivors;
            mv.loot = rep.loot;
            mv.returnsAt = now + travelMs;
            remainingMovements.push(mv);
          }
        }
      } else if (mv.kind === "foundCity") {
        const spot = state.world?.colonySpots?.find((s) => s.id === mv.spotId);
        if (spot && !spot.claimedBy) {
          const newId = `city_${Object.keys(state.cities).length + 1}_${now % 1000}`;
          const newCity = createCityState(newId, mv.cityName || spot.name, {
            islandId: spot.islandId,
            x: spot.x,
            z: spot.z,
          });
          state.cities[newId] = newCity;
          spot.claimedBy = newId;
          const rep = {
            id: `rep_found_${now}`,
            at: now,
            read: false,
            attackerName: mv.fromName,
            defenderName: newCity.name,
            attackerWon: true,
            navalBlocked: false,
            luckPct: 0,
            wallDamaged: 0,
            loot: { wood: 0, stone: 0, silver: 0 },
            note: `Founded new Polis: ${newCity.name}!`,
          };
          state.reports.unshift(rep);
          newReports.push(rep);
        }
      } else if (mv.kind === "conquest") {
        const origin = state.cities[mv.fromCityId];
        const target = state.world?.aiCities?.[mv.targetId];
        if (origin && target) {
          const rep = resolveBattle(state, {
            attackerName: origin.name,
            attackerCity: origin,
            attackerUnits: mv.units,
            defender: target,
            defenderName: target.name,
            isSea: mv.isSea,
            now,
          });
          awardBattleReputation(rep, state, null);
          if (rep.attackerWon) {
            const newId = `city_conq_${now % 10000}`;
            const conquered = createCityState(newId, target.name, {
              islandId: target.islandId,
              x: target.x,
              z: target.z,
            });
            conquered.buildings.wall.level = target.wallLevel || 1;
            conquered.resources = { ...target.resources };
            conquered.units = { ...conquered.units, ...rep.survivors };
            conquered.units.colony_ship = Math.max(0, (conquered.units.colony_ship || 1) - 1);
            state.cities[newId] = conquered;
            delete state.world.aiCities[target.id];
            rep.note = `Conquered ${target.name}! It now belongs to your empire.`;
          }
          state.reports.unshift(rep);
          newReports.push(rep);
        }
      } else if (mv.kind === "villageRaid") {
        const origin = state.cities[mv.fromCityId];
        const v = state.world?.villages?.find((x) => x.id === mv.villageId);
        if (origin && v) {
          // Light village militia defense scaled by level & low mood
          const militiaCount = Math.max(1, v.level + (v.mood < 50 ? 2 : 0));
          const stores = getVillageLevelDef(v.level).storage;
          const villageProxy = {
            name: v.name,
            wallLevel: 0,
            units: { swordsman: militiaCount },
            resources: {
              wood: stores,
              stone: stores,
              silver: Math.round(stores * 0.8),
            },
          };
          const rep = resolveBattle(state, {
            attackerName: origin.name,
            attackerCity: origin,
            attackerUnits: mv.units,
            defender: villageProxy,
            defenderName: v.name,
            isSea: false,
            now,
          });
          rep.isVillageRaid = true;
          rep.villageId = v.id;
          awardBattleReputation(rep, state, null);
          v.mood = Math.max(15, v.mood - 18);
          v.cooldownUntil = now + 25000;
          if (rep.attackerWon) v.defenders = 0;
          rep.villageDefendersCleared = Boolean(rep.attackerWon);
          state.reports.unshift(rep);
          if (state.reports.length > 30) state.reports.length = 30;
          newReports.push(rep);

          const hasSurvivors = Object.values(rep.survivors || {}).some((c) => c > 0);
          if (hasSurvivors) {
            const travelMs = Math.max(4000, mv.arrivesAt - mv.departedAt);
            mv.returning = true;
            mv.units = rep.survivors;
            mv.loot = rep.loot;
            mv.returnsAt = now + travelMs;
            remainingMovements.push(mv);
          }
        }
      } else if (mv.kind === "support") {
        state.stationedSupport.push({
          id: `sup_${now}_${randomInt(state, 100, 999)}`,
          fromCityId: mv.fromCityId,
          fromName: mv.fromName,
          targetId: mv.targetId,
          targetName: mv.toName,
          isSea: mv.isSea,
          units: { ...mv.units },
          stationedAt: now,
        });
        const rep = {
          id: `rep_sup_${now}_${randomInt(state, 10, 99)}`,
          at: now,
          read: false,
          attackerName: mv.fromName,
          defenderName: mv.toName,
          attackerWon: true,
          navalBlocked: false,
          luckPct: 0,
          wallDamaged: 0,
          loot: { wood: 0, stone: 0, silver: 0 },
          note: `Support troops arrived and stationed in ${mv.toName}.`,
        };
        state.reports.unshift(rep);
        newReports.push(rep);
      } else if (mv.kind === "aiAttack") {
        const defender = state.cities[mv.toCityId];
        const ai = state.world?.aiCities?.[mv.fromAiId];
        if (defender && ai) {
          const rep = resolveBattle(state, {
            attackerName: ai.name,
            attackerCity: null,
            attackerUnits: mv.units,
            defender,
            defenderName: defender.name,
            isSea: mv.isSea,
            now,
            defenderMods: landmarkDefenseMods(defender),
          });
          awardBattleReputation(rep, null, state);
          state.reports.unshift(rep);
          if (state.reports.length > 30) state.reports.length = 30;
          newReports.push(rep);
        }
      }
    } else if (mv.returning && mv.returnsAt <= now) {
      const origin = state.cities[mv.fromCityId];
      if (origin) {
        for (const [id, c] of Object.entries(mv.units || {})) {
          if (c > 0) origin.units[id] = (origin.units[id] || 0) + c;
        }
        if (mv.loot) {
          const cap = getStorageCap(origin);
          origin.resources.wood = Math.min(cap, origin.resources.wood + (mv.loot.wood || 0));
          origin.resources.stone = Math.min(cap, origin.resources.stone + (mv.loot.stone || 0));
          origin.resources.silver = Math.min(cap, origin.resources.silver + (mv.loot.silver || 0));
        }
      }
    } else {
      remainingMovements.push(mv);
    }
  }
  state.movements = remainingMovements;

  tickAiCities(state, now);
  syncIslandTraits(state);

  const wonderEvents = options.skipWonders ? [] : tickWonders(state, now, options);
  const questUnlocked = evaluateQuests(state);
  return { completedBuilds, trainedUnits, completedResearch, newReports, wonderEvents, questUnlocked };
}

/**
 * Pure action/command processor — usable on both client store and authoritative Node server.
 */

function unitPopulation(id) {
  return UNIT_DEFS[id]?.pop || MYTH_UNIT_DEFS[id]?.pop || 1;
}

function fallenPopulation(report, side) {
  const groups = side === "defender"
    ? [report.seaLossesDef, report.landLossesDef]
    : [report.seaLossesAtt, report.landLossesAtt];
  let pop = 0;
  for (const losses of groups) {
    for (const [id, count] of Object.entries(losses || {})) {
      pop += (Number(count) || 0) * unitPopulation(id);
    }
  }
  return pop;
}

function grantReputation(state, amount) {
  if (!state || !(amount > 0)) return 0;
  const before = Math.max(0, Number(state.reputation) || 0);
  const rhetoricMult = Object.values(state.cities).some((c) => c.researched?.rhetoric) ? 1.1 : 1;
  const monumentMult = rhetoricMult * (1 + bestLandmarkLevel(state, "monument") * LANDMARK_DEFS.monument.effects.reputationPerLevel);
  const gained = Math.round(amount * monumentMult * 10) / 10;
  state.reputation = Math.round((before + gained) * 10) / 10;
  return gained;
}

/**
 * Award reputation for enemy troops killed.
 * attackerState / defenderState are the player states that should receive the points.
 * Pass null when that side is not a player (AI).
 */
export function awardBattleReputation(report, attackerState, defenderState) {
  const ratio = REPUTATION_FROM_KILLS.reputationPerPopulation;
  const attackerGain = grantReputation(attackerState, fallenPopulation(report, "defender") * ratio);
  const defenderGain = grantReputation(defenderState, fallenPopulation(report, "attacker") * ratio);
  report.reputationAttacker = attackerGain;
  report.reputationDefender = defenderGain;
  report.reputationGained = attackerState ? attackerGain : defenderGain;
  return report;
}

function pushRouteVisual(state, now, spec) {
  state.movements = state.movements || [];
  state.movements.push({
    id: "mv_route_" + now + "_" + randomInt(state, 100, 999),
    visualOnly: true,
    units: {},
    departedAt: now,
    arrivesAt: now + (spec.durationSec || 6) * 1000,
    returning: false,
    ...spec,
  });
}

export function controlsVillage(state, village) {
  if (!village) return false;
  return Boolean(state?.unlockedVillages?.[village.id] || village.owner === "self");
}

export function countControlledVillages(state) {
  return (state.world?.villages || []).filter((v) => controlsVillage(state, v)).length;
}

export function countUnlockedVillagesOnIsland(state, islandId) {
  return (state.world?.villages || []).filter((v) => v.islandId === islandId && controlsVillage(state, v)).length;
}

export function villageUnlockCost(state, islandId) {
  return getVillageUnlockCost(countUnlockedVillagesOnIsland(state, islandId));
}

export function countTakenOverVillages(state) {
  return Object.values(state?.takenOverVillages || {}).filter(Boolean).length;
}

export function villageClaimCost(state) {
  return getVillageClaimCost(countTakenOverVillages(state));
}

/** Remote villages are served by the player's nearest city. */
export function getVillageDelivery(state, village, preferredCity = null) {
  const fallback = preferredCity || resolveCity(state);
  const cities = Object.values(state.cities || {});
  if (!village || !village.islandId || cities.some((c) => c.islandId === village.islandId)) {
    return { remote: false, city: fallback, distance: 0, travelSec: 0 };
  }
  let best = null;
  let distance = Infinity;
  for (const c of cities) {
    const d = Math.hypot((c.x || 0) - (village.x || 0), (c.z || 0) - (village.z || 0));
    if (d < distance) { best = c; distance = d; }
  }
  if (!best) return { remote: true, city: fallback, distance: 0, travelSec: REMOTE_VILLAGE_DELIVERY.baseSec };
  return {
    remote: true,
    city: best,
    distance,
    travelSec: Math.round((REMOTE_VILLAGE_DELIVERY.baseSec + distance * REMOTE_VILLAGE_DELIVERY.secPerDistance) / islandMultiplier(best, "naval")),
  };
}

function sendVillageDelivery(state, now, delivery, village, resources, purpose, durationSec = delivery.travelSec) {
  const city = delivery.city;
  const mv = {
    id: "mv_delivery_" + now + "_" + randomInt(state, 100, 999999),
    kind: "villageDelivery",
    purpose,
    fromCityId: city.id,
    fromName: village.name,
    villageId: village.id,
    toName: city.name,
    isSea: true,
    inbound: true,
    units: {},
    resources,
    departedAt: now,
    arrivesAt: now + durationSec * 1000,
    returning: false,
  };
  state.movements.push(mv);
  return mv;
}

export function canChooseStartingIsland(state) {
  if (!state?.startingChoiceAvailable) return false;
  const cities = Object.values(state.cities || {});
  if (cities.length !== 1) return false;
  const c = cities[0];
  if (Object.values(state.unlockedVillages || {}).some(Boolean)) return false;
  if ((state.movements || []).some((m) => !m.visualOnly)) return false;
  if ([c.buildQueue, c.recruitQueue, c.navalQueue, c.researchQueue].some((q) => q?.length)) return false;
  if ((state.stats?.villagesClaimed || 0) > 0) return false;
  if (Object.values(state.quests || {}).some((q) => q.completed || q.claimed)) return false;
  return true;
}

export function ownsCityOnIsland(state, islandId) {
  return Object.values(state.cities || {}).some((c) => c.islandId === islandId);
}

export function villageOwnerLabel(state, village) {
  if (!village) return "Locked";
  if (controlsVillage(state, village)) return "Unlocked";
  if (village.owner == null) return "Locked";
  const ai = state.world?.aiCities?.[village.owner];
  if (ai) return ai.name || ai.owner || "AI";
  if (String(village.owner).startsWith("player:")) return String(village.owner).slice(7);
  return "Another ruler";
}

export function canUpgradeVillage(state, village) {
  return controlsVillage(state, village) && Object.keys(state.cities || {}).length > 0;
}

export function applyAction(state, action, now = Date.now()) {
  syncIslandTraits(state);
  const result = applyActionInternal(state, action, now);
  syncIslandTraits(state);
  return result;
}

function applyActionInternal(state, action, now = Date.now()) {
  if (!action || !action.type) return { ok: false, error: "Invalid action" };

  tickState(state, now);
  const city = resolveCity(state, action.cityId);
  if (!city) return { ok: false, error: "Unknown city" };

  if (action.type === "upgrade") {
    const buildingId = action.building;
    const def = BUILDING_DEFS[buildingId];
    if (!def) return { ok: false, error: "Unknown building" };

    const req = checkBuildingRequirements(city, buildingId);
    if (!req.met) {
      const msg = req.missing.map((m) => `${m.name} Lv.${m.need}`).join(", ");
      return { ok: false, error: `Requires ${msg}` };
    }

    if (city.buildQueue.length >= MAX_BUILD_QUEUE) {
      return { ok: false, error: `Build queue full (max ${MAX_BUILD_QUEUE})` };
    }

    const currentEffective = getEffectiveLevel(city, buildingId);
    const targetLevel = currentEffective + 1;
    if (targetLevel > def.maxLevel) {
      return { ok: false, error: "Already at maximum level" };
    }

    const cost = getUpgradeCost(city, buildingId, targetLevel);
    if (!canAfford(city.resources, cost)) {
      return { ok: false, error: "Not enough resources" };
    }

    const pop = getPopulationStats(city, state);
    if (cost.pop > pop.free) {
      return { ok: false, error: "Not enough population — upgrade Farm" };
    }

    city.resources.wood -= cost.wood;
    city.resources.stone -= cost.stone;
    city.resources.silver -= cost.silver;

    const lastFinish =
      city.buildQueue.length > 0
        ? city.buildQueue[city.buildQueue.length - 1].finishesAt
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
    city.buildQueue.push(entry);
    return { ok: true, entry };
  }

  if (action.type === "cancelUpgrade") {
    const idx = action.index;
    if (idx < 0 || idx >= city.buildQueue.length) {
      return { ok: false, error: "Invalid queue index" };
    }
    const [removed] = city.buildQueue.splice(idx, 1);
    const cap = getStorageCap(city);
    city.resources.wood = Math.min(cap, city.resources.wood + Math.round(removed.cost.wood * 0.8));
    city.resources.stone = Math.min(cap, city.resources.stone + Math.round(removed.cost.stone * 0.8));
    city.resources.silver = Math.min(cap, city.resources.silver + Math.round(removed.cost.silver * 0.8));

    let cursor = now;
    for (const item of city.buildQueue) {
      if (item.startedAt > cursor) {
        item.startedAt = cursor;
        item.finishesAt = cursor + item.durationSec * 1000;
      }
      cursor = item.finishesAt;
    }
    return { ok: true, removed };
  }

  if (action.type === "recruit") {
    const unitId = action.unit;
    const count = Math.floor(Number(action.count) || 1);
    const def = UNIT_DEFS[unitId];
    if (!def || def.category !== "land") {
      return { ok: false, error: "Unknown land unit" };
    }
    if (count < 1 || count > 50) {
      return { ok: false, error: "Invalid recruit count" };
    }
    const barracksLvl = city.buildings.barracks?.level ?? 0;
    if (barracksLvl < def.minBarracks) {
      return { ok: false, error: `Requires Barracks Lv. ${def.minBarracks}` };
    }
    if (city.recruitQueue.length >= MAX_RECRUIT_QUEUE) {
      return { ok: false, error: `Barracks queue full (max ${MAX_RECRUIT_QUEUE})` };
    }

    const totalCost = getRecruitCost(unitId, count);
    if (!canAfford(city.resources, totalCost)) {
      return { ok: false, error: "Not enough resources" };
    }
    const pop = getPopulationStats(city, state);
    if (totalCost.pop > pop.free) {
      return { ok: false, error: "Not enough free population — upgrade Farm" };
    }

    city.resources.wood -= totalCost.wood;
    city.resources.stone -= totalCost.stone;
    city.resources.silver -= totalCost.silver;

    const unitTimeSec = Math.max(1, Math.round(getRecruitTimeSec(city, unitId, now) * (city.researched?.conscription ? 0.88 : 1) / (1 + landmarkLevel(city, "war_college") * LANDMARK_DEFS.war_college.effects.trainSpeedPerLevel)));
    const lastFinish =
      city.recruitQueue.length > 0
        ? city.recruitQueue[city.recruitQueue.length - 1].finishesAt
        : now;
    const startedAt = Math.max(now, lastFinish);
    const nextUnitAt = startedAt + unitTimeSec * 1000;
    const finishesAt = startedAt + unitTimeSec * count * 1000;

    const order = {
      unitId,
      totalCount: count,
      remaining: count,
      unitTimeSec,
      startedAt,
      nextUnitAt,
      finishesAt,
      unitCost: def.cost,
    };
    city.recruitQueue.push(order);
    return { ok: true, order };
  }

  if (action.type === "cancelRecruit") {
    const idx = action.index;
    if (idx < 0 || idx >= city.recruitQueue.length) {
      return { ok: false, error: "Invalid recruit queue index" };
    }
    const [removed] = city.recruitQueue.splice(idx, 1);
    const cap = getStorageCap(city);
    const rem = removed.remaining;
    city.resources.wood = Math.min(cap, city.resources.wood + Math.round(removed.unitCost.wood * rem * 0.8));
    city.resources.stone = Math.min(cap, city.resources.stone + Math.round(removed.unitCost.stone * rem * 0.8));
    city.resources.silver = Math.min(cap, city.resources.silver + Math.round(removed.unitCost.silver * rem * 0.8));

    let cursor = now;
    for (const item of city.recruitQueue) {
      if (item.startedAt > cursor) {
        item.startedAt = cursor;
        item.nextUnitAt = cursor + item.unitTimeSec * 1000;
        item.finishesAt = cursor + item.unitTimeSec * item.remaining * 1000;
      }
      cursor = item.finishesAt;
    }
    return { ok: true, removed };
  }

  if (action.type === "buildShip") {
    const unitId = action.unit;
    const count = Math.floor(Number(action.count) || 1);
    const def = UNIT_DEFS[unitId];
    if (!def || def.category !== "naval") {
      return { ok: false, error: "Unknown naval vessel" };
    }
    if (count < 1 || count > 25) {
      return { ok: false, error: "Invalid ship count" };
    }
    const harborLvl = city.buildings.harbor?.level ?? 0;
    if (harborLvl < def.minHarbor) {
      return { ok: false, error: `Requires Harbor Lv. ${def.minHarbor}` };
    }
    if (city.navalQueue.length >= MAX_RECRUIT_QUEUE) {
      return { ok: false, error: `Harbor queue full (max ${MAX_RECRUIT_QUEUE})` };
    }
    const totalCost = getRecruitCost(unitId, count);
    if (!canAfford(city.resources, totalCost)) {
      return { ok: false, error: "Not enough resources" };
    }
    const pop = getPopulationStats(city, state);
    if (totalCost.pop > pop.free) {
      return { ok: false, error: "Not enough free population — upgrade Farm" };
    }
    city.resources.wood -= totalCost.wood;
    city.resources.stone -= totalCost.stone;
    city.resources.silver -= totalCost.silver;

    const unitTimeSec = Math.max(1, Math.round(getShipTimeSec(city, unitId, now) / (1 + landmarkLevel(city, "war_college") * LANDMARK_DEFS.war_college.effects.trainSpeedPerLevel)));
    const lastFinish =
      city.navalQueue.length > 0
        ? city.navalQueue[city.navalQueue.length - 1].finishesAt
        : now;
    const startedAt = Math.max(now, lastFinish);
    const nextUnitAt = startedAt + unitTimeSec * 1000;
    const finishesAt = startedAt + unitTimeSec * count * 1000;

    const order = {
      unitId,
      totalCount: count,
      remaining: count,
      unitTimeSec,
      startedAt,
      nextUnitAt,
      finishesAt,
      unitCost: def.cost,
    };
    city.navalQueue.push(order);
    return { ok: true, order };
  }

  if (action.type === "cancelShip") {
    const idx = action.index;
    if (idx < 0 || idx >= city.navalQueue.length) {
      return { ok: false, error: "Invalid naval queue index" };
    }
    const [removed] = city.navalQueue.splice(idx, 1);
    const cap = getStorageCap(city);
    const rem = removed.remaining;
    city.resources.wood = Math.min(cap, city.resources.wood + Math.round(removed.unitCost.wood * rem * 0.8));
    city.resources.stone = Math.min(cap, city.resources.stone + Math.round(removed.unitCost.stone * rem * 0.8));
    city.resources.silver = Math.min(cap, city.resources.silver + Math.round(removed.unitCost.silver * rem * 0.8));
    let cursor = now;
    for (const item of city.navalQueue) {
      if (item.startedAt > cursor) {
        item.startedAt = cursor;
        item.nextUnitAt = cursor + item.unitTimeSec * 1000;
        item.finishesAt = cursor + item.unitTimeSec * item.remaining * 1000;
      }
      cursor = item.finishesAt;
    }
    return { ok: true, removed };
  }

  if (action.type === "spy") {
    if ((city.buildings.cave?.level ?? 0) < 1) return { ok: false, error: "Build a Cave to train spies" };
    const silver = Math.floor(Number(action.silver) || 0);
    if (silver < SPY_RULES.minSilver) return { ok: false, error: `Spend at least ${SPY_RULES.minSilver} silver` };
    if ((city.caveSilver || 0) < silver) return { ok: false, error: "Not enough silver stored in the Cave" };
    const target = state.world?.aiCities?.[action.targetId];
    if (!target) return { ok: false, error: "Unknown target city" };
    city.caveSilver -= silver;
    const travelSec = Math.max(6, computeTravelSec(city, target, {}));
    state.movements.push({ id: `mv_spy_${now}_${randomInt(state, 100, 999)}`, kind: "spy", fromCityId: city.id, targetId: target.id, toName: target.name, fromName: city.name, units: {}, silver, startedAt: now, arrivesAt: now + travelSec * 1000, isSea: city.islandId !== target.islandId });
    return { ok: true, travelSec };
  }

  if (action.type === "storeCaveSilver") {
    const amount = Math.floor(Number(action.amount) || 0);
    const cap = getCaveCap(city);
    if (cap <= 0) return { ok: false, error: "Build a Cave first" };
    if (amount <= 0) return { ok: false, error: "Invalid silver amount" };
    if (city.resources.silver < amount) return { ok: false, error: "Not enough silver" };
    const space = cap === Infinity ? amount : Math.max(0, cap - city.caveSilver);
    if (space <= 0) return { ok: false, error: "Cave is full — upgrade Cave" };
    const stored = Math.min(amount, space);
    city.resources.silver -= stored;
    city.caveSilver += stored;
    return { ok: true, stored, total: city.caveSilver };
  }

  if (action.type === "research") {
    const techId = action.techId;
    const def = RESEARCH_DEFS[techId];
    if (!def) return { ok: false, error: "Unknown technology" };
    if (city.researched[techId]) return { ok: false, error: "Already researched" };
    if (city.researchQueue.some((q) => q.techId === techId)) {
      return { ok: false, error: "Already in research queue" };
    }
    const acadLvl = city.buildings.academy?.level ?? 0;
    if (acadLvl < def.minAcademy) {
      return { ok: false, error: `Requires Academy Lv. ${def.minAcademy}` };
    }
    const missingReq = (def.requires || []).find((r) => !city.researched[r] && !city.researchQueue.some((q) => q.techId === r));
    if (missingReq) return { ok: false, error: `Requires ${RESEARCH_DEFS[missingReq].name} first` };
    if (city.researchQueue.length >= 2) {
      return { ok: false, error: "Research queue full (max 2)" };
    }
    const rp = getResearchPoints(city);
    if (rp.free < def.rpCost) {
      return { ok: false, error: `Need ${def.rpCost} RP (upgrade Academy)` };
    }
    if (!canAfford(city.resources, def.cost)) {
      return { ok: false, error: "Not enough resources" };
    }
    city.resources.wood -= def.cost.wood;
    city.resources.stone -= def.cost.stone;
    city.resources.silver -= def.cost.silver;

    const lastFinish =
      city.researchQueue.length > 0
        ? city.researchQueue[city.researchQueue.length - 1].finishesAt
        : now;
    const startedAt = Math.max(now, lastFinish);
    const militaryTech = RESEARCH_DEFS[techId]?.branch === "military" || RESEARCH_DEFS[techId]?.branch === "naval";
    const researchMult =
      1 +
      landmarkLevel(city, "library") * LANDMARK_DEFS.library.effects.researchSpeedPerLevel +
      (militaryTech ? landmarkLevel(city, "war_college") * LANDMARK_DEFS.war_college.effects.militaryResearchPerLevel : 0);
    const researchSec = Math.max(3, Math.round(def.durationSec / researchMult));
    const finishesAt = startedAt + researchSec * 1000;
    const entry = { techId, startedAt, finishesAt, durationSec: researchSec };
    city.researchQueue.push(entry);
    return { ok: true, entry };
  }

  if (action.type === "chooseGod") {
    const godId = action.godId;
    if (!GOD_DEFS[godId]) return { ok: false, error: "Unknown god" };
    if ((city.buildings.temple?.level ?? 0) < 1) {
      return { ok: false, error: "Build a Temple first" };
    }
    if (city.god && city.god !== godId) {
      if ((city.godSwitchReadyAt || 0) > now) {
        const mins = Math.ceil((city.godSwitchReadyAt - now) / 60000);
        return { ok: false, error: `The gods are angered: you can switch again in ${mins} min` };
      }
      if (!action.confirm) return { ok: false, needsConfirm: true, error: "Switching patron god loses all favor and locks switching for 12 hours" };
      city.god = godId;
      city.favor = 0;
      city.godSwitchReadyAt = now + 12 * 3600 * 1000;
      return { ok: true, god: GOD_DEFS[godId], switched: true };
    }
    if (city.god !== godId) {
      city.god = godId;
      city.favor = 50; // Welcome blessing for choosing a patron god
    }
    return { ok: true, god: GOD_DEFS[godId] };
  }

  if (action.type === "castSpell") {
    const found = findSpell(action.spellId);
    if (!found) return { ok: false, error: "Unknown spell" };
    if (city.god !== found.god.id) {
      return { ok: false, error: `Must worship ${found.god.name}` };
    }
    const sp = found.spell;
    const spellCost = Math.max(1, Math.round(sp.favorCost * (1 - landmarkLevel(city, "oracle") * LANDMARK_DEFS.oracle.effects.spellDiscountPerLevel)));
    if ((city.favor || 0) < spellCost) {
      return { ok: false, error: `Need ${spellCost} Favor` };
    }
    city.favor -= spellCost;
    const cap = getStorageCap(city);
    const eff = sp.effect;
    if (eff.kind === "grantRes") {
      city.resources.wood = Math.min(cap, city.resources.wood + eff.wood);
      city.resources.stone = Math.min(cap, city.resources.stone + eff.stone);
      city.resources.silver = Math.min(cap, city.resources.silver + eff.silver);
    } else if (eff.kind === "grantUnit") {
      city.units[eff.unit] = (city.units[eff.unit] || 0) + eff.count;
    } else if (eff.kind === "randomTroops") {
      const pool = ["swordsman", "slinger", "archer", "hoplite"];
      for (let i = 0; i < eff.count; i++) {
        const pick = pool[randomInt(state, 0, pool.length - 1)];
        city.units[pick] = (city.units[pick] || 0) + 1;
      }
    } else if (eff.kind === "helmShadow") {
      city.units.hoplite = (city.units.hoplite || 0) + 2;
      city.caveSilver = (city.caveSilver || 0) + 150;
    } else if (eff.kind === "buff") {
      city.activeBuffs[eff.buffId] = now + eff.durationSec * 1000;
    }
    state.stats = state.stats || {};
    state.stats.spellsCast = (state.stats.spellsCast || 0) + 1;
    evaluateQuests(state);
    return { ok: true, spell: sp };
  }

  if (action.type === "recruitMyth") {
    const unitId = action.unit;
    const def = MYTH_UNIT_DEFS[unitId];
    if (!def) return { ok: false, error: "Unknown mythical unit" };
    if (city.god !== def.god) {
      return { ok: false, error: `Requires worshipping ${GOD_DEFS[def.god].name}` };
    }
    if ((city.buildings.temple?.level ?? 0) < def.minTemple) {
      return { ok: false, error: `Requires Temple Lv. ${def.minTemple}` };
    }
    const mythFavorCost = Math.max(1, Math.round(def.favorCost * (1 - landmarkLevel(city, "oracle") * LANDMARK_DEFS.oracle.effects.spellDiscountPerLevel)));
    if ((city.favor || 0) < mythFavorCost) {
      return { ok: false, error: `Need ${mythFavorCost} Favor` };
    }
    if (!canAfford(city.resources, def.cost)) {
      return { ok: false, error: "Not enough resources" };
    }
    const pop = getPopulationStats(city, state);
    if (def.pop > pop.free) {
      return { ok: false, error: "Not enough free population" };
    }
    const queue = def.category === "naval" ? city.navalQueue : city.recruitQueue;
    if (queue.length >= MAX_RECRUIT_QUEUE) {
      return { ok: false, error: "Training queue full" };
    }
    city.favor -= mythFavorCost;
    city.resources.wood -= def.cost.wood;
    city.resources.stone -= def.cost.stone;
    city.resources.silver -= def.cost.silver;

    const unitTimeSec = def.trainTimeSec;
    const lastFinish = queue.length > 0 ? queue[queue.length - 1].finishesAt : now;
    const startedAt = Math.max(now, lastFinish);
    const order = {
      unitId,
      totalCount: 1,
      remaining: 1,
      unitTimeSec,
      startedAt,
      nextUnitAt: startedAt + unitTimeSec * 1000,
      finishesAt: startedAt + unitTimeSec * 1000,
      unitCost: def.cost,
    };
    queue.push(order);
    return { ok: true, order };
  }

  if (action.type === "villageDemand" || action.type === "villageLoot") {
    const v = state.world?.villages?.find((x) => x.id === action.villageId);
    if (!v) return { ok: false, error: "Unknown farming village" };
    if (v.cooldownUntil > now) {
      const wait = Math.ceil((v.cooldownUntil - now) / 1000);
      return { ok: false, error: `Village recovering (${wait}s)` };
    }
    if (!controlsVillage(state, v)) {
      return { ok: false, error: "You do not control this village. Unlock villages with resources on islands where you have a city, or use reputation on other islands." };
    }
    const isLoot = action.type === "villageLoot";
    if (isLoot && v.mood < 30) {
      return { ok: false, error: "Village mood too low to loot (wait for recovery)" };
    }
    const base = 35 * v.level * getVillageLevelDef(v.level).demandMult;
    const mult = isLoot ? 2.2 : 1;
    const gain = Math.round(base * mult);
    const delivery = getVillageDelivery(state, v, city);
    let movement = null;
    if (delivery.remote) {
      movement = sendVillageDelivery(state, now, delivery, v, { wood: gain, stone: gain, silver: Math.round(gain * 0.8) }, isLoot ? "loot" : "demand");
    } else {
      const cap = getStorageCap(city);
      city.resources.wood = Math.min(cap, city.resources.wood + gain);
      city.resources.stone = Math.min(cap, city.resources.stone + gain);
      city.resources.silver = Math.min(cap, city.resources.silver + Math.round(gain * 0.8));
    }
    v.cooldownUntil = now + (isLoot ? 35000 : 25000);
    if (isLoot) v.mood = Math.max(0, v.mood - 22);
    state.stats = state.stats || {};
    state.stats.demandedCount = (state.stats.demandedCount || 0) + 1;
    evaluateQuests(state);
    return movement ? { ok: true, gain, village: v, delayed: true, movement, travelSec: delivery.travelSec } : { ok: true, gain, village: v };
  }

  if (action.type === "raidVillage") {
    const v = state.world?.villages?.find((x) => x.id === action.villageId);
    if (!v) return { ok: false, error: "Unknown farming village" };
    const sent = {};
    let totalCount = 0;
    for (const [id, rawC] of Object.entries(action.units || {})) {
      const c = Math.floor(Number(rawC) || 0);
      if (c <= 0) continue;
      if (UNIT_DEFS[id]?.category !== "land") continue;
      if ((city.units[id] || 0) < c) return { ok: false, error: `Not enough ${UNIT_DEFS[id]?.name || id}` };
      sent[id] = c;
      totalCount += c;
    }
    if (totalCount <= 0) return { ok: false, error: "Select at least 1 land unit to raid" };
    for (const [id, c] of Object.entries(sent)) city.units[id] -= c;

    // Fast home-island raid travel time (6..14s) so the player watches troops march & return
    const travelSec = Math.max(6, Math.min(14, landmarkTravelSec(city, sent, computeTravelSec(city, v, sent, { kind: "village" }), v.islandId && v.islandId !== city.islandId)) * ((v.islandId && v.islandId !== city.islandId) && city.researched?.navigation ? 0.9 : 1) / ((v.islandId && v.islandId !== city.islandId) ? islandMultiplier(city, "naval") : 1));
    const mv = {
      id: `mv_vraid_${now}_${randomInt(state, 100, 999)}`,
      kind: "villageRaid",
      fromCityId: city.id,
      fromName: city.name,
      villageId: v.id,
      toName: v.name,
      isSea: false,
      units: sent,
      departedAt: now,
      arrivesAt: now + travelSec * 1000,
      returning: false,
    };
    state.movements.push(mv);
    state.stats = state.stats || {};
    state.stats.raidedCount = (state.stats.raidedCount || 0) + 1;
    evaluateQuests(state);
    return { ok: true, movement: mv, travelSec };
  }

  if (action.type === "villageUpgrade") {
    const v = state.world?.villages?.find((x) => x.id === action.villageId);
    if (!v) return { ok: false, error: "Unknown farming village" };
    if (!canUpgradeVillage(state, v)) {
      return { ok: false, error: "You can only upgrade a village you control" };
    }
    if (!controlsVillage(state, v)) {
      return { ok: false, error: "You can only upgrade a village you control" };
    }
    if (v.upgrade) return { ok: false, error: "Supplies are already on the way to this village" };
    const next = getVillageUpgradeCost(v.level);
    if (!next) return { ok: false, error: "Village is already at maximum level" };
    const delivery = getVillageDelivery(state, v, city);
    const payer = delivery.city;
    const durationSec = next.durationSec + delivery.travelSec;
    if (!canAfford(payer.resources, next.cost)) return { ok: false, error: "Not enough resources to send" };
    payer.resources.wood -= next.cost.wood;
    payer.resources.stone -= next.cost.stone;
    payer.resources.silver -= next.cost.silver;
    pushRouteVisual(state, now, {
      kind: "villageSupply",
      fromCityId: payer.id,
      fromName: payer.name,
      villageId: v.id,
      toName: v.name,
      isSea: payer.islandId !== v.islandId,
      durationSec,
      arrivesAt: now + durationSec * 1000,
    });
    v.upgrade = {
      targetLevel: v.level + 1,
      startedAt: now,
      arrivesAt: now + durationSec * 1000,
      fromCityId: payer.id,
    };
    return { ok: true, village: v, upgrade: v.upgrade };
  }

  if (action.type === "unlockVillage") {
    const v = state.world?.villages?.find((x) => x.id === action.villageId);
    if (!v) return { ok: false, error: "Unknown farming village" };
    if (controlsVillage(state, v)) return { ok: false, error: "You have already unlocked this village" };
    if (!ownsCityOnIsland(state, v.islandId)) {
      return { ok: false, error: "You need a city on this island to unlock villages with resources. On other islands, use reputation to take them over." };
    }
    const cost = villageUnlockCost(state, v.islandId);
    if (!cost.isFree) {
      if (!canAfford(city.resources, cost)) {
        return { ok: false, error: `Not enough resources (need ${cost.wood} wood, ${cost.stone} stone, ${cost.silver} silver)` };
      }
      if (cost.reputation > 0) {
        const haveRep = Math.max(0, Number(state.reputation) || 0);
        if (haveRep < cost.reputation) {
          return { ok: false, error: `Not enough reputation (${haveRep}/${cost.reputation})` };
        }
        state.reputation = Math.round((haveRep - cost.reputation) * 10) / 10;
      }
      city.resources.wood -= cost.wood;
      city.resources.stone -= cost.stone;
      city.resources.silver -= cost.silver;
    }
    state.unlockedVillages = state.unlockedVillages || {};
    state.unlockedVillages[v.id] = true;
    v.owner = "self";
    v.defenders = 0;
    pushRouteVisual(state, now, {
      kind: "villageClaim",
      fromCityId: city.id,
      fromName: city.name,
      villageId: v.id,
      toName: v.name,
      isSea: city.islandId !== v.islandId,
      durationSec: 5,
    });
    state.stats = state.stats || {};
    state.stats.villagesClaimed = (state.stats.villagesClaimed || 0) + 1;
    evaluateQuests(state);
    return { ok: true, village: v, cost };
  }

  if (action.type === "villageTakeover") {
    const v = state.world?.villages?.find((x) => x.id === action.villageId);
    if (!v) return { ok: false, error: "Unknown farming village" };
    if (controlsVillage(state, v)) return { ok: false, error: "You already control this village" };
    if (!Object.keys(state.cities || {}).length) {
      return { ok: false, error: "You need a city before taking over a village" };
    }
    if (ownsCityOnIsland(state, v.islandId)) {
      return { ok: false, error: "You have a city on this island. Unlock its villages with resources; reputation is for villages on other islands." };
    }
    if (v.takenOverBy && String(v.takenOverBy).startsWith("player:") && v.takenOverBy !== "player:" + state.playerName) {
      return { ok: false, error: "Another player has already taken over this village." };
    }
    if ((v.defenders || 0) > 0) {
      return { ok: false, error: "This village is protected. Raid it successfully to clear its defenders first." };
    }
    const cost = villageClaimCost(state);
    const have = Math.max(0, Number(state.reputation) || 0);
    if (have < cost) {
      return { ok: false, error: "Not enough reputation (" + have + "/" + cost + "). Earn reputation by defeating enemy troops." };
    }
    state.reputation = Math.round((have - cost) * 10) / 10;
    v.owner = "self";
    v.defenders = 0;
    state.unlockedVillages = state.unlockedVillages || {};
    state.unlockedVillages[v.id] = true;
    state.takenOverVillages = state.takenOverVillages || {};
    state.takenOverVillages[v.id] = true;
    v.takenOverBy = "self";
    pushRouteVisual(state, now, {
      kind: "villageClaim",
      fromCityId: city.id,
      fromName: city.name,
      villageId: v.id,
      toName: v.name,
      isSea: city.islandId !== v.islandId,
      durationSec: 6,
    });
    state.stats = state.stats || {};
    state.stats.villagesClaimed = (state.stats.villagesClaimed || 0) + 1;
    evaluateQuests(state);
    return { ok: true, village: v, cost };
  }

  if (action.type === "foundVillage") {
    return { ok: false, error: "Founding villages is no longer available. Unlock a village with resources on your island, or use reputation on another island." };
  }

  if (action.type === "villageTrade") {
    const v = state.world?.villages?.find((x) => x.id === action.villageId);
    if (!v) return { ok: false, error: "Unknown farming village" };
    if (!controlsVillage(state, v)) {
      return { ok: false, error: "Take control of this village first to trade with it" };
    }
    const give = action.give || v.trade?.give;
    const receive = action.receive || v.trade?.receive;
    const amount = Math.floor(Number(action.amount) || 100);
    const valid = ["wood", "stone", "silver"];
    if (!valid.includes(give) || !valid.includes(receive) || give === receive) {
      return { ok: false, error: "Invalid trade resources" };
    }
    if (v.trade && (give !== v.trade.give || receive !== v.trade.receive)) {
      return { ok: false, error: `This village only trades ${v.trade.give} → ${v.trade.receive}` };
    }
    const delivery = getVillageDelivery(state, v, city);
    if (delivery.remote) {
      const tc = delivery.city;
      if (amount <= 0 || tc.resources[give] < amount) {
        return { ok: false, error: "Not enough " + give };
      }
      const received = Math.round(amount * getVillageTradeRatio(v) * (tc.researched?.trade_routes ? 1.1 : 1) * (1 + landmarkLevel(tc, "harbor_beacon") * LANDMARK_DEFS.harbor_beacon.effects.tradeBonusPerLevel));
      tc.resources[give] -= amount;
      const travelSec = delivery.travelSec * 2;
      const resources = { wood: 0, stone: 0, silver: 0 };
      resources[receive] = received;
      const movement = sendVillageDelivery(state, now, delivery, v, resources, "trade", travelSec);
      movement.inbound = false;
      movement.roundTrip = true;
      return { ok: true, give, receive, amount, received, delayed: true, movement, travelSec };
    }
    if (amount <= 0 || city.resources[give] < amount) {
      return { ok: false, error: `Not enough ${give}` };
    }
    const received = Math.round(amount * getVillageTradeRatio(v) * (city.researched?.trade_routes ? 1.1 : 1) * (1 + landmarkLevel(city, "harbor_beacon") * LANDMARK_DEFS.harbor_beacon.effects.tradeBonusPerLevel));
    const cap = getStorageCap(city);
    city.resources[give] -= amount;
    city.resources[receive] = Math.min(cap, city.resources[receive] + received);
    pushRouteVisual(state, now, {
      kind: "villageTrade",
      fromCityId: city.id,
      fromName: city.name,
      villageId: v.id,
      toName: v.name,
      isSea: city.islandId !== v.islandId,
      durationSec: 5,
    });
    return { ok: true, give, receive, amount, received };
  }

  if (action.type === "activateBooster") {
    return activateBooster(state, action.boosterId, now);
  }

  if (action.type === "declineStoryEvent") {
    const stories = ensureStoriesState(state);
    const before = stories.events.length;
    stories.events = stories.events.filter((e) => e.id !== action.eventId || e.status === "in_progress");
    return before !== stories.events.length ? { ok: true } : { ok: false, error: "Story event not found" };
  }

  if (action.type === "acceptStoryEvent") {
    const stories = ensureStoriesState(state);
    const ev = stories.events.find((e) => e.id === action.eventId && e.status === "offered");
    if (!ev) return { ok: false, error: "Story event no longer available" };
    const opt = ev.options.find((o) => o.id === action.optionId) || ev.options[0];
    if (!opt) return { ok: false, error: "Unknown option" };

    if (opt.kind === "resource") {
      const res = opt.resource;
      if ((city.resources[res] || 0) < opt.resourceAmount) {
        return { ok: false, error: "Not enough " + res + " (need " + opt.resourceAmount + ")" };
      }
      city.resources[res] -= opt.resourceAmount;
      grantBooster(state, opt.rewardBooster, 1);
      stories.completedCount += 1;
      stories.events = stories.events.filter((e) => e.id !== ev.id);
      return { ok: true, immediate: true, rewardBooster: opt.rewardBooster };
    }

    if (opt.kind === "riddle") {
      grantBooster(state, opt.rewardBooster, 1);
      stories.completedCount += 1;
      stories.events = stories.events.filter((e) => e.id !== ev.id);
      return { ok: true, immediate: true, rewardBooster: opt.rewardBooster };
    }

    // Troop mission: pick troops from city, deduct them, create timestamped map movement
    let need = opt.troopsRequired || 2;
    const sent = {};
    const landIds = ["swordsman", "hoplite", "archer", "slinger", "horseman", "chariot"];
    let totalAvail = 0;
    for (const id of landIds) totalAvail += Math.floor(Number(city.units[id]) || 0);
    if (totalAvail < need) {
      return { ok: false, error: "Need " + need + " land troops in your city (have " + totalAvail + ")" };
    }
    for (const id of landIds) {
      if (need <= 0) break;
      const have = Math.floor(Number(city.units[id]) || 0);
      if (have > 0) {
        const take = Math.min(have, need);
        sent[id] = take;
        city.units[id] -= take;
        need -= take;
      }
    }
    const durSec = Math.min(action.fastTestSec || 99999, Math.max(5, opt.durationSec || 600));
    ev.status = "in_progress";
    ev.finishesAt = now + durSec * 1000;
    const mv = {
      id: "mv_story_" + now + "_" + randomInt(state, 100, 999),
      kind: "storyMission",
      storyId: ev.id,
      rewardBooster: opt.rewardBooster,
      fromCityId: city.id,
      fromName: city.name,
      targetId: ev.islandId,
      toName: ev.title,
      x: ev.x,
      z: ev.z,
      isSea: city.islandId !== ev.islandId,
      units: sent,
      departedAt: now,
      arrivesAt: now + durSec * 1000,
      returning: false,
    };
    state.movements.push(mv);
    return { ok: true, movement: mv, durationSec: durSec, rewardBooster: opt.rewardBooster };
  }

  if (action.type === "attackTraining") {
    const stage = getCurrentTrainingStage(state);
    if (!stage) return { ok: false, error: "All 9 Bandit Hold training battles are complete!" };
    const sent = {};
    let total = 0;
    for (const [id, rawC] of Object.entries(action.units || {})) {
      const c = Math.floor(Number(rawC) || 0);
      if (c <= 0) continue;
      if (UNIT_DEFS[id]?.category !== "land") continue;
      if ((city.units[id] || 0) < c) return { ok: false, error: "Not enough " + (UNIT_DEFS[id]?.name || id) };
      sent[id] = c;
      total += c;
    }
    if (total <= 0) return { ok: false, error: "Select at least 1 land unit to attack Bandit Hold" };
    for (const [id, c] of Object.entries(sent)) city.units[id] -= c;
    const outpost = state.world?.aiCities?.[TRAINING_OUTPOST_ID] || { id: TRAINING_OUTPOST_ID, islandId: city.islandId, x: city.x - 1.7, z: city.z - 3.6, isTrainingOutpost: true };
    const travelSec = Math.min(action.fastTestSec || 9999, computeTravelSec(city, outpost, sent, { kind: "training" }));
    const mv = {
      id: "mv_train_" + now + "_" + randomInt(state, 100, 999),
      kind: "training",
      fromCityId: city.id,
      fromName: city.name,
      targetId: TRAINING_OUTPOST_ID,
      toName: "Bandit Hold (Stage " + stage.stage + ")",
      isSea: false,
      units: sent,
      departedAt: now,
      arrivesAt: now + travelSec * 1000,
      returning: false,
    };
    state.movements.push(mv);
    return { ok: true, movement: mv, travelSec, stage: stage.stage };
  }

  if (action.type === "sendAttack") {
    const target = state.world?.aiCities?.[action.targetId];
    if (!target) return { ok: false, error: "Unknown target city" };
    const sent = {};
    let totalCount = 0;
    for (const [id, rawC] of Object.entries(action.units || {})) {
      const c = Math.floor(Number(rawC) || 0);
      if (c <= 0) continue;
      if ((city.units[id] || 0) < c) return { ok: false, error: `Not enough ${UNIT_DEFS[id]?.name || id}` };
      sent[id] = c;
      totalCount += c;
    }
    if (totalCount <= 0) return { ok: false, error: "Select at least 1 unit" };

    const isSea = city.islandId !== target.islandId;
    if (isSea) {
      const landCount = getLandUnitCount(sent);
      const cap = getTransportCapacity(sent);
      if (landCount > cap) {
        return { ok: false, error: `Sea attack needs Transport Boats (capacity ${cap} < ${landCount} troops)` };
      }
    }

    for (const [id, c] of Object.entries(sent)) {
      city.units[id] -= c;
    }
    const travelSec = Math.round(landmarkTravelSec(city, sent, computeTravelSec(city, target, sent), target.islandId !== city.islandId) * (target.islandId !== city.islandId && city.researched?.navigation ? 0.9 : 1));
    const mv = {
      id: `mv_${now}_${randomInt(state, 100, 999)}`,
      kind: "attack",
      fromCityId: city.id,
      fromName: city.name,
      targetId: target.id,
      toName: target.name,
      isSea,
      units: sent,
      departedAt: now,
      arrivesAt: now + travelSec * 1000,
      returning: false,
    };
    state.movements.push(mv);
    state.stats = state.stats || {};
    state.stats.aiAttacksSent = (state.stats.aiAttacksSent || 0) + 1;
    evaluateQuests(state);
    return { ok: true, movement: mv, travelSec };
  }

  if (action.type === "switchCity") {
    if (!state.cities[action.cityId]) return { ok: false, error: "Unknown city" };
    state.activeCityId = action.cityId;
    return { ok: true, city: state.cities[action.cityId] };
  }

  if (action.type === "foundCity") {
    const spot = state.world?.colonySpots?.find((s) => s.id === action.spotId);
    if (!spot || spot.claimedBy) return { ok: false, error: "Colony spot unavailable" };
    if ((city.units.colony_ship || 0) < 1) return { ok: false, error: "Requires 1 Colony Ship in Harbor" };
    city.units.colony_ship -= 1;
    const travelSec = Math.round(landmarkTravelSec(city, { colony_ship: 1 }, computeTravelSec(city, spot, { colony_ship: 1 }), true) * (city.researched?.cartography ? 0.8 : 1));
    const mv = {
      id: `mv_found_${now}`,
      kind: "foundCity",
      fromCityId: city.id,
      fromName: city.name,
      spotId: spot.id,
      cityName: String(action.name || spot.name).trim().slice(0, 24) || spot.name,
      toName: spot.name,
      isSea: true,
      units: { colony_ship: 1 },
      departedAt: now,
      arrivesAt: now + travelSec * 1000,
      returning: false,
    };
    state.movements.push(mv);
    return { ok: true, movement: mv, travelSec };
  }

  if (action.type === "conquerCity") {
    const target = state.world?.aiCities?.[action.targetId];
    if (!target) return { ok: false, error: "Unknown target city" };
    if (!city.researched?.conquest) return { ok: false, error: "Research Conquest in the Academy first" };
    if ((city.units.colony_ship || 0) < 1) return { ok: false, error: "Requires 1 Colony Ship" };
    const sent = { colony_ship: 1 };
    for (const [id, rawC] of Object.entries(action.units || {})) {
      const c = Math.floor(Number(rawC) || 0);
      if (c > 0 && id !== "colony_ship") {
        if ((city.units[id] || 0) < c) return { ok: false, error: `Not enough ${UNIT_DEFS[id]?.name || id}` };
        sent[id] = c;
      }
    }
    for (const [id, c] of Object.entries(sent)) city.units[id] -= c;
    const travelSec = Math.round(landmarkTravelSec(city, sent, computeTravelSec(city, target, sent), target.islandId !== city.islandId) * (target.islandId !== city.islandId && city.researched?.navigation ? 0.9 : 1));
    const mv = {
      id: `mv_conq_${now}`,
      kind: "conquest",
      fromCityId: city.id,
      fromName: city.name,
      targetId: target.id,
      toName: target.name,
      isSea: city.islandId !== target.islandId,
      units: sent,
      departedAt: now,
      arrivesAt: now + travelSec * 1000,
      returning: false,
    };
    state.movements.push(mv);
    return { ok: true, movement: mv, travelSec };
  }

  if (action.type === "sendSupport") {
    const target =
      state.cities[action.targetId] ||
      state.world?.aiCities?.[action.targetId] ||
      state.world?.playerCities?.[action.targetId];
    if (!target || target.id === city.id) {
      return { ok: false, error: "Choose another city to support" };
    }
    const sent = {};
    let totalCount = 0;
    for (const [id, rawC] of Object.entries(action.units || {})) {
      const c = Math.floor(Number(rawC) || 0);
      if (c <= 0) continue;
      if ((city.units[id] || 0) < c) return { ok: false, error: `Not enough ${UNIT_DEFS[id]?.name || id}` };
      sent[id] = c;
      totalCount += c;
    }
    if (totalCount <= 0) return { ok: false, error: "Select at least 1 unit to send as support" };
    const isSea = city.islandId !== target.islandId;
    if (isSea) {
      const landCount = getLandUnitCount(sent);
      const cap = getTransportCapacity(sent);
      if (landCount > cap) {
        return { ok: false, error: `Sea support needs Transport Boats (capacity ${cap} < ${landCount})` };
      }
    }
    for (const [id, c] of Object.entries(sent)) city.units[id] -= c;
    const travelSec = Math.round(landmarkTravelSec(city, sent, computeTravelSec(city, target, sent), target.islandId !== city.islandId) * (target.islandId !== city.islandId && city.researched?.navigation ? 0.9 : 1));
    const mv = {
      id: `mv_sup_${now}_${randomInt(state, 100, 999)}`,
      kind: "support",
      fromCityId: city.id,
      fromName: city.name,
      targetId: target.id,
      toName: target.name,
      isSea,
      units: sent,
      departedAt: now,
      arrivesAt: now + travelSec * 1000,
      returning: false,
    };
    state.movements.push(mv);
    return { ok: true, movement: mv, travelSec };
  }

  if (action.type === "recallSupport") {
    const idx = (state.stationedSupport || []).findIndex((s) => s.id === action.supportId);
    if (idx === -1) return { ok: false, error: "Stationed support not found" };
    const [sup] = state.stationedSupport.splice(idx, 1);
    const origin = state.cities[sup.fromCityId] || city;
    const target =
      state.cities[sup.targetId] ||
      state.world?.aiCities?.[sup.targetId] ||
      state.world?.playerCities?.[sup.targetId] ||
      { x: 0, z: 0 };
    const travelSec = landmarkTravelSec(origin, sup.units, computeTravelSec(origin, target, sup.units), target.islandId !== origin.islandId);
    const mv = {
      id: `mv_rec_${now}_${randomInt(state, 100, 999)}`,
      kind: "support",
      fromCityId: sup.fromCityId,
      fromName: sup.fromName,
      targetId: sup.targetId,
      toName: sup.targetName,
      isSea: sup.isSea,
      units: sup.units,
      departedAt: now,
      arrivesAt: now,
      returning: true,
      returnsAt: now + travelSec * 1000,
    };
    state.movements.push(mv);
    return { ok: true, movement: mv, travelSec };
  }

  if (action.type === "markReportsRead") {
    for (const r of state.reports || []) r.read = true;
    state.stats = state.stats || {};
    state.stats.reportsRead = (state.stats.reportsRead || 0) + 1;
    evaluateQuests(state);
    return { ok: true };
  }

  if (action.type === "createAlliance") {
    const name = String(action.name || "").trim().slice(0, 28);
    const tag = String(action.tag || "").trim().toUpperCase().slice(0, 4) || "CRO";
    if (name.length < 2) return { ok: false, error: "Alliance name too short" };
    const id = `al_${now}`;
    state.social.alliances[id] = { id, name, tag, members: [state.playerName || "Archon"], points: 500 };
    state.social.playerAllianceId = id;
    state.social.allianceChat.push({ from: "Herald", text: `${state.playerName || "Archon"} founded [${tag}] ${name}!`, at: now });
    return { ok: true, alliance: state.social.alliances[id] };
  }

  if (action.type === "joinAlliance") {
    const al = state.social.alliances[action.allianceId];
    if (!al) return { ok: false, error: "Unknown alliance" };
    const pName = state.playerName || "Archon";
    // Remove from previous alliance
    if (state.social.playerAllianceId && state.social.alliances[state.social.playerAllianceId]) {
      const prev = state.social.alliances[state.social.playerAllianceId];
      prev.members = prev.members.filter((m) => m !== pName);
    }
    if (!al.members.includes(pName)) al.members.push(pName);
    state.social.playerAllianceId = al.id;
    state.social.allianceChat.push({ from: al.members[0] || "Herald", text: `Welcome to [${al.tag}] ${al.name}, ${pName}!`, at: now });
    return { ok: true, alliance: al };
  }

  if (action.type === "leaveAlliance") {
    const pName = state.playerName || "Archon";
    if (state.social.playerAllianceId && state.social.alliances[state.social.playerAllianceId]) {
      const prev = state.social.alliances[state.social.playerAllianceId];
      prev.members = prev.members.filter((m) => m !== pName);
    }
    state.social.playerAllianceId = null;
    return { ok: true };
  }

  if (action.type === "sendAllianceChat") {
    const text = String(action.text || "").trim().slice(0, 180);
    if (!text) return { ok: false, error: "Empty message" };
    state.social.allianceChat.push({ from: state.playerName || "Archon", text, at: now });
    if (state.social.allianceChat.length > 40) state.social.allianceChat.shift();
    return { ok: true };
  }

  if (action.type === "sendMessage") {
    const to = String(action.to || "").trim().slice(0, 32);
    const text = String(action.text || "").trim().slice(0, 220);
    if (!to || !text) return { ok: false, error: "Recipient and message required" };
    state.social.messages.unshift({ id: `msg_${now}_${randomInt(state, 10, 99)}`, from: state.playerName || "Archon", to, text, at: now });
    if (state.social.messages.length > 30) state.social.messages.length = 30;
    return { ok: true };
  }

  if (action.type === "donateWonder") {
    checkWonderUnlock(state, now);
    return donateToWonder(state, city, action, now);
  }

  if (action.type === "marketTrade") {
    const mktLvl = city.buildings.marketplace?.level ?? 0;
    if (mktLvl < 1) return { ok: false, error: "Build a Marketplace first" };
    const maxCap = mktLvl * 500;
    const { give, receive } = action;
    const amount = Math.floor(Number(action.amount) || 0);
    const valid = ["wood", "stone", "silver"];
    if (!valid.includes(give) || !valid.includes(receive) || give === receive) {
      return { ok: false, error: "Choose two different resources" };
    }
    if (amount <= 0 || amount > maxCap) {
      return { ok: false, error: `Amount must be 1..${maxCap}` };
    }
    if (city.resources[give] < amount) {
      return { ok: false, error: `Not enough ${give}` };
    }
    const cap = getStorageCap(city);
    city.resources[give] -= amount;
    city.resources[receive] = Math.min(cap, city.resources[receive] + amount);
    return { ok: true, give, receive, amount };
  }

  if (action.type === "claimQuest") {
    const def = QUEST_DEFS.find((q) => q.id === action.questId);
    if (!def) return { ok: false, error: "Unknown quest" };
    const qState = state.quests[def.id];
    if (!qState || !qState.completed || qState.claimed) {
      return { ok: false, error: "Quest is not ready to claim" };
    }
    qState.claimed = true;
    const cap = getStorageCap(city);
    city.resources.wood = Math.min(cap, city.resources.wood + def.reward.wood);
    city.resources.stone = Math.min(cap, city.resources.stone + def.reward.stone);
    city.resources.silver = Math.min(cap, city.resources.silver + def.reward.silver);
    return { ok: true, reward: def.reward };
  }

  if (action.type === "buildLandmark") {
    return startLandmark(state, city, Number(action.slot), action.landmarkId, now);
  }
  if (action.type === "upgradeLandmark") {
    return upgradeLandmark(city, Number(action.slot), now);
  }
  if (action.type === "demolishLandmark") {
    return demolishLandmark(city, Number(action.slot), now);
  }
  if (action.type === "holdFestival") {
    return holdFestival(state, city, now, controlsVillage);
  }

  if (action.type === "chooseStartingIsland") {
    if (!canChooseStartingIsland(state)) {
      return { ok: false, error: "Your starting island can only be changed once, before you begin building or unlocking villages." };
    }
    const isl = state.world.islands.find((i) => i.id === action.islandId);
    if (!isl) return { ok: false, error: "Unknown island" };
    const starting = Object.values(state.cities)[0];
    const previousSpotId = starting.spotId;
    if (starting.islandId !== isl.id) {
      const available = state.world.colonySpots.filter((s) => s.islandId === isl.id && !s.claimedBy);
      const spot = action.spotId ? available.find((s) => s.id === action.spotId) : available[0];
      if (!spot) return { ok: false, error: "No free coastal city spot on this island" };
      const previous = state.world.colonySpots.find((s) => s.id === previousSpotId);
      if (previous) previous.claimedBy = null;
      spot.claimedBy = "self";
      starting.islandId = isl.id;
      starting.spotId = spot.id;
      starting.x = spot.x;
      starting.z = spot.z;
      delete starting.islandTrait;
    }
    state.startingChoiceAvailable = false;
    syncIslandTraits(state);
    return { ok: true, islandId: isl.id, previousSpotId, spotId: starting.spotId, city: starting };
  }

  if (action.type === "respawn") {
    const curCity = getActiveCity(state);
    const curIsland = curCity?.islandId;
    const islands = state.world?.islands || [];
    const selected = action.islandId ? islands.find((isl) => isl.id === action.islandId) : null;
    if (action.islandId && !selected) return { ok: false, error: "Unknown island" };
    const others = selected ? [selected] : islands.filter((isl) => isl.id !== curIsland);
    const pick = others.length ? others[randomInt(state, 0, others.length - 1)] : islands[0];
    if (!pick) return { ok: false, error: "No islands available for respawn" };
    const newId = "city_respawn_" + (now % 100000);
    const newName = action.name || (curCity?.name || "New Crotopia");
    const respawnSpot = state.world.colonySpots.find((s) => s.islandId === pick.id && !s.claimedBy);
    if (!respawnSpot) return { ok: false, error: "No free coastal city spot on this island" };
    for (const s of state.world.colonySpots) if (s.claimedBy === "self") s.claimedBy = null;
    respawnSpot.claimedBy = "self";
    const fresh = createCityState(newId, newName, {
      islandId: pick.id, x: respawnSpot.x, z: respawnSpot.z,
    });
    fresh.spotId = respawnSpot.id;
    state.cities = { [newId]: fresh };
    state.activeCityId = newId;
    state.movements = [];
    return { ok: true, city: fresh, islandId: pick.id };
  }

  if (action.type === "reset") {
    const fresh = createInitialState(now);
    for (const k of Object.keys(state)) delete state[k];
    Object.assign(state, fresh);
    return { ok: true };
  }

  return { ok: false, error: `Unhandled action: ${action.type}` };
}

/**
 * Reactive store wrapper around the pure state & applyAction / tickState functions.
 */
export function createGameStore(initialState = loadState(), storage = undefined) {
  const state = initialState;
  const listeners = new Set();
  let lastSavedAt = 0;

  function emit(event = { type: "update" }) {
    for (const fn of listeners) fn(state, event);
  }

  function persist(force = false, now = Date.now()) {
    if (force || now - lastSavedAt >= 3000) {
      saveState(state, storage);
      lastSavedAt = now;
    }
  }

  function tick(now = Date.now()) {
    const res = tickState(state, now);
    if (res.completedBuilds.length > 0 || res.trainedUnits.length > 0 || res.completedResearch.length > 0 || res.newReports.length > 0 || res.questUnlocked) {
      persist(true, now);
      emit({ type: "milestone", ...res });
    } else {
      persist(false, now);
      emit({ type: "tick" });
    }
    return res;
  }

  function dispatch(action, now = Date.now()) {
    const res = applyAction(state, action, now);
    if (res.ok) {
      persist(true, now);
      emit({ type: "action", action, result: res });
    }
    return res;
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
