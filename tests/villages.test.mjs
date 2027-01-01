import test from "node:test";
import assert from "node:assert/strict";
import { createInitialState, applyAction, tickState, migrate, STATE_VERSION, getActiveCity, villageUnlockCost, controlsVillage } from "../js/game/state.js";
import { getIslandCoastRadius } from "../js/game/world.js";
import { VILLAGES_PER_ISLAND, CITY_SPOTS_PER_ISLAND, VILLAGE_UNLOCK_CONFIG, getVillageUnlockCost, getVillageTradeRatio } from "../js/game/data/villages.js";
import { QUEST_DEFS } from "../js/game/quests.js";

test("every island is large with exactly 6 inland villages (unique trades) and 12 coastal city spots", () => {
  const s = createInitialState(1_700_000_000_000);
  assert.ok(s.world.islands.length >= 12);

  for (const isl of s.world.islands) {
    assert.ok(isl.radius >= 13.5, `Island ${isl.name} should be large (radius >= 13.5, got ${isl.radius})`);

    // Exactly 6 inland farming villages
    const vs = s.world.villages.filter((v) => v.islandId === isl.id);
    assert.equal(vs.length, VILLAGES_PER_ISLAND, `Island ${isl.name} should have 6 villages`);
    const tradeKeys = new Set();
    for (const v of vs) {
      const dx = v.x - isl.x;
      const dz = v.z - isl.z;
      const dist = Math.hypot(dx, dz);
      const coastR = getIslandCoastRadius(isl, Math.atan2(dz, dx));
      assert.ok(dist < coastR * 0.65, `Village ${v.name} on ${isl.name} must be inland (${dist.toFixed(1)} vs coast ${coastR.toFixed(1)})`);
      assert.ok(v.trade && v.trade.give && v.trade.receive && v.trade.give !== v.trade.receive);
      tradeKeys.add(`${v.trade.give}->${v.trade.receive}`);
    }
    assert.equal(tradeKeys.size, 6, `Island ${isl.name} must have 6 distinct unique trades`);

    // Exactly 12 coastal city spots near the shoreline
    const spots = s.world.colonySpots.filter((sp) => sp.islandId === isl.id);
    assert.equal(spots.length, CITY_SPOTS_PER_ISLAND, `Island ${isl.name} should have 12 coastal spots`);
    for (const sp of spots) {
      const dx = sp.x - isl.x;
      const dz = sp.z - isl.z;
      const dist = Math.hypot(dx, dz);
      const coastR = getIslandCoastRadius(isl, Math.atan2(dz, dx));
      const ratio = dist / coastR;
      assert.ok(ratio >= 0.78 && ratio <= 0.92, `Coastal spot ${sp.id} ratio ${ratio.toFixed(2)} must be near shoreline`);
    }
  }
});

test("Grepolis-style village unlocking: 1st free, subsequent scale steeply, and reputation flag is configurable", () => {
  const now = 1_700_000_000_000;
  const s = createInitialState(now);
  const city = getActiveCity(s);
  const delosVillages = s.world.villages.filter((v) => v.islandId === "isl_delos");

  // 1st village is FREE
  const c0 = villageUnlockCost(s, "isl_delos");
  assert.equal(c0.isFree, true);
  assert.equal(c0.wood, 0);
  const u1 = applyAction(s, { type: "unlockVillage", villageId: delosVillages[0].id }, now);
  assert.equal(u1.ok, true);
  assert.equal(u1.cost.isFree, true);
  assert.equal(controlsVillage(s, delosVillages[0]), true);

  // 2nd village costs 1x (160/140/120)
  const c1 = villageUnlockCost(s, "isl_delos");
  assert.equal(c1.isFree, false);
  assert.equal(c1.wood, 160);
  assert.equal(c1.stone, 140);
  assert.equal(c1.silver, 120);
  const u2 = applyAction(s, { type: "unlockVillage", villageId: delosVillages[1].id }, now);
  assert.equal(u2.ok, true);

  // 3rd village costs 2.5x (400/350/300) — fails without resources, succeeds when funded
  const c2 = villageUnlockCost(s, "isl_delos");
  assert.equal(c2.wood, 400);
  assert.equal(applyAction(s, { type: "unlockVillage", villageId: delosVillages[2].id }, now).ok, false);
  city.resources.wood = 5000;
  city.resources.stone = 5000;
  city.resources.silver = 5000;
  assert.equal(applyAction(s, { type: "unlockVillage", villageId: delosVillages[2].id }, now).ok, true);

  // Check steep progression up to 6th village (15x) & configurable reputation flag
  assert.equal(getVillageUnlockCost(5).multiplier, 15);
  assert.equal(getVillageUnlockCost(2, { ...VILLAGE_UNLOCK_CONFIG, useReputation: true }).reputation > 0, true);
  assert.equal(getVillageUnlockCost(2, { ...VILLAGE_UNLOCK_CONFIG, useReputation: false }).reputation, 0);

  // Cannot unlock on an island where player has no city
  const naxosV = s.world.villages.find((v) => v.islandId === "isl_naxos");
  assert.equal(applyAction(s, { type: "unlockVillage", villageId: naxosV.id }, now).ok, false);
  assert.ok(QUEST_DEFS.some((q) => q.id === "q_claim_village"));
});

