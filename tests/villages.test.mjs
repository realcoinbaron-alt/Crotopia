import test from "node:test";
import assert from "node:assert/strict";
import { createInitialState, applyAction, tickState, migrate, STATE_VERSION } from "../js/game/state.js";
import { getVillageClaimCost } from "../js/game/data/villages.js";
import { QUEST_DEFS } from "../js/game/quests.js";

test("reputation claims villages and founding scales with controlled count", () => {
  const s = createInitialState();
  assert.equal(STATE_VERSION, 15);
  assert.equal(s.reputation, 0);
  assert.equal(getVillageClaimCost(2), 20);
  assert.equal(getVillageClaimCost(3), 26);
  assert.equal(applyAction(s, { type: "villageDemand", villageId: "v_delos_3" }).ok, false);
  assert.equal(applyAction(s, { type: "villageTrade", villageId: "v_delos_3", give: "wood", receive: "stone", amount: 10 }).ok, false);
  const poor = applyAction(s, { type: "villageTakeover", villageId: "v_delos_3" });
  assert.equal(poor.ok, false);
  assert.match(poor.error, /defeating enemy troops/);
  s.reputation = 20;
  const taken = applyAction(s, { type: "villageTakeover", villageId: "v_delos_3" });
  assert.equal(taken.ok, true);
  assert.equal(taken.cost, 20);
  assert.equal(s.reputation, 0);
  assert.equal(s.world.villages.find((v) => v.id === "v_delos_3").owner, "self");
  assert.ok(s.movements.some((m) => m.kind === "villageClaim"));
  s.reputation = 26;
  const founded = applyAction(s, { type: "foundVillage", spotId: "vspot_delos" });
  assert.equal(founded.ok, true);
  assert.equal(founded.cost, 26);
  assert.equal(applyAction(s, { type: "foundVillage", spotId: "vspot_naxos" }).ok, false);
  const defended = s.world.villages.find((v) => v.id === "v_naxos_1");
  s.reputation = 100;
  const blocked = applyAction(s, { type: "villageTakeover", villageId: defended.id });
  assert.equal(blocked.ok, false);
  assert.ok(QUEST_DEFS.some((q) => q.id === "q_claim_village"));
});

test("successful village raid clears defenders", () => {
  const s = createInitialState();
  const v = s.world.villages.find((x) => x.id === "v_paros_1");
  assert.ok(v.defenders > 0);
  const city = s.cities[s.activeCityId];
  city.units.swordsman = 40;
  const sent = applyAction(s, { type: "raidVillage", villageId: v.id, units: { swordsman: 30 } });
  assert.equal(sent.ok, true);
  tickState(s, sent.movement.arrivesAt + 10);
  const after = s.world.villages.find((x) => x.id === "v_paros_1");
  const report = s.reports.find((r) => r.villageId === v.id);
  if (report?.attackerWon) assert.equal(after.defenders, 0);
  else assert.ok(after.defenders > 0);
});

test("old saves gain ownership and empty village spots", () => {
  const fresh = createInitialState();
  const old = migrate({
    version: 14,
    cities: fresh.cities,
    activeCityId: fresh.activeCityId,
    world: { islands: fresh.world.islands, villages: [{ id: "v_delos_1", islandId: "isl_delos", name: "Olympos Hamlet", x: -3.6, z: -3, mood: 90, level: 1 }], colonySpots: fresh.world.colonySpots },
  }, Date.now());
  assert.equal(old.version, 15);
  assert.equal(old.world.villages.find((v) => v.id === "v_delos_1").owner, "self");
  assert.ok(old.world.villageSpots.length >= 1);
});
