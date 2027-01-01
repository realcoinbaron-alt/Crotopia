import { WONDER_CONFIG, getWonderStageCost } from "../js/game/data/wonders.js";
import { getWonderStandings } from "../js/game/wonders.js";
import { computePlayerPoints, computeRankings, buildServerRankings } from "../js/game/rankings.js";
import test from "node:test";
import assert from "node:assert/strict";
import {
  STATE_VERSION,
  applyAction,
  createInitialState,
  getActiveCity,
  migrate,
  tickState,
} from "../js/game/state.js";
import { nextRandom } from "../js/game/rng.js";
import { getPopulationStats, getStorageCap } from "../js/game/production.js";

test("Schema migration upgrades legacy v1 save cleanly to latest version", () => {
  const t0 = 1700000000000;
  const legacyV1 = {
    version: 1,
    cityName: "LegacyPolis",
    resources: { wood: 400, stone: 350, silver: 300 },
    buildings: { senate: { level: 3 }, barracks: { level: 2 } },
    buildQueue: [],
    quests: {},
  };
  const m = migrate(legacyV1, t0);
  assert.equal(m.version, STATE_VERSION);
  const city = getActiveCity(m);
  assert.equal(city.name, "LegacyPolis");
  assert.equal(city.buildings.senate.level, 3);
  assert.equal(city.buildings.warehouse.level, 0);
  assert.ok(m.world.islands.length >= 9);
  assert.ok(m.social.alliances.al_delian);
});

test("Seeded RNG produces identical sequences for identical seeds", () => {
  const s1 = createInitialState(1700000000000, 999111);
  const s2 = createInitialState(1700000000000, 999111);
  const seq1 = [nextRandom(s1), nextRandom(s1), nextRandom(s1)];
  const seq2 = [nextRandom(s2), nextRandom(s2), nextRandom(s2)];
  assert.deepEqual(seq1, seq2);
});

test("Offline timestamp catch-up completes buildings, land units, naval ships, and research", () => {
  const t0 = 1700000000000;
  const s = createInitialState(t0);
  const city = getActiveCity(s);
  city.buildings.academy.level = 3;
  city.resources = { wood: 1500, stone: 1500, silver: 1500 };

  assert.equal(applyAction(s, { type: "upgrade", building: "warehouse" }, t0).ok, true);
  assert.equal(applyAction(s, { type: "recruit", unit: "slinger", count: 4 }, t0).ok, true);
  assert.equal(applyAction(s, { type: "buildShip", unit: "transport", count: 2 }, t0).ok, true);
  assert.equal(applyAction(s, { type: "research", techId: "ceramics" }, t0).ok, true);

  // Fast-forward 2 minutes offline
  tickState(s, t0 + 120000);
  assert.equal(city.buildings.warehouse.level, 1);
  assert.equal(city.units.slinger, 4);
  assert.equal(city.units.transport, 2);
  assert.equal(city.researched.ceramics, true);
  assert.ok(getStorageCap(city) >= 3500);
});

test("Gods, Favor accumulation, Spells, and Mythical units work deterministically", () => {
  const t0 = 1700000000000;
  const s = createInitialState(t0);
  const city = getActiveCity(s);
  assert.equal(applyAction(s, { type: "chooseGod", godId: "athena" }, t0).ok, true);
  tickState(s, t0 + 180000); // +3 min favor
  assert.ok(city.favor >= 60);
  const before = Object.values(city.units).reduce((a, b) => a + b, 0);
  assert.equal(applyAction(s, { type: "castSpell", spellId: "patroness" }, t0 + 180000).ok, true);
  const after = Object.values(city.units).reduce((a, b) => a + b, 0);
  assert.equal(after - before, 4);
});

