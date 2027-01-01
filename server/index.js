import { resolveSpyMission, SPY_RULES } from "../js/game/espionage.js";
import { landmarkTravelSec, landmarkDefenseMods } from "../js/game/landmarks.js";
import { buildServerRankings } from "../js/game/rankings.js";
import { createInitialWondersState, donateToWonder, migrateWonders } from "../js/game/wonders.js";
/**
 * Authoritative Shared-World Crotopia Multiplayer Server.
 * Imports the EXACT SAME pure js/game/* modules as the browser client.
 * - Shared world with real player cities visible on the Aegean map
 * - PvP Attack, PvP Support, PvP Trade, Shared Alliances, Chat, and Private Messages
 * - Timestamp-driven movement resolution & JSON file persistence
 */
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { attachWebSocket } from "./ws-lite.js";
import { applyAction, awardBattleReputation, createInitialState, getActiveCity, migrate, tickState } from "../js/game/state.js";
import { computeTravelSec, getLandUnitCount, getTransportCapacity, resolveBattle } from "../js/game/combat.js";
import { UNIT_DEFS } from "../js/game/data/units.js";
import { getStorageCap } from "../js/game/production.js";
import { ISLAND_DEFS, createInitialWorld, findNearestEmptySpot, migrateIslandLayout } from "../js/game/world.js";
import { DEFAULT_WORLD_SEED, syncIslandTraits } from "../js/game/data/islands.js";
import { VILLAGE_MAX_LEVEL } from "../js/game/data/villages.js";

const PORT = Number(process.env.PORT || 8080);
const WORLD_FILE = process.env.CROTOPIA_WORLD_FILE || path.resolve(process.cwd(), "server/world-data.json");