test("unique village trade enforced, plus demand, upgrade, reputation takeover, and raid still work", () => {
  const now = 1_700_000_000_000;
  const s = createInitialState(now);
  const city = getActiveCity(s);
  city.resources = { wood: 1000, stone: 1000, silver: 1000 };
  const v = s.world.villages.find((x) => x.islandId === "isl_delos");

  // Unlock 1st village FREE
  assert.equal(applyAction(s, { type: "unlockVillage", villageId: v.id }, now).ok, true);

  // Demand works
  const dem = applyAction(s, { type: "villageDemand", villageId: v.id }, now);
  assert.equal(dem.ok, true);

  // Unique trade works ONLY for v.trade.give -> v.trade.receive
  const wrongReceive = ["wood", "stone", "silver"].find((r) => r !== v.trade.give && r !== v.trade.receive);
  const badTr = applyAction(s, { type: "villageTrade", villageId: v.id, give: v.trade.give, receive: wrongReceive, amount: 100 }, now);
  assert.equal(badTr.ok, false);

  const okTr = applyAction(s, { type: "villageTrade", villageId: v.id, amount: 100 }, now);
  assert.equal(okTr.ok, true);
  assert.equal(okTr.give, v.trade.give);
  assert.equal(okTr.receive, v.trade.receive);
  assert.equal(okTr.received, Math.round(100 * getVillageTradeRatio(v)));

  // Upgrade by sending resources works
  const up = applyAction(s, { type: "villageUpgrade", villageId: v.id }, now);
  assert.equal(up.ok, true);
  tickState(s, up.upgrade.arrivesAt + 10);
  assert.equal(v.level, 2);

  // Reputation takeover still works on an unprotected Delos village
  const v2 = s.world.villages.filter((x) => x.islandId === "isl_delos")[1];
  s.reputation = 30;
  const take = applyAction(s, { type: "villageTakeover", villageId: v2.id }, now + 50000);
  assert.equal(take.ok, true);
  assert.equal(controlsVillage(s, v2), true);

  // Successful raid clears defenders on another island's village
  const pv = s.world.villages.find((x) => x.islandId === "isl_paros");
  assert.ok(pv.defenders > 0);
  city.units.swordsman = 40;
  const sent = applyAction(s, { type: "raidVillage", villageId: pv.id, units: { swordsman: 30 } }, now + 60000);
  assert.equal(sent.ok, true);
  tickState(s, sent.movement.arrivesAt + 10);
  const report = s.reports.find((r) => r.villageId === pv.id);
  if (report?.attackerWon) assert.equal(pv.defenders, 0);
});

test("v19 and older saves migrate cleanly to v20 coastal spots and 6 inland villages", () => {
  const now = 1_700_000_000_000;
  const fresh = createInitialState(now);
  const old = migrate({
    version: 19,
    cities: {
      city_1: { ...fresh.cities.city_1, islandId: "isl_delos", x: -1.5, z: 1.2 },
    },
    activeCityId: "city_1",
    world: {
      islands: [{ id: "isl_delos", name: "Delos", x: 0, z: 0, radius: 7.8, peak: 3.1, seed: 11 }],
      villages: [{ id: "v_delos_1", islandId: "isl_delos", name: "Olympos Hamlet", x: -3.6, z: -3, mood: 90, level: 3, owner: "self" }],
      colonySpots: [],
    },
  }, now);

  assert.equal(old.version, STATE_VERSION);
  assert.equal(old.version, 20);
  // Existing city migrated to a coastal spot on Delos
  const c = old.cities.city_1;
  assert.ok(c.spotId && c.spotId.startsWith("spot_delos_"), "City must migrate to a Delos coastal spot");
  const delosVs = old.world.villages.filter((v) => v.islandId === "isl_delos");
  assert.equal(delosVs.length, 6);
  const v1 = delosVs.find((v) => v.id === "v_delos_1");
  assert.equal(v1.level, 3, "Existing village level preserved");
  assert.equal(controlsVillage(old, v1), true, "Existing village ownership preserved");
  assert.ok(v1.trade && v1.trade.give && v1.trade.receive, "Migrated village gains unique trade");
});
