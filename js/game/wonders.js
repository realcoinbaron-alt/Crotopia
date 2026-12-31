import { WONDER_CONFIG, WONDER_DEFS, WONDER_BY_ID, getWonderStageCost, getWonderStageDurationSec } from "./data/wonders.js";
import { nextRandom } from "./rng.js";
import { computeRankings } from "./rankings.js";

export function createInitialWondersState(now = Date.now()) {
  const sites = {};
  for (const w of WONDER_DEFS) {
    sites[w.id] = {
      id: w.id,
      islandId: w.islandId,
      ownerAllianceId: null,
      ownerAllianceName: null,
      stage: 0,
      donated: { wood: 0, stone: 0, silver: 0 },
      buildEndsAt: null,
      completedAt: null,
    };
  }
  return {
    worldStartedAt: now,
    unlocked: false,
    unlockedAt: null,
    lastAiWonderTickAt: now,
    sites,
    winner: null,
    hallOfFame: [],
  };
}

export function getWonderUnlockProgress(state, now = Date.now()) {
  const start = state.wonders?.worldStartedAt ?? state.createdAt ?? now;
  const rankings = computeRankings(state, state.world?.rankings || null);
  const top = rankings.alliances[0];
  return {
    remainingMs: Math.max(0, start + WONDER_CONFIG.unlockAfterMs - now),
    topAllianceName: top?.name || null,
    topAlliancePoints: top?.points || 0,
    requiredPoints: WONDER_CONFIG.unlockAlliancePoints,
  };
}

function clearWonderProgress(wonders, now) {
  wonders.sites = createInitialWondersState(wonders.worldStartedAt ?? now).sites;
  wonders.winner = null;
  wonders.hallOfFame = [];
}

export function migrateWonders(state, now = Date.now(), oldVersion = 13) {
  if (!state.wonders || typeof state.wonders !== "object") {
    state.wonders = createInitialWondersState(typeof state.createdAt === "number" ? state.createdAt : now);
  }
  const w = state.wonders;
  if (typeof w.worldStartedAt !== "number") w.worldStartedAt = state.createdAt ?? now;
  const base = createInitialWondersState(w.worldStartedAt);
  w.sites = { ...base.sites, ...(w.sites || {}) };
  w.hallOfFame = Array.isArray(w.hallOfFame) ? w.hallOfFame : [];
  w.winner = w.winner || null;

  if (oldVersion < 14 && w.unlocked && !w.debug) {
    const timeOK = typeof w.unlockedAt === "number" && w.unlockedAt >= w.worldStartedAt + WONDER_CONFIG.unlockAfterMs;
    const pointsOK = getWonderUnlockProgress(state, now).topAlliancePoints >= WONDER_CONFIG.unlockAlliancePoints;
    if (!timeOK && !pointsOK) {
      w.unlocked = false;
      w.unlockedAt = null;
    }
  }

  if (!w.unlocked) {
    clearWonderProgress(w, now);
    w.unlocked = false;
    w.unlockedAt = null;
    w.lastAiWonderTickAt = now;
  } else {
    for (const [id, site] of Object.entries(w.sites)) {
      const ai = String(site.ownerAllianceId || "").startsWith("ai_");
      const premature =
        (typeof site.firstProgressAt === "number" && site.firstProgressAt < w.unlockedAt) ||
        (typeof site.completedAt === "number" && site.completedAt < w.unlockedAt);
      if (oldVersion < 14 && ai && (premature || w.unlockedAt == null)) w.sites[id] = base.sites[id];
    }
    if (typeof w.lastAiWonderTickAt !== "number" || (typeof w.unlockedAt === "number" && w.lastAiWonderTickAt < w.unlockedAt)) {
      w.lastAiWonderTickAt = w.unlockedAt ?? now;
    }
  }
  return w;
}

export function checkWonderUnlock(state, now = Date.now()) {
  if (!state.wonders) state.wonders = createInitialWondersState(state.createdAt ?? now);
  const w = state.wonders;
  if (w.unlocked) return true;

  let unlockAt = null;
  if (now - w.worldStartedAt >= WONDER_CONFIG.unlockAfterMs) {
    unlockAt = w.worldStartedAt + WONDER_CONFIG.unlockAfterMs;
  } else {
    const rankings = computeRankings(state, state.world?.rankings || null);
    if ((rankings.alliances[0]?.points || 0) >= WONDER_CONFIG.unlockAlliancePoints) unlockAt = now;
  }
  if (unlockAt !== null) {
    clearWonderProgress(w, now);
    w.unlocked = true;
    w.unlockedAt = unlockAt;
    w.lastAiWonderTickAt = unlockAt;
    return true;
  }
  return false;
}

export function getPlayerAllianceInfo(state) {
  const id = state.social?.playerAllianceId;
  if (!id) return null;
  const al = state.social?.alliances?.[id];
  return al ? { id: al.id, name: al.name } : null;
}

export function playerOwnsCityOnIsland(state, islandId) {
  return Object.values(state.cities || {}).some((c) => c.islandId === islandId);
}