test("Farming Villages, Combat, Social, and Conquest + Multi-City flow end-to-end", () => {
  const t0 = 1700000000000;
  const s = createInitialState(t0);
  const city = getActiveCity(s);

  // Village demand & trade
  assert.equal(applyAction(s, { type: "unlockVillage", villageId: "v_delos_1" }, t0).ok, true);
  assert.equal(applyAction(s, { type: "villageDemand", villageId: "v_delos_1" }, t0).ok, true);
  assert.equal(applyAction(s, { type: "villageTrade", villageId: "v_delos_1", amount: 50 }, t0).ok, true);

  // Alliance, chat, PM, market trade
  assert.equal(applyAction(s, { type: "createAlliance", name: "Cronos", tag: "CRO" }, t0).ok, true);
  assert.equal(applyAction(s, { type: "sendAllianceChat", text: "Rally!" }, t0).ok, true);
  assert.equal(applyAction(s, { type: "sendMessage", to: "Pericles", text: "Hail!" }, t0).ok, true);
  city.buildings.marketplace.level = 1;
  assert.equal(applyAction(s, { type: "marketTrade", give: "stone", receive: "wood", amount: 50 }, t0).ok, true);

  // Sea attack without transports rejected
  city.units.hoplite = 25;
  const blocked = applyAction(s, { type: "sendAttack", targetId: "ai_corinth", units: { hoplite: 25 } }, t0);
  assert.equal(blocked.ok, false);

  // Land attack on same-island AI city succeeds and returns with loot
  const atk = applyAction(s, { type: "sendAttack", targetId: "ai_sparta", units: { hoplite: 25 } }, t0);
  assert.equal(atk.ok, true);
  tickState(s, t0 + 900000);
  assert.ok(s.reports.length >= 1);
  assert.equal(s.reports[0].attackerWon, true);

  // Colony founding + switching cities
  city.units.colony_ship = 1;
  const fnd = applyAction(s, { type: "foundCity", spotId: "spot_santorini_1", name: "Santorini Polis" }, t0 + 900000);
  assert.equal(fnd.ok, true);
  tickState(s, t0 + 900000 + 6000000);
  const cityIds = Object.keys(s.cities);
  assert.equal(cityIds.length, 2);
  assert.equal(applyAction(s, { type: "switchCity", cityId: cityIds[1] }, t0 + 900000 + 6000000).ok, true);
  assert.equal(getActiveCity(s).name, "Santorini Polis");
  assert.ok(getPopulationStats(getActiveCity(s)).max > 0);
});

test("Support movements station troops and Recall returns them safely", () => {
  const t0 = 1700000000000;
  const s = createInitialState(t0);
  const city = getActiveCity(s);
  city.units.hoplite = 10;

  const r1 = applyAction(s, { type: "sendSupport", targetId: "ai_sparta", units: { hoplite: 6 } }, t0);
  assert.equal(r1.ok, true);
  assert.equal(city.units.hoplite, 4);

  tickState(s, t0 + 900000);
  assert.equal(s.stationedSupport.length, 1);
  const supId = s.stationedSupport[0].id;

  const r2 = applyAction(s, { type: "recallSupport", supportId: supId }, t0 + 900000);
  assert.equal(r2.ok, true);
  assert.equal(s.stationedSupport.length, 0);

  tickState(s, t0 + 1800000);
  assert.equal(city.units.hoplite, 10);
});

test("Home-island village raid resolves deterministically, updates quest stats, and has 14 large islands with 6 villages & 12 spots each", () => {
  const t0 = 1700000000000;
  const s = createInitialState(t0);
  assert.ok(s.world.islands.length >= 14);
  assert.equal(s.world.villages.length, s.world.islands.length * 6);
  assert.equal(s.world.colonySpots.length, s.world.islands.length * 12);
  const city = getActiveCity(s);
  city.units.hoplite = 8;

  const r = applyAction(s, { type: "raidVillage", villageId: "v_delos_1", units: { hoplite: 6 } }, t0);
  assert.equal(r.ok, true);
  assert.equal(s.stats.raidedCount, 1);
  assert.equal(s.quests.q_raid_village.completed, true);

  tickState(s, t0 + 60000);
  assert.ok(s.reports.some((rep) => rep.isVillageRaid && rep.attackerWon));
});