function hashStr(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

// Persistent shared world container
let db = {
  players: {},       // playerName -> full pure game state
  pvpMovements: [],  // [{ id, kind: 'pvpAttack'|'pvpSupport', fromPlayer, fromCityId, fromName, toPlayer, toCityId, toName, isSea, units, departedAt, arrivesAt, returning, returnsAt, loot }]
  pvpSupport: [],
  pvpSieges: [],    // [{ id, fromPlayer, fromCityId, toPlayer, toCityId, units, stationedAt }]
  alliances: {
    al_delian: { id: "al_delian", name: "Delian League", tag: "DEL", members: ["Pericles (AI)"], points: 1400 },
    al_spartan: { id: "al_spartan", name: "Spartan Hegemony", tag: "SPA", members: ["Leonidas (AI)"], points: 1010 },
    al_aegean: { id: "al_aegean", name: "Aegean Merchants", tag: "AEG", members: ["Periander (AI)"], points: 1620 },
  },
  chat: [],
};

function loadDb() {
  try {
    if (fs.existsSync(WORLD_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(WORLD_FILE, "utf8"));
      if (parsed && parsed.players) db = parsed;
    }
  } catch (err) {
    console.error("Failed to load world file, starting fresh:", err.message);
  }
}

function saveDb() {
  try {
    fs.mkdirSync(path.dirname(WORLD_FILE), { recursive: true });
    fs.writeFileSync(WORLD_FILE, JSON.stringify(db, null, 2));
  } catch (err) {
    console.error("Failed to persist world file:", err.message);
  }
}


let sharedWorldCache = null;
function getSharedWorld() {
  db.worldSeed = Number.isFinite(db.worldSeed) ? db.worldSeed >>> 0 : DEFAULT_WORLD_SEED;
  if (!sharedWorldCache || sharedWorldCache.seed !== db.worldSeed) sharedWorldCache = createInitialWorld(Date.now(), db.worldSeed);
  return sharedWorldCache;
}

function enforceSharedIslandTraits(st) {
  if (!st?.world) return;
  const shared = getSharedWorld();
  if (st.world.layoutVersion !== 22 || st.world.seed !== shared.seed) {
    migrateIslandLayout(st, Date.now(), shared.seed);
  }
  // Derive traits from the server's world rather than cached per-city values.
  if (!st.world.islands || !Array.isArray(st.world.islands) ||
      shared.islands.some((isl, i) => {
        const cur = st.world.islands[i];
        return !cur || cur.id !== isl.id || JSON.stringify(cur.trait) !== JSON.stringify(isl.trait) || !cur.terrain;
      })) {
    st.world.islands = shared.islands.map((isl) => ({ ...isl }));
  }
  for (const c of [...Object.values(st.cities || {}), ...Object.values(st.world.aiCities || {})]) {
    const isl = shared.islands.find((i) => i.id === c.islandId);
    if (isl) {
      if (!c.islandTrait || c.islandTrait.islandId !== isl.id || JSON.stringify(c.islandTrait.modifiers) !== JSON.stringify(isl.trait.modifiers) || c.islandTrait.archetype !== isl.trait.archetype) {
        c.islandTrait = { ...isl.trait, modifiers: { ...isl.trait.modifiers } };
      }
    }
  }
  syncIslandTraits(st);
}

function ensureSharedVillages(now = Date.now()) {
  const fresh = createInitialWorld(now, Number.isFinite(db.worldSeed) ? db.worldSeed : DEFAULT_WORLD_SEED);
  if (db.worldVersion === 20 && Array.isArray(db.villages) && Array.isArray(db.colonySpots)) {
    db.villages = fresh.villages.map((v) => {
      const old = db.villages.find((o) => o.id === v.id);
      return old ? { ...v, ...old, x: v.x, z: v.z, islandId: v.islandId } : v;
    });
    for (const v of db.villages) if (!v.owner) v.owner = null;
    db.colonySpots = fresh.colonySpots.map((sp) => {
      const old = db.colonySpots.find((o) => o.id === sp.id);
      return old ? { ...sp, claimedBy: old.claimedBy ?? null } : { ...sp, claimedBy: sp.claimedBy === "self" ? null : sp.claimedBy };
    });
    db.worldVersion = 22;
    db.worldSeed = fresh.seed;
  }
  if (db.worldVersion !== 22 || !Array.isArray(db.villages) || db.villages.length < fresh.villages.length) {
    const prevById = new Map((db.villages || []).map((v) => [v.id, v]));
    db.villages = fresh.villages.map((v) => {
      const old = prevById.get(v.id);
      return {
        ...v,
        level: old ? Math.max(1, Math.min(VILLAGE_MAX_LEVEL, old.level || 1)) : v.level,
        mood: old && typeof old.mood === "number" ? old.mood : v.mood,
        owner: old && old.owner !== "self" ? old.owner : (v.owner === "self" ? null : v.owner),
        cooldownUntil: 0,
        upgrade: old?.upgrade || null,
      };
    });
    db.villageSpots = [];
    db.colonySpots = fresh.colonySpots.map((sp) => ({
      ...sp,
      claimedBy: sp.claimedBy === "self" ? null : sp.claimedBy,
    }));
    db.worldVersion = 22;
  }
  if (!Array.isArray(db.colonySpots) || db.colonySpots.length === 0) {
    db.colonySpots = fresh.colonySpots.map((sp) => ({
      ...sp,
      claimedBy: sp.claimedBy === "self" ? null : sp.claimedBy,
    }));
  }
  for (const [pName, st] of Object.entries(db.players || {})) {
    for (const v of db.villages) {
      if (st.takenOverVillages?.[v.id] && !v.takenOverBy) v.takenOverBy = "player:" + pName;
    }
  }
  return db.villages;
}

function tickSharedVillages(now = Date.now()) {
  ensureSharedVillages(now);
  let changed = false;
  for (const v of db.villages) {
    if (v.upgrade && v.upgrade.arrivesAt <= now) {
      v.level = Math.min(VILLAGE_MAX_LEVEL, v.upgrade.targetLevel || v.level + 1);
      const ownerPlayer = v.upgrade.ownerPlayer;
      v.upgrade = null;
      if (ownerPlayer && db.players[ownerPlayer]) {
        db.players[ownerPlayer].stats = db.players[ownerPlayer].stats || {};
        db.players[ownerPlayer].stats.villageUpgrades = (db.players[ownerPlayer].stats.villageUpgrades || 0) + 1;
      }
      changed = true;
    }
  }
  return changed;
}

function projectSharedVillagesToPlayer(pName, st) {
  ensureSharedVillages();
  const cds = st.villageCooldowns || {};
  const unlocked = st.unlockedVillages || {};
  enforceSharedIslandTraits(st);
  st.world.villages = db.villages.map((v) => ({
    ...v,
    owner: unlocked[v.id] || v.owner === "player:" + pName ? "self" : v.owner,
    ...((st.takenOverVillages?.[v.id]) ? { takenOverBy: "self" } : {}),
    cooldownUntil: cds[v.id] || 0,
    upgrade: v.upgrade ? { ...v.upgrade } : null,
  }));
  st.world.villageSpots = [];
  st.world.colonySpots = (db.colonySpots || []).map((sp) => ({
    ...sp,
    claimedBy: sp.claimedBy === "player:" + pName ? "self" : sp.claimedBy,
  }));
}

function commitSharedVillagesFromPlayer(pName, st) {
  ensureSharedVillages();
  st.villageCooldowns = st.villageCooldowns || {};
  let changed = false;
  const byId = new Map(db.villages.map((v) => [v.id, v]));
  for (const v of st.world.villages || []) {
    st.villageCooldowns[v.id] = v.cooldownUntil || 0;
    const normOwner = v.owner === "self" ? "player:" + pName : v.owner;
    const existing = byId.get(v.id);
    if (!existing) {
      const added = { ...v, owner: normOwner, cooldownUntil: 0, upgrade: v.upgrade ? { ...v.upgrade, ownerPlayer: pName } : null };
      db.villages.push(added);
      byId.set(added.id, added);
      changed = true;
    } else {
      if (existing.owner !== normOwner) { existing.owner = normOwner; changed = true; }
      if (v.takenOverBy === "self" && !existing.takenOverBy) {
        existing.takenOverBy = "player:" + pName;
        changed = true;
      }
      if (existing.level !== v.level) { existing.level = v.level; changed = true; }
      if (existing.defenders !== v.defenders) { existing.defenders = v.defenders; changed = true; }
      if (Math.round(existing.mood) !== Math.round(v.mood)) { existing.mood = v.mood; changed = true; }
      if (!existing.upgrade && v.upgrade) {
        existing.upgrade = { ...v.upgrade, ownerPlayer: pName };
        changed = true;
      } else if (existing.upgrade && !v.upgrade) {
        existing.upgrade = null;
        changed = true;
      }
    }
  }
  const cById = new Map((db.colonySpots || []).map((sp) => [sp.id, sp]));
  for (const sp of st.world.colonySpots || []) {
    const ex = cById.get(sp.id);
    if (ex && !ex.claimedBy && sp.claimedBy) {
      ex.claimedBy = sp.claimedBy === "self" ? "player:" + pName : sp.claimedBy;
      changed = true;
    }
  }
  return changed;
}

function ensureSharedWonders(now = Date.now()) {
  if (!db.wonders) {
    const starts = Object.values(db.players || {})
      .map((p) => p.wonders?.worldStartedAt ?? p.createdAt)
      .filter((n) => typeof n === "number");
    db.wonders = createInitialWondersState(starts.length ? Math.min(...starts) : now);
  }
  for (const st of Object.values(db.players || {})) st.wonders = db.wonders;
  return db.wonders;
}

function migrateServerWorld() {
  const now = Date.now();
  db.alliances = db.alliances || {};
  db.chat = db.chat || [];
  const migrated = [];
  for (const [name, st] of Object.entries(db.players || {})) {
    st.social = st.social || { alliances: {}, allianceChat: [], messages: [] };
    st.social.alliances = db.alliances;
    db.players[name] = migrate(st, now);
    migrated.push(db.players[name]);
  }
  if (db.wonders) {
    const carrier = migrated[0] ? { ...migrated[0], wonders: db.wonders } : null;
    const c = carrier || { createdAt: db.wonders.worldStartedAt, cities: {}, wonders: db.wonders, world: {} };
    db.wonders = migrateWonders(c, now, db.wondersVersion || 13);
  } else if (migrated.length) {
    const progress = (w) => (w?.unlocked ? 1000 : 0) + Object.values(w?.sites || {}).reduce(
      (n, s) => n + (s.stage || 0) + Object.values(s.donated || {}).reduce((a, b) => a + b, 0) / 10000, 0);
    const best = migrated.map((p) => p.wonders).sort((a, b) => progress(b) - progress(a))[0];
    db.wonders = best;
    db.wonders.worldStartedAt = Math.min(...migrated.map((p) => p.wonders.worldStartedAt));
  }
  if (db.wonders?.debug) db.wonders = createInitialWondersState(now);
  db.wondersVersion = 14;
  ensureSharedWonders(now);
  ensureSharedVillages(now);
}

function syncAllRankings() {
  ensureSharedWonders();
  const rankings = buildServerRankings(db);
  for (const st of Object.values(db.players || {})) {
    st.world.rankings = rankings;
  st.world.alliedWonderIslands = getAlliedWonderIslands(st);
    st.social.alliances = db.alliances;
  }
}

function tickPlayer(st, now) {
  syncAllRankings();
  tickSharedVillages(now);
  if (st.playerName) projectSharedVillagesToPlayer(st.playerName, st);
  const res = tickState(st, now);
  if (st.playerName) commitSharedVillagesFromPlayer(st.playerName, st);
  return res;
}

function getAlliedWonderIslands(st) {
  const id = st.social?.playerAllianceId;
  if (!id) return [];
  const islands = new Set();
  for (const other of Object.values(db.players || {})) {
    if (other.social?.playerAllianceId !== id) continue;
    for (const c of Object.values(other.cities || {})) islands.add(c.islandId);
  }
  return [...islands];
}

loadDb();
migrateServerWorld();

const socketsByPlayer = new Map(); // playerName -> Set<client>
const allClients = new Set();

function getPlayerCoords(index) {
  // Place each new player on a distinct spot on Delos / nearby islands so PvP is immediate & scenic
  const isl = ISLAND_DEFS[index % 4];
  const angle = (index * 2.1) % (Math.PI * 2);
  const r = 2.6 + (index % 3) * 0.9;
  return {
    islandId: isl.id,
    x: Math.round((isl.x + Math.cos(angle) * r) * 10) / 10,
    z: Math.round((isl.z + Math.sin(angle) * r) * 10) / 10,
  };
}

function buildPublicPlayerCities() {
  const out = {};
  for (const [pName, st] of Object.entries(db.players)) {
    for (const city of Object.values(st.cities || {})) {
      out[city.id] = {
        id: city.id,
        owner: pName,
        name: city.name,
        islandId: city.islandId,
        x: city.x,
        z: city.z,
        wallLevel: city.buildings?.wall?.level ?? 0,
        allianceId: st.social?.playerAllianceId || null,
        points: Object.values(city.buildings || {}).reduce((s, b) => s + (b.level || 0) * 60, 0),
      };
    }
  }
  return out;
}

function syncSharedIntoPlayerState(pName) {
  const st = db.players[pName];
  if (!st) return;
  const pubCities = buildPublicPlayerCities();
  ensureSharedWonders();
  const rankings = buildServerRankings(db);
  // Exclude player's own cities from rival playerCities map
  const rivals = {};
  for (const [cid, info] of Object.entries(pubCities)) {
    if (info.owner !== pName) rivals[cid] = info;
  }
  st.world.activeSieges = (db.pvpSieges || []).map((sg) => ({ ...sg }));
  st.world.playerCities = rivals;
  st.world.rankings = rankings;
  st.social.alliances = db.alliances;
  st.social.allianceChat = db.chat.slice(-30);
  projectSharedVillagesToPlayer(pName, st);
}

function sendSnapshot(pName, extra = {}) {
  const set = socketsByPlayer.get(pName);
  if (!set || set.size === 0) return;
  syncSharedIntoPlayerState(pName);
  const msg = JSON.stringify({ type: "snapshot", playerName: pName, state: db.players[pName], ...extra });
  for (const c of set) c.send(msg);
}

function broadcastAllSnapshots() {
  for (const pName of socketsByPlayer.keys()) sendSnapshot(pName);
}

function getOrCreatePlayer(rawName, now = Date.now()) {
  const name = String(rawName || "Archon").trim().slice(0, 24) || "Archon";
  if (!db.players[name]) {
    ensureSharedVillages(now);
    const idx = Object.keys(db.players).length;
    const preferredIsl = ISLAND_DEFS[idx % ISLAND_DEFS.length];
    const spot = findNearestEmptySpot({ colonySpots: db.colonySpots }, preferredIsl.id, preferredIsl.x, preferredIsl.z)
      || findNearestEmptySpot({ colonySpots: db.colonySpots }, null, 0, 0);
    const st = createInitialState(now, hashStr(name) || 133742);
    st.playerName = name;
    const cid = `p_${name.toLowerCase().replace(/[^a-z0-9]/g, "")}_1`;
    const primary = st.cities.city_1;
    delete st.cities.city_1;
    primary.id = cid;
    primary.name = `${name}'s Polis`;
    if (spot) {
      spot.claimedBy = "player:" + name;
      primary.islandId = spot.islandId;
      primary.x = spot.x;
      primary.z = spot.z;
      primary.spotId = spot.id;
    }
    st.cities[cid] = primary;
    st.activeCityId = cid;
    enforceSharedIslandTraits(st);
    db.players[name] = st;
    ensureSharedWonders(now);
    saveDb();
  }
  return db.players[name];
}

function findPlayerCityById(cityId) {
  for (const [pName, st] of Object.entries(db.players)) {
    if (st.cities?.[cityId]) return { playerName: pName, state: st, city: st.cities[cityId] };
  }
  return null;
}

/**
 * Resolves authoritative timestamped PvP movements (attacks, returns, support).
 */
function tickPvpMovements(now) {
  let changed = false;
  const remainingSieges = [];
  for (const sg of db.pvpSieges || []) {
    if (sg.finishesAt <= now) {
      changed = true;
      const attState = db.players[sg.attackerPlayer];
      const defEntry = findPlayerCityById(sg.defenderCityId);
      if (attState && defEntry && defEntry.playerName === sg.defenderPlayer) {
        if (Object.keys(defEntry.state.cities).length <= 1) {
          const home = attState.cities[sg.attackerCityId] || Object.values(attState.cities)[0];
          if (home) {
            for (const [u, c] of Object.entries(sg.units || {})) home.units[u] = (home.units[u] || 0) + c;
          }
          attState.reports.unshift({ id: "rep_conq_last_" + now, at: now, read: false, attackerName: sg.attackerName, defenderName: sg.defenderName, attackerWon: false, luckPct: 0, wallDamaged: 0, loot: { wood: 0, stone: 0, silver: 0 }, note: "Conquest aborted: cannot conquer a player's last city." });
        } else {
          const cityObj = defEntry.state.cities[sg.defenderCityId];
          delete defEntry.state.cities[sg.defenderCityId];
          if (defEntry.state.activeCityId === sg.defenderCityId) {
            defEntry.state.activeCityId = Object.keys(defEntry.state.cities)[0];
          }
          cityObj.units = { ...sg.units };
          delete cityObj.units.colony_ship;
          if (cityObj.buildings?.wall && cityObj.buildings.wall.level > 0) cityObj.buildings.wall.level -= 1;
          attState.cities[cityObj.id] = cityObj;
          const rep = { id: "rep_conq_win_" + now, at: now, read: false, attackerName: sg.attackerName + " (" + sg.attackerPlayer + ")", defenderName: sg.defenderName + " (" + sg.defenderPlayer + ")", attackerWon: true, luckPct: 0, wallDamaged: 1, loot: { wood: 0, stone: 0, silver: 0 }, note: sg.attackerPlayer + " conquered " + sg.defenderName + "!" };
          attState.reports.unshift(rep);
          defEntry.state.reports.unshift({ ...rep });
          db.chat.push({ from: "Herald", text: sg.attackerPlayer + " conquered " + sg.defenderName + " from " + sg.defenderPlayer + "!", at: now });
        }
      }
    } else {
      remainingSieges.push(sg);
    }
  }
  db.pvpSieges = remainingSieges;
  const remaining = [];
  for (const mv of db.pvpMovements) {
    if (!mv.returning && mv.arrivesAt <= now) {
      changed = true;
      const attEntry = findPlayerCityById(mv.fromCityId);
      const defEntry = findPlayerCityById(mv.toCityId);
      if (mv.kind === "pvpSpy" && attEntry && defEntry) {
        const rep = resolveSpyMission(attEntry.state, { spent: mv.silver, attackerName: `${mv.fromName} (${mv.fromPlayer})`, attackerCity: attEntry.city, target: defEntry.city, targetName: `${mv.toName} (${mv.toPlayer})`, targetOwner: mv.toPlayer, now });
        attEntry.state.reports.unshift(rep);
        if (!rep.success) {
          defEntry.state.reports.unshift({ id: rep.id + "_alert", type: "spy", isSpyReport: true, alert: true, success: false, at: now, timestamp: now, attackerName: `${mv.fromName} (${mv.fromPlayer})`, defenderName: mv.toName, spent: 0, defenderCaveSilver: rep.defenderCaveSilver, chance: rep.chance, attackerWon: true, note: "A foreign spy was caught in your city." });
        }
        continue;
      }
      if (mv.kind === "pvpConquest" && attEntry && defEntry) {
        if (Object.keys(defEntry.state.cities).length <= 1) {
          attEntry.state.reports.unshift({ id: "rep_conq_blk_" + now, at: now, read: false, attackerName: mv.fromName, defenderName: mv.toName, attackerWon: false, luckPct: 0, wallDamaged: 0, loot: { wood: 0, stone: 0, silver: 0 }, note: "Cannot conquer a player's last city. Fleet returned." });
          for (const [u, c] of Object.entries(mv.units || {})) attEntry.city.units[u] = (attEntry.city.units[u] || 0) + c;
          continue;
        }
        const supEntries = db.pvpSupport.filter((x) => x.toCityId === defEntry.city.id);
        const combinedDefUnits = { ...defEntry.city.units };
        for (const x of supEntries) {
          for (const [u, c] of Object.entries(x.units || {})) combinedDefUnits[u] = (combinedDefUnits[u] || 0) + c;
        }
        const defenderProxy = { ...defEntry.city, units: combinedDefUnits };
        const rep = resolveBattle(attEntry.state, {
          attackerName: mv.fromName + " (" + mv.fromPlayer + ")",
          attackerCity: attEntry.city,
          attackerUnits: mv.units,
          defender: defenderProxy,
          defenderName: mv.toName + " (" + mv.toPlayer + ")",
          isSea: mv.isSea,
          now,
          defenderMods: landmarkDefenseMods(defEntry.city),
        });
        defEntry.city.units = defenderProxy.units;
        defEntry.city.resources = defenderProxy.resources;
        awardBattleReputation(rep, attEntry.state, defEntry.state);
        if (rep.attackerWon && !rep.navalBlocked && (rep.survivors?.colony_ship || 0) >= 1) {
          db.pvpSupport = db.pvpSupport.filter((x) => x.toCityId !== defEntry.city.id);
          const siegeSec = Math.max(1, Number(mv.siegeDurationSec) || 7200);
          db.pvpSieges.push({
            id: "siege_" + now + "_" + Math.floor(Math.random() * 999),
            attackerPlayer: mv.fromPlayer,
            attackerCityId: mv.fromCityId,
            attackerName: mv.fromName,
            defenderPlayer: mv.toPlayer,
            defenderCityId: mv.toCityId,
            defenderName: mv.toName,
            units: { ...rep.survivors },
            startedAt: now,
            finishesAt: now + siegeSec * 1000,
          });
          rep.note = "Siege begun on " + mv.toName + "! Holds for " + Math.round(siegeSec / 60) + " min unless broken.";
        }
        attEntry.state.reports.unshift(rep);
        defEntry.state.reports.unshift({ ...rep });
        continue;
      }
      if (mv.kind === "pvpSupport" && defEntry) {
        db.pvpSupport.push({
          id: `psup_${now}_${Math.floor(Math.random() * 999)}`,
          fromPlayer: mv.fromPlayer,
          fromCityId: mv.fromCityId,
          toPlayer: mv.toPlayer,
          toCityId: mv.toCityId,
          units: { ...mv.units },
          stationedAt: now,
        });
        const rep = {
          id: `rep_psup_${now}`,
          at: now,
          read: false,
          attackerName: mv.fromName,
          defenderName: mv.toName,
          attackerWon: true,
          navalBlocked: false,
          luckPct: 0,
          wallDamaged: 0,
          loot: { wood: 0, stone: 0, silver: 0 },
          note: `PvP Support from ${mv.fromPlayer} arrived in ${mv.toName}.`,
        };
        if (attEntry) attEntry.state.reports.unshift(rep);
        defEntry.state.reports.unshift({ ...rep });
      } else if (mv.kind === "pvpAttack" && attEntry && defEntry) {
        // Combine defender city garrison with any stationed PvP support
        const supEntries = db.pvpSupport.filter((s) => s.toCityId === defEntry.city.id);
        const combinedDefUnits = { ...defEntry.city.units };
        for (const s of supEntries) {
          for (const [u, c] of Object.entries(s.units || {})) {
            combinedDefUnits[u] = (combinedDefUnits[u] || 0) + c;
          }
        }
        const defenderProxy = {
          ...defEntry.city,
          units: combinedDefUnits,
        };
        const rep = resolveBattle(attEntry.state, {
          attackerName: `${mv.fromName} (${mv.fromPlayer})`,
          attackerCity: attEntry.city,
          attackerUnits: mv.units,
          defender: defenderProxy,
          defenderName: `${mv.toName} (${mv.toPlayer})`,
          isSea: mv.isSea,
          now,
          defenderMods: landmarkDefenseMods(defEntry.city),
        });
        // Apply surviving defender units back to defender city (and clear lost support)
        defEntry.city.units = defenderProxy.units;
        defEntry.city.resources = defenderProxy.resources;
        if (rep.attackerWon) {
          db.pvpSupport = db.pvpSupport.filter((s) => s.toCityId !== defEntry.city.id);
        }
        awardBattleReputation(rep, attEntry.state, defEntry.state);
        const defRep = { ...rep, reputationGained: rep.reputationDefender || 0 };
        rep.reputationGained = rep.reputationAttacker || 0;
        attEntry.state.reports.unshift(rep);
        defEntry.state.reports.unshift(defRep);

        const hasSurvivors = Object.values(rep.survivors || {}).some((c) => c > 0);
        if (hasSurvivors) {
          const travelMs = Math.max(2000, mv.arrivesAt - mv.departedAt);
          mv.returning = true;
          mv.units = rep.survivors;
          mv.loot = rep.loot;
          mv.returnsAt = now + travelMs;
          remaining.push(mv);
        }
      }
    } else if (mv.returning && mv.returnsAt <= now) {
      changed = true;
      const attEntry = findPlayerCityById(mv.fromCityId);
      if (attEntry) {
        for (const [u, c] of Object.entries(mv.units || {})) {
          if (c > 0) attEntry.city.units[u] = (attEntry.city.units[u] || 0) + c;
        }
        if (mv.loot) {
          const cap = getStorageCap(attEntry.city);
          attEntry.city.resources.wood = Math.min(cap, attEntry.city.resources.wood + (mv.loot.wood || 0));
          attEntry.city.resources.stone = Math.min(cap, attEntry.city.resources.stone + (mv.loot.stone || 0));
          attEntry.city.resources.silver = Math.min(cap, attEntry.city.resources.silver + (mv.loot.silver || 0));
        }
      }
    } else {
      remaining.push(mv);
    }
  }
  db.pvpMovements = remaining;
  return changed;
}

function handlePlayerAction(pName, action, now) {
  if (db.players[pName]) enforceSharedIslandTraits(db.players[pName]);
  const st = db.players[pName];
  if (!st || !action || !action.type) return { ok: false, error: "Invalid action" };
  if (/debug/i.test(String(action.type)) || action.type === "wonders") {
    return { ok: false, error: "Debug shortcuts are disabled on the multiplayer server" };
  }
  tickPlayer(st, now);
  const city = getActiveCity(st);

  // Intercept PvP actions targeting another real player's city
  if (action.type === "donateWonder") {
    if (!db.wonders) db.wonders = createInitialWondersState(now);
    const st = db.players[pName];
    st.wonders = db.wonders;
    const city = getActiveCity(st);
    const res = donateToWonder(st, city, action, now, getAlliedWonderIslands(st));
    if (res.ok) {
      db.wonders = st.wonders;
      saveDb();
      broadcastAllSnapshots();
    }
    return res;
  }

  if (action.type === "spy") {
    const pvpTarget = findPlayerCityById(action.targetId);
    if (pvpTarget && pvpTarget.playerName !== pName) {
      if ((city.buildings.cave?.level ?? 0) < 1) return { ok: false, error: "Build a Cave to train spies" };
      const silver = Math.floor(Number(action.silver) || 0);
      if (silver < SPY_RULES.minSilver) return { ok: false, error: `Spend at least ${SPY_RULES.minSilver} silver` };
      if ((city.caveSilver || 0) < silver) return { ok: false, error: "Not enough silver stored in the Cave" };
      city.caveSilver -= silver;
      const travelSec = Math.min(action.fastTestSec || 999, Math.max(6, computeTravelSec(city, pvpTarget.city, {})));
      db.pvpMovements.push({ id: `pmv_spy_${now}_${Math.floor(Math.random() * 999)}`, kind: "pvpSpy", fromPlayer: pName, fromCityId: city.id, fromName: city.name, toPlayer: pvpTarget.playerName, toCityId: pvpTarget.city.id, toName: pvpTarget.city.name, silver, isSea: city.islandId !== pvpTarget.city.islandId, units: {}, departedAt: now, arrivesAt: now + travelSec * 1000, returning: false });
      saveDb();
      broadcastAllSnapshots();
      return { ok: true, travelSec };
    }
  }

  if (action.type === "conquerCity") {
    const pvpTarget = findPlayerCityById(action.targetId);
    if (pvpTarget && pvpTarget.playerName !== pName) {
      if (Object.keys(pvpTarget.state.cities).length <= 1) {
        return { ok: false, lastCity: true, error: "Cannot conquer a player's last city — they must hold at least 2 cities." };
      }
      if (!city.researched?.conquest) return { ok: false, error: "Research Conquest in the Academy first" };
      if ((city.units.colony_ship || 0) < 1) return { ok: false, error: "Requires 1 Colony Ship" };
      if ((db.pvpSieges || []).some((sg) => sg.defenderCityId === pvpTarget.city.id)) {
        return { ok: false, error: "City is already under siege" };
      }
      const sent = { colony_ship: 1 };
      for (const [u, rawC] of Object.entries(action.units || {})) {
        const c = Math.floor(Number(rawC) || 0);
        if (c > 0 && u !== "colony_ship") {
          if ((city.units[u] || 0) < c) return { ok: false, error: "Not enough " + (UNIT_DEFS[u]?.name || u) };
          sent[u] = c;
        }
      }
      const isSea = city.islandId !== pvpTarget.city.islandId;
      if (isSea && getLandUnitCount(sent) > getTransportCapacity(sent)) {
        return { ok: false, error: "Not enough Transport Boats for sea crossing" };
      }
      for (const [u, c] of Object.entries(sent)) city.units[u] -= c;
      const travelSec = Math.min(action.fastTestSec || 99999, landmarkTravelSec(city, sent, computeTravelSec(city, pvpTarget.city, sent), isSea));
      const siegeDurationSec = Math.max(1, Number(action.fastSiegeSec) || 7200);
      const mv = {
        id: "pmv_conq_" + now + "_" + Math.floor(Math.random() * 999),
        kind: "pvpConquest",
        fromPlayer: pName,
        fromCityId: city.id,
        fromName: city.name,
        toPlayer: pvpTarget.playerName,
        toCityId: pvpTarget.city.id,
        toName: pvpTarget.city.name,
        isSea,
        units: sent,
        siegeDurationSec,
        departedAt: now,
        arrivesAt: now + travelSec * 1000,
        returning: false,
      };
      db.pvpMovements.push(mv);
      saveDb();
      broadcastAllSnapshots();
      return { ok: true, movement: mv, travelSec, siegeDurationSec };
    }
  }

  if (action.type === "breakSiege") {
    const idx = (db.pvpSieges || []).findIndex((sg) => sg.id === action.siegeId || sg.defenderCityId === action.targetCityId);
    if (idx < 0) return { ok: false, error: "No active siege found" };
    const sg = db.pvpSieges[idx];
    const sent = {};
    let total = 0;
    for (const [u, rawC] of Object.entries(action.units || {})) {
      const c = Math.floor(Number(rawC) || 0);
      if (c <= 0) continue;
      if ((city.units[u] || 0) < c) return { ok: false, error: "Not enough " + (UNIT_DEFS[u]?.name || u) };
      sent[u] = c;
      total += c;
    }
    if (total <= 0) return { ok: false, error: "Select at least 1 unit to break the siege" };
    for (const [u, c] of Object.entries(sent)) city.units[u] -= c;
    const siegeProxy = { id: sg.id, name: "Siege on " + sg.defenderName, units: { ...sg.units }, resources: { wood: 0, stone: 0, silver: 0 }, wallLevel: 0 };
    const rep = resolveBattle(st, {
      attackerName: city.name + " (" + pName + ")",
      attackerCity: city,
      attackerUnits: sent,
      defender: siegeProxy,
      defenderName: "Siege of " + sg.attackerPlayer,
      isSea: false,
      now,
    });
    for (const [u, c] of Object.entries(rep.survivors || {})) city.units[u] = (city.units[u] || 0) + c;
    const attState = db.players[sg.attackerPlayer];
    if (rep.attackerWon) {
      db.pvpSieges.splice(idx, 1);
      rep.note = pName + " broke the siege on " + sg.defenderName + "!";
    } else {
      sg.units = siegeProxy.units;
      rep.note = "Failed to break the siege on " + sg.defenderName + ".";
    }
    st.reports.unshift(rep);
    if (attState) attState.reports.unshift({ ...rep });
    saveDb();
    broadcastAllSnapshots();
    return { ok: true, broken: rep.attackerWon, report: rep };
  }

  if (action.type === "sendAttack" || action.type === "sendSupport") {
    const pvpTarget = findPlayerCityById(action.targetId);
    if (pvpTarget && pvpTarget.playerName !== pName) {
      const sent = {};
      let total = 0;
      for (const [u, rawC] of Object.entries(action.units || {})) {
        const c = Math.floor(Number(rawC) || 0);
        if (c <= 0) continue;
        if ((city.units[u] || 0) < c) return { ok: false, error: `Not enough ${UNIT_DEFS[u]?.name || u}` };
        sent[u] = c;
        total += c;
      }
      if (total <= 0) return { ok: false, error: "Select at least 1 unit" };
      const isSea = city.islandId !== pvpTarget.city.islandId;
      if (isSea && getLandUnitCount(sent) > getTransportCapacity(sent)) {
        return { ok: false, error: "Not enough Transport Boats for sea crossing" };
      }
      for (const [u, c] of Object.entries(sent)) city.units[u] -= c;
      const travelSec = Math.min(action.fastTestSec || 999, landmarkTravelSec(city, sent, computeTravelSec(city, pvpTarget.city, sent), isSea));
      const mv = {
        id: `pmv_${now}_${Math.floor(Math.random() * 999)}`,
        kind: action.type === "sendSupport" ? "pvpSupport" : "pvpAttack",
        fromPlayer: pName,
        fromCityId: city.id,
        fromName: city.name,
        toPlayer: pvpTarget.playerName,
        toCityId: pvpTarget.city.id,
        toName: pvpTarget.city.name,
        isSea,
        units: sent,
        departedAt: now,
        arrivesAt: now + travelSec * 1000,
        returning: false,
      };
      db.pvpMovements.push(mv);
      saveDb();
      broadcastAllSnapshots();
      return { ok: true, movement: mv, travelSec };
    }
  }

  // PvP Resource Trade between two real players
  if (action.type === "pvpTrade") {
    const target = findPlayerCityById(action.targetId);
    if (!target || target.playerName === pName) return { ok: false, error: "Unknown player city" };
    const { resource } = action;
    const amount = Math.floor(Number(action.amount) || 0);
    if (!["wood", "stone", "silver"].includes(resource) || amount <= 0 || city.resources[resource] < amount) {
      return { ok: false, error: "Invalid trade" };
    }
    city.resources[resource] -= amount;
    const cap = getStorageCap(target.city);
    target.city.resources[resource] = Math.min(cap, target.city.resources[resource] + amount);
    target.state.social.messages.unshift({
      id: `msg_tr_${now}`,
      from: pName,
      to: target.playerName,
      text: `Sent ${amount} ${resource} to ${target.city.name}!`,
      at: now,
    });
    saveDb();
    broadcastAllSnapshots();
    return { ok: true, amount, resource };
  }

  // Shared Alliances & Private Messages across real players
  if (action.type === "createAlliance") {
    const res = applyAction(st, action, now);
    if (res.ok) {
      db.alliances[res.alliance.id] = res.alliance;
      db.chat.push({ from: "Herald", text: `${pName} founded [${res.alliance.tag}] ${res.alliance.name}!`, at: now });
      saveDb();
      broadcastAllSnapshots();
    }
    return res;
  }
  if (action.type === "joinAlliance") {
    const al = db.alliances[action.allianceId];
    if (!al) return { ok: false, error: "Unknown alliance" };
    if (!al.members.includes(pName)) al.members.push(pName);
    st.social.playerAllianceId = al.id;
    db.chat.push({ from: "Herald", text: `${pName} joined [${al.tag}] ${al.name}!`, at: now });
    saveDb();
    broadcastAllSnapshots();
    return { ok: true, alliance: al };
  }
  if (action.type === "sendAllianceChat") {
    const text = String(action.text || "").trim().slice(0, 180);
    if (!text) return { ok: false, error: "Empty message" };
    db.chat.push({ from: pName, text, at: now });
    if (db.chat.length > 50) db.chat.shift();
    saveDb();
    broadcastAllSnapshots();
    return { ok: true };
  }
  if (action.type === "sendMessage") {
    const to = String(action.to || "").trim();
    const text = String(action.text || "").trim().slice(0, 220);
    if (!to || !text) return { ok: false, error: "Recipient & text required" };
    const msgObj = { id: `pm_${now}`, from: pName, to, text, at: now };
    st.social.messages.unshift(msgObj);
    if (db.players[to]) {
      db.players[to].social.messages.unshift({ ...msgObj });
      sendSnapshot(to);
    }
    saveDb();
    return { ok: true };
  }

  // Standard pure single-city / AI / village action
  projectSharedVillagesToPlayer(pName, st);
  if (action.type === "villageTakeover" || action.type === "unlockVillage") {
    const shared = db.villages.find((v) => v.id === action.villageId);
    if (!shared) return { ok: false, error: "Unknown farming village" };
    const local = Object.values(st.cities || {}).some((c) => c.islandId === shared.islandId);
    if (action.type === "villageTakeover") {
      if (local) return { ok: false, error: "You have a city on this island. Unlock its villages with resources; reputation is for villages on other islands." };
      if ((shared.defenders || 0) > 0) return { ok: false, error: "This village is protected. Raid it successfully to clear its defenders first." };
      if (shared.takenOverBy && shared.takenOverBy !== "player:" + pName) return { ok: false, error: "Another player has already taken over this village." };
    } else if (!local) {
      return { ok: false, error: "You need a city on this island to unlock villages with resources. On other islands, use reputation to take them over." };
    }
  }
  const result = applyAction(st, action, now);
  if (result.ok && action.type === "chooseStartingIsland" && result.previousSpotId !== result.spotId) {
    const previous = db.colonySpots.find((s) => s.id === result.previousSpotId);
    if (previous && previous.claimedBy === "player:" + pName) previous.claimedBy = null;
  }
  const sharedVillageChanged = result.ok && commitSharedVillagesFromPlayer(pName, st);
  ensureSharedWonders(now);
  if (result.ok) {
    saveDb();
    if (action.type === "chooseStartingIsland") broadcastAllSnapshots();
    if (sharedVillageChanged && (action.type === "villageTakeover" || action.type === "unlockVillage" || action.type === "foundVillage" || action.type === "villageUpgrade" || action.type === "raidVillage")) {
      broadcastAllSnapshots();
    }
  }
  return result;
}

const server = http.createServer((req, res) => {
  res.setHeader("Access-Control-Allow-Origin", "*");
  if (req.url === "/health") {
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ ok: true, players: Object.keys(db.players).length, pvpMovements: db.pvpMovements.length }));
    return;
  }
  res.writeHead(200, { "Content-Type": "text/plain" });
  res.end("Crotopia Shared-World Authoritative Multiplayer Server");
});