export function canDonateToWonder(state, wonderId, now = Date.now(), alliedIslands = []) {
  if (!state.wonders?.unlocked) return { ok: false, error: "Age of Wonders has not unlocked yet" };
  if (state.wonders.winner) return { ok: false, error: `World already won by ${state.wonders.winner.allianceName}` };
  const def = WONDER_BY_ID[wonderId];
  const site = state.wonders.sites?.[wonderId];
  if (!def || !site) return { ok: false, error: "Unknown wonder" };
  if (site.stage >= WONDER_CONFIG.maxStage) return { ok: false, error: "Wonder already completed" };
  if (site.buildEndsAt && site.buildEndsAt > now) return { ok: false, error: "Stage construction already in progress" };

  const ally = getPlayerAllianceInfo(state);
  if (!ally) return { ok: false, error: "Join or found an Alliance first to build Wonders" };
  if (!playerOwnsCityOnIsland(state, def.islandId) && !alliedIslands.includes(def.islandId)) {
    const islandName = state.world?.islands?.find((i) => i.id === def.islandId)?.name || def.islandId.replace("isl_", "");
    return { ok: false, error: `Your alliance must own a city on ${islandName}` };
  }
  if (site.ownerAllianceId && site.ownerAllianceId !== ally.id) {
    return { ok: false, error: `Controlled by ${site.ownerAllianceName}` };
  }
  return { ok: true, ally, site, def };
}

export function donateToWonder(state, activeCity, { wonderId, wood = 0, stone = 0, silver = 0 }, now = Date.now(), alliedIslands = []) {
  checkWonderUnlock(state, now);
  const check = canDonateToWonder(state, wonderId, now, alliedIslands);
  if (!check.ok) return check;
  for (const amount of [wood, stone, silver]) {
    if (typeof amount !== "number" || !Number.isFinite(amount) || amount < 0) return { ok: false, error: "Invalid donation amount" };
  }
  const { ally, site } = check;

  const cost = getWonderStageCost(site.stage + 1);
  const needW = Math.max(0, cost.wood - site.donated.wood);
  const needSt = Math.max(0, cost.stone - site.donated.stone);
  const needSi = Math.max(0, cost.silver - site.donated.silver);

  const dw = Math.min(needW, Math.floor(activeCity.resources.wood), Math.max(0, Math.floor(wood)));
  const dst = Math.min(needSt, Math.floor(activeCity.resources.stone), Math.max(0, Math.floor(stone)));
  const dsi = Math.min(needSi, Math.floor(activeCity.resources.silver), Math.max(0, Math.floor(silver)));

  if (dw + dst + dsi <= 0) return { ok: false, error: "Not enough resources to donate" };

  activeCity.resources.wood -= dw;
  activeCity.resources.stone -= dst;
  activeCity.resources.silver -= dsi;

  site.ownerAllianceId = ally.id;
  site.ownerAllianceName = ally.name;
  site.donated.wood += dw;
  site.donated.stone += dst;
  site.donated.silver += dsi;

  let startedBuild = false;
  if (site.donated.wood >= cost.wood && site.donated.stone >= cost.stone && site.donated.silver >= cost.silver) {
    const dur = getWonderStageDurationSec(site.stage + 1);
    site.buildEndsAt = now + dur * 1000;
    startedBuild = true;
  }
  return { ok: true, donated: { wood: dw, stone: dst, silver: dsi }, startedBuild, site };
}

export function checkWonderVictory(wonders, now = Date.now()) {
  if (!wonders || wonders.winner) return wonders?.winner || null;
  const counts = new Map();
  for (const site of Object.values(wonders.sites || {})) {
    if (site.stage >= WONDER_CONFIG.maxStage && site.ownerAllianceId) {
      const cur = counts.get(site.ownerAllianceId) || { id: site.ownerAllianceId, name: site.ownerAllianceName, count: 0 };
      cur.count += 1;
      counts.set(site.ownerAllianceId, cur);
    }
  }
  for (const entry of counts.values()) {
    if (entry.count >= WONDER_CONFIG.wondersToWin) {
      const win = {
        allianceId: entry.id,
        allianceName: entry.name,
        wondersCompleted: entry.count,
        wonAt: now,
      };
      wonders.winner = win;
      wonders.hallOfFame = wonders.hallOfFame || [];
      wonders.hallOfFame.unshift({
        worldName: "Aegean World I",
        allianceName: win.allianceName,
        wondersCompleted: win.wondersCompleted,
        wonAt: now,
      });
      return win;
    }
  }
  return null;
}

