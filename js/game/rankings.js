import { UNIT_DEFS } from "./data/units.js";

/**
 * Pure deterministic scoring & leaderboard computation.
 * Shared identically by the browser client and the Node authoritative server.
 */

export function computeCityPoints(city) {
  if (!city) return 0;
  let pts = 250; // Base city founding value
  for (const lvl of Object.values(city.buildings || {})) {
    const n = Number(typeof lvl === "object" ? lvl?.level : lvl) || 0;
    if (n > 0) pts += n * 35 + n * n * 18;
  }
  for (const [uid, cnt] of Object.entries(city.units || {})) {
    const n = Number(cnt) || 0;
    if (n > 0) {
      const def = UNIT_DEFS[uid];
      pts += n * ((def?.pop || 1) * 8);
    }
  }
  pts += (city.researched?.length || 0) * 90;
  return Math.round(pts);
}

export function computePlayerPoints(state) {
  if (!state) return 0;
  const cities = Object.values(state.cities || {});
  return cities.reduce((sum, c) => sum + computeCityPoints(c), 0);
}

function getAiAllianceName(aiId) {
  if (aiId.includes("sparta") || aiId.includes("mykonos")) return "Spartan Phalanx";
  if (aiId.includes("corinth") || aiId.includes("rhodes")) return "Aegean Traders";
  return "Delian League";
}

function estimateAiPoints(ai) {
  const unitPts = Object.entries(ai.units || {}).reduce((s, [u, c]) => s + (c || 0) * ((UNIT_DEFS[u]?.pop || 1) * 8), 0);
  const base = 320 + (ai.level || 1) * 260 + (ai.wallLevel || 0) * 95 + unitPts;
  return Math.round(base);
}

export function computeRankings(state, serverRankings = null) {
  const selfName = state.playerName || "Archon";
  const selfPts = computePlayerPoints(state);
  const selfCities = Object.values(state.cities || {});
  const selfHome = selfCities[0] || { id: "city_1", x: 0, z: 0 };
  const selfAlliance = (state.social?.playerAllianceId && state.social?.alliances?.[state.social.playerAllianceId]?.name) || state.social?.alliance?.name || "—";
  const selfAtk = Math.round(state.stats?.attackFightPoints || 0);
  const selfDef = Math.round(state.stats?.defenseFightPoints || 0);
  const questsDone = Object.values(state.quests || {}).filter((q) => q.claimed).length;

  const playersMap = new Map();

  // If server provided live rankings for real players, seed from them first
  if (serverRankings?.players?.length) {
    for (const p of serverRankings.players) {
      playersMap.set(p.name, {
        ...p,
        isSelf: p.name === selfName,
      });
    }
  }

  // Always include/update local player
  playersMap.set(selfName, {
    id: `player:${selfName}`,
    name: selfName,
    alliance: selfAlliance,
    cities: selfCities.length,
    points: selfPts,
    reputation: Math.round((Number(state.reputation) || 0) * 10) / 10,
    attackPoints: selfAtk,
    defensePoints: selfDef,
    seasonPoints: Math.round(selfPts * 0.4 + selfAtk * 2 + selfDef * 2 + questsDone * 120),
    targetCityId: selfHome.id,
    x: selfHome.x || 0,
    z: selfHome.z || 0,
    isSelf: true,
    isRealPlayer: true,
  });

  // Include any visible rival playerCities if not already in serverRankings
  for (const rc of Object.values(state.world?.playerCities || {})) {
    if (!playersMap.has(rc.playerName)) {
      const pts = 500 + (rc.wallLevel || 0) * 110 + (rc.points || 420);
      playersMap.set(rc.playerName, {
        id: `player:${rc.playerName}`,
        name: rc.playerName,
        alliance: rc.alliance || "—",
        cities: 1,
        points: pts,
        reputation: Math.round((Number(rc.reputation) || 0) * 10) / 10,
        attackPoints: rc.attackPoints || 80,
        defensePoints: rc.defensePoints || 60,
        seasonPoints: Math.round(pts * 0.4 + (rc.attackPoints || 80) * 2),
        targetCityId: rc.id,
        x: rc.x,
        z: rc.z,
        isSelf: false,
        isRealPlayer: true,
      });
    }
  }

  // Include AI cities as ranked rivals so single-player & small servers feel alive
  for (const ai of Object.values(state.world?.aiCities || {})) {
    const pts = estimateAiPoints(ai);
    const atk = Math.round((ai.level || 1) * 135 + (ai.units?.hoplite || 0) * 14);
    const def = Math.round((ai.level || 1) * 115 + (ai.wallLevel || 0) * 65);
    playersMap.set(ai.id, {
      id: ai.id,
      name: ai.name,
      alliance: getAiAllianceName(ai.id),
      cities: 1,
      points: pts,
      reputation: 0,
      attackPoints: atk,
      defensePoints: def,
      seasonPoints: Math.round(pts * 0.4 + atk * 1.6 + def * 1.4),
      targetCityId: ai.id,
      x: ai.x,
      z: ai.z,
      isSelf: false,
      isRealPlayer: false,
    });
  }

  const allPlayers = [...playersMap.values()];

  const players = [...allPlayers].sort((a, b) => b.points - a.points);
  const attackers = [...allPlayers].sort((a, b) => b.attackPoints - a.attackPoints);
  const defenders = [...allPlayers].sort((a, b) => b.defensePoints - a.defensePoints);
  const season = [...allPlayers].sort((a, b) => b.seasonPoints - a.seasonPoints);

  // Aggregate Alliances
  const allyMap = new Map();
  for (const p of allPlayers) {
    if (!p.alliance || p.alliance === "—") continue;
    let a = allyMap.get(p.alliance);
    if (!a) {
      a = {
        id: `ally:${p.alliance}`,
        name: p.alliance,
        members: 0,
        cities: 0,
        points: 0,
        isSelf: false,
        targetCityId: p.targetCityId,
        x: p.x,
        z: p.z,
      };
      allyMap.set(p.alliance, a);
    }
    a.members += 1;
    a.cities += p.cities;
    a.points += p.points;
    if (p.isSelf) a.isSelf = true;
  }
  const alliances = [...allyMap.values()].sort((a, b) => b.points - a.points);

  return { players, alliances, attackers, defenders, season };
}

export function buildServerRankings(db) {
  const players = [];
  for (const [pName, st] of Object.entries(db.players || {})) {
    const cities = Object.values(st.cities || {});
    const home = cities[0] || { id: "city_1", x: 0, z: 0 };
    const pts = computePlayerPoints(st);
    const atk = Math.round(st.stats?.attackFightPoints || 0);
    const def = Math.round(st.stats?.defenseFightPoints || 0);
    const questsDone = Object.values(st.quests || {}).filter((q) => q.claimed).length;
    players.push({
      id: `player:${pName}`,
      name: pName,
      alliance: (st.social?.playerAllianceId && st.social?.alliances?.[st.social.playerAllianceId]?.name) || st.social?.alliance?.name || "—",
      cities: cities.length,
      points: pts,
      reputation: Math.round((Number(st.reputation) || 0) * 10) / 10,
      attackPoints: atk,
      defensePoints: def,
      seasonPoints: Math.round(pts * 0.4 + atk * 2 + def * 2 + questsDone * 120),
      targetCityId: home.id,
      x: home.x || 0,
      z: home.z || 0,
      isRealPlayer: true,
    });
  }
  players.sort((a, b) => b.points - a.points);
  return { players };
}