attachWebSocket(server, (client) => {
  allClients.add(client);
  let boundName = null;

  client.on("message", (raw) => {
    let msg;
    try { msg = JSON.parse(raw); } catch { client.send({ type: "error", error: "Invalid JSON" }); return; }
    const now = Date.now();

    if (msg.type === "login") {
      boundName = getOrCreatePlayer(msg.name, now).playerName;
      ensureSharedWonders(now);
      if (!socketsByPlayer.has(boundName)) socketsByPlayer.set(boundName, new Set());
      socketsByPlayer.get(boundName).add(client);
      tickPlayer(db.players[boundName], now);
      tickPvpMovements(now);
      broadcastAllSnapshots();
      return;
    }
    if (!boundName) { client.send({ type: "error", error: "Must login first" }); return; }

    if (msg.type === "action") {
      const result = handlePlayerAction(boundName, msg.action, now);
      syncSharedIntoPlayerState(boundName);
      client.send({ type: "actionResult", requestId: msg.requestId, result, state: db.players[boundName] });
      return;
    }

    if (msg.type === "debugGrant" && process.env.CROTOPIA_TEST === "1" && boundName && db.players[boundName]) {
      const st = db.players[boundName];
      const city = getActiveCity(st);
      if (msg.units) Object.assign(city.units, msg.units);
      if (msg.researched) Object.assign(city.researched, msg.researched);
      if (msg.resources) Object.assign(city.resources, msg.resources);
      if (typeof msg.reputation === "number") st.reputation = msg.reputation;
      if (msg.clearVillageCooldown) {
        st.villageCooldowns = st.villageCooldowns || {};
        st.villageCooldowns[msg.clearVillageCooldown] = 0;
        for (const v of st.world.villages) if (v.id === msg.clearVillageCooldown) v.cooldownUntil = 0;
      }
      saveDb();
      broadcastAllSnapshots();
      return;
    }
    if (msg.type === "tickNow") {
      // Used by tests to verify deterministic timestamp resolution without waiting minutes
      const targetNow = Number(msg.now) || now;
      for (const st of Object.values(db.players)) tickPlayer(st, targetNow);
      if (db.wonders?.winner) saveDb();
      if (tickPvpMovements(targetNow)) saveDb();
      broadcastAllSnapshots();
    }
  });

  client.on("close", () => {
    allClients.delete(client);
    if (boundName && socketsByPlayer.has(boundName)) {
      socketsByPlayer.get(boundName).delete(client);
    }
  });
});

setInterval(() => {
  const now = Date.now();
  let dirty = tickPvpMovements(now);
  for (const [pName, st] of Object.entries(db.players)) {
    if (!socketsByPlayer.get(pName)?.size) continue;
    const res = tickPlayer(st, now);
    if (res.completedBuilds.length || res.trainedUnits.length || res.completedResearch.length || res.newReports.length || res.wonderEvents?.length) {
      dirty = true;
      sendSnapshot(pName);
    }
  }
  if (dirty) {
    saveDb();
    broadcastAllSnapshots();
  }
}, 1500);

server.listen(PORT, () => {
  console.log(`Crotopia shared-world server listening on http://localhost:${PORT}`);
});