export function tickWonders(state, now = Date.now(), { skipAi = false } = {}) {
  const events = [];
  if (!state.wonders) state.wonders = createInitialWondersState(now);
  checkWonderUnlock(state, now);
  if (!state.wonders.unlocked) {
    const w = state.wonders;
    const fresh = createInitialWondersState(w.worldStartedAt);
    for (const [id, site] of Object.entries(w.sites || {})) {
      if (site.stage || site.ownerAllianceId || site.ownerAllianceName || site.buildEndsAt ||
          Object.values(site.donated || {}).some((n) => n)) {
        w.sites[id] = fresh.sites[id];
      }
    }
    w.lastAiWonderTickAt = now;
    return events;
  }
  if (state.wonders.winner) return events;

  // 1. Complete any finished timestamped wonder stage builds
  for (const site of Object.values(state.wonders.sites)) {
    if (site.buildEndsAt && now >= site.buildEndsAt) {
      site.stage = Math.min(WONDER_CONFIG.maxStage, site.stage + 1);
      site.buildEndsAt = null;
      site.donated = { wood: 0, stone: 0, silver: 0 };
      if (site.stage >= WONDER_CONFIG.maxStage) site.completedAt = now;
      events.push({ kind: "stageComplete", wonderId: site.id, stage: site.stage, allianceName: site.ownerAllianceName });
    }
  }

  // 2. Deterministic AI alliance competition (never touches player's home island Lighthouse)
  if (!skipAi) {
    const aiAlliances = [
      { id: "ai_delian", name: "Delian League", pref: ["pyramid", "zeus"] },
      { id: "ai_aegean", name: "Aegean Traders", pref: ["gardens", "colossus"] },
      { id: "ai_spartan", name: "Spartan Phalanx", pref: ["artemis", "mausoleum"] },
    ];
    let lastAi = Math.max(state.wonders.lastAiWonderTickAt || now, state.wonders.unlockedAt || 0);
    const available = Math.max(0, Math.floor((now - lastAi) / WONDER_CONFIG.aiTickIntervalMs));
    const steps = Math.min(WONDER_CONFIG.aiMaxCatchupSteps, available);
    if (available > steps) lastAi += (available - steps) * WONDER_CONFIG.aiTickIntervalMs;
    for (let i = 0; i < steps; i++) {
      lastAi += WONDER_CONFIG.aiTickIntervalMs;
      for (const pending of Object.values(state.wonders.sites)) {
        if (pending.buildEndsAt && lastAi >= pending.buildEndsAt) {
          const endedAt = pending.buildEndsAt;
          pending.stage = Math.min(WONDER_CONFIG.maxStage, pending.stage + 1);
          pending.buildEndsAt = null;
          pending.donated = { wood: 0, stone: 0, silver: 0 };
          if (pending.stage >= WONDER_CONFIG.maxStage) pending.completedAt = endedAt;
          events.push({ kind: "stageComplete", wonderId: pending.id, stage: pending.stage, allianceName: pending.ownerAllianceName });
        }
      }
      if (checkWonderVictory(state.wonders, lastAi)) {
        lastAi = now;
        break;
      }
      const pick = aiAlliances[Math.floor(nextRandom(state) * aiAlliances.length)];
      const targetId = pick.pref[Math.floor(nextRandom(state) * pick.pref.length)];
      const site = state.wonders.sites[targetId];
      if (!site || site.stage >= WONDER_CONFIG.maxStage || site.buildEndsAt) continue;
      if (site.ownerAllianceId && site.ownerAllianceId !== pick.id) continue;
      site.ownerAllianceId = pick.id;
      site.ownerAllianceName = pick.name;
      const cost = getWonderStageCost(site.stage + 1);
      site.donated.wood = Math.min(cost.wood, site.donated.wood + Math.round(cost.wood * 0.4));
      site.donated.stone = Math.min(cost.stone, site.donated.stone + Math.round(cost.stone * 0.4));
      site.donated.silver = Math.min(cost.silver, site.donated.silver + Math.round(cost.silver * 0.4));
      if (site.donated.wood >= cost.wood && site.donated.stone >= cost.stone && site.donated.silver >= cost.silver) {
        site.buildEndsAt = lastAi + getWonderStageDurationSec(site.stage + 1) * 1000;
      }
    }
    state.wonders.lastAiWonderTickAt = lastAi;
  }

  const win = checkWonderVictory(state.wonders, now);
  if (win) events.push({ kind: "worldWon", winner: win });
  return events;
}

export function getWonderStandings(state) {
  if (!state.wonders?.unlocked) return [];
  const sites = Object.values(state.wonders?.sites || {});
  const selfAllyId = state.social?.playerAllianceId || null;
  const map = new Map();
  for (const s of sites) {
    if (!s.ownerAllianceId) continue;
    let row = map.get(s.ownerAllianceId);
    if (!row) {
      row = {
        id: s.ownerAllianceId,
        name: s.ownerAllianceName || "Alliance",
        completed: 0,
        totalStages: 0,
        isSelf: s.ownerAllianceId === selfAllyId,
      };
      map.set(s.ownerAllianceId, row);
    }
    if (s.stage >= WONDER_CONFIG.maxStage) row.completed += 1;
    row.totalStages += s.stage;
  }
  return [...map.values()].sort((a, b) => b.completed - a.completed || b.totalStages - a.totalStages);
}
