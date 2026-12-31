import { createInitialState, createCityState } from "./state.js";
import { ISLAND_DEFS } from "./world.js";
import { getWonderStageCost } from "./data/wonders.js";
import { getStorageCap } from "./production.js";

export const DEBUG_WONDERS_STORAGE_KEY = "crotopia_debug_wonders";

/**
 * Local single-player testing setup. Never registered as a server action.
 */
export function isWonderDebugRequested(search = "") {
  return new URLSearchParams(search).get("debug") === "wonders";
}

export function createWonderDebugState(now = Date.now()) {
  const state = createInitialState(now);
  const player = state.playerName;
  const alliance = { id: "al_debug_builders", name: "Olympian Builders", tag: "OLY", members: [player], points: 500 };
  state.social.alliances[alliance.id] = alliance;
  state.social.playerAllianceId = alliance.id;

  // Give the test alliance footholds on several wonder islands so a full race can be tried.
  const targets = [
    ["isl_santorini", "Debug Santorini"],
    ["isl_crete", "Debug Crete"],
    ["isl_naxos", "Debug Naxos"],
    ["isl_rhodes", "Debug Rhodes"],
  ];
  for (const [islandId, name] of targets) {
    const isl = ISLAND_DEFS.find((i) => i.id === islandId);
    const id = "debug_" + islandId;
    const city = createCityState(id, name, { islandId, x: isl.x - 2.6, z: isl.z + 2.4 });
    for (const b of ["senate", "farm", "warehouse"]) city.buildings[b].level = 15;
    const cap = getStorageCap(city);
    city.resources = { wood: cap, stone: cap, silver: cap };
    state.cities[id] = city;
    for (const spot of state.world.colonySpots || []) {
      if (spot.islandId === islandId && !spot.claimedBy) spot.claimedBy = id;
    }
  }
  const home = state.cities.city_1;
  home.buildings.senate.level = 15;
  home.buildings.farm.level = 15;
  home.buildings.warehouse.level = 15;
  const cap = getStorageCap(home);
  home.resources = { wood: cap, stone: cap, silver: cap };

  state.activeCityId = "debug_isl_crete";
  const w = state.wonders;
  w.unlocked = true;
  w.unlockedAt = now;
  w.lastAiWonderTickAt = now;
  w.debug = true;

  // Start AI competitors after the debug unlock so the panel immediately shows a live race.
  const aiStarts = [
    ["zeus", "ai_delian", "Delian League"],
    ["artemis", "ai_spartan", "Spartan Phalanx"],
  ];
  for (const [id, allianceId, allianceName] of aiStarts) {
    const site = w.sites[id];
    site.ownerAllianceId = allianceId;
    site.ownerAllianceName = allianceName;
    site.firstProgressAt = now;
    const cost = getWonderStageCost(1);
    site.donated = {
      wood: Math.floor(cost.wood / 2),
      stone: Math.floor(cost.stone / 2),
      silver: Math.floor(cost.silver / 2),
    };
  }
  return state;
}