test("Rankings compute Players, Alliances, Attackers, Defenders, Season & Server broadcast", () => {
  const t0 = 1700000000000;
  const s = createInitialState(t0);
  s.playerName = "CoinBaron";
  s.stats.attackFightPoints = 240;
  s.stats.defenseFightPoints = 110;
  applyAction(s, { type: "createAlliance", name: "Cronos Phalanx" }, t0);

  const pts = computePlayerPoints(s);
  assert.ok(pts > 400);

  const srvRank = buildServerRankings({ players: { CoinBaron: s } });
  assert.equal(srvRank.players.length, 1);
  assert.equal(srvRank.players[0].name, "CoinBaron");

  const r = computeRankings(s, srvRank);
  assert.ok(r.players.some((p) => p.isSelf && p.name === "CoinBaron"));
  assert.ok(r.alliances.some((a) => a.isSelf && a.name === "Cronos Phalanx"));
  assert.ok(r.attackers.some((p) => p.isSelf && p.attackPoints === 240));
  assert.ok(r.defenders.some((p) => p.isSelf && p.defensePoints === 110));
  assert.ok(r.season.length >= 2);
});

test("Wonders of the World: unlock, island validation, timestamped stages, AI race, and 4-wonder victory + Hall of Fame", () => {
  const t0 = 1700000000000;
  const s = createInitialState(t0);
  // Before unlock -> cannot donate
  applyAction(s, { type: "createAlliance", name: "Olympian Builders" }, t0);
  let r = applyAction(s, { type: "donateWonder", wonderId: "lighthouse", wood: 100, stone: 100, silver: 100 }, t0);
  assert.equal(r.ok, false);

  // Unlock via world time elapsed
  const tUnlock = t0 + WONDER_CONFIG.unlockAfterMs + 1000;
  tickState(s, tUnlock);
  assert.equal(s.wonders.unlocked, true);

  // Must own a city on wonder island (player owns Delos -> lighthouse OK, Crete -> pyramid rejected)
  const badIsland = applyAction(s, { type: "donateWonder", wonderId: "pyramid", wood: 100, stone: 100, silver: 100 }, tUnlock);
  assert.equal(badIsland.ok, false);

  // Donate full Stage 1 cost to Lighthouse on Delos
  const city = getActiveCity(s);
  const c1 = getWonderStageCost(1);
  city.resources = { wood: c1.wood + 50, stone: c1.stone + 50, silver: c1.silver + 50 };
  r = applyAction(s, { type: "donateWonder", wonderId: "lighthouse", wood: c1.wood, stone: c1.stone, silver: c1.silver }, tUnlock);
  assert.equal(r.ok, true);
  assert.equal(r.startedBuild, true);
  assert.ok(s.wonders.sites.lighthouse.buildEndsAt > tUnlock);

  // Advance timestamp past build completion -> Stage 1 done!
  const tDone = s.wonders.sites.lighthouse.buildEndsAt + 1000;
  tickState(s, tDone);
  assert.equal(s.wonders.sites.lighthouse.stage, 1);
  assert.ok(getWonderStandings(s).some((row) => row.isSelf && row.totalStages >= 1));

  // Complete 4 wonders -> triggers World Victory + Hall of Fame entry
  const allyId = s.social.playerAllianceId;
  for (const wid of ["lighthouse", "pyramid", "gardens", "zeus"]) {
    s.wonders.sites[wid].ownerAllianceId = allyId;
    s.wonders.sites[wid].ownerAllianceName = "Olympian Builders";
    s.wonders.sites[wid].stage = WONDER_CONFIG.maxStage;
  }
  tickState(s, tDone + 5000);
  assert.ok(s.wonders.winner);
  assert.equal(s.wonders.winner.allianceName, "Olympian Builders");
  assert.equal(s.wonders.hallOfFame.length, 1);
});
