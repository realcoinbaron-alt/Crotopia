import test from "node:test";
import assert from "node:assert/strict";
import { createInitialState, applyAction, tickState, migrate, STATE_VERSION } from "../js/game/state.js";
import { getLandmarkCost, LANDMARK_RULES } from "../js/game/landmarks.js";
import { getStorageCap, getProductionRates } from "../js/game/production.js";

function rich() {
  const s = createInitialState(1000);
  const c = s.cities[s.activeCityId];
  c.buildings.senate.level = 10;
  c.buildings.warehouse = { level: 40 };
  c.resources = { wood: 200000, stone: 200000, silver: 200000 };
  return { s, c };
}

test("landmarks: choose 2 of 8, permanent choice, upgrade, demolish refund", () => {
  assert.equal(STATE_VERSION, 19);
  const { s, c } = rich();
  c.buildings.senate.level = 5;
  assert.equal(applyAction(s, { type: "buildLandmark", slot: 0, landmarkId: "theater" }, 2000).ok, false);
  c.buildings.senate.level = 10;
  assert.equal(applyAction(s, { type: "buildLandmark", slot: 0, landmarkId: "theater" }, 2000).ok, true);
  assert.equal(applyAction(s, { type: "buildLandmark", slot: 1, landmarkId: "theater" }, 2000).ok, false);
  assert.equal(applyAction(s, { type: "buildLandmark", slot: 1, landmarkId: "library" }, 2000).ok, true);
  assert.equal(applyAction(s, { type: "buildLandmark", slot: 0, landmarkId: "oracle" }, 2000).ok, false);
  const t1 = 2000 + getLandmarkCost("library", 1).durationSec * 1000 + 1000;
  tickState(s, t1);
  assert.equal(c.landmarks[0].level, 1);
  assert.equal(c.landmarks[1].level, 1);
  const before = c.resources.wood;
  const res = applyAction(s, { type: "demolishLandmark", slot: 0 }, t1 + 10);
  assert.equal(res.ok, true);
  assert.ok(Math.abs(c.resources.wood - before - Math.floor(getLandmarkCost("theater", 1).wood * 0.5)) < 1);
  assert.equal(applyAction(s, { type: "buildLandmark", slot: 0, landmarkId: "oracle" }, t1 + 20).ok, false);
  const later = t1 + LANDMARK_RULES.demolishCooldownSec * 1000 + 100;
  assert.equal(applyAction(s, { type: "buildLandmark", slot: 0, landmarkId: "oracle" }, later).ok, true);
});

test("landmarks: effects and migration", () => {
  const { s, c } = rich();
  c.buildings.harbor.level = 10;
  const cap0 = getStorageCap(c);
  const silver0 = getProductionRates(c, 2000).perMin.silver;
  applyAction(s, { type: "buildLandmark", slot: 0, landmarkId: "treasury" }, 2000);
  tickState(s, 2000 + getLandmarkCost("treasury", 1).durationSec * 1000 + 10);
  assert.equal(getStorageCap(c), Math.round(cap0 * 1.025));
  assert.ok(getProductionRates(c, 2000).perMin.silver > silver0);
  const old = JSON.parse(JSON.stringify(s));
  old.version = 16;
  for (const city of Object.values(old.cities)) delete city.landmarks;
  const m = migrate(old, 5000);
  assert.equal(m.version, 19);
  assert.deepEqual(m.cities[m.activeCityId].landmarks[1], null);
});

test("landmarks: Lv20 strategic effects and Oracle warning vs cross-sea travel time", async () => {
  const { computeTravelSec } = await import("../js/game/combat.js");
  const { oracleWarningMinutes, incomingVisible } = await import("../js/game/landmarks.js");
  const { s, c } = rich();
  const distant = Object.values(s.world.aiCities).find((ai) => ai.islandId !== c.islandId);
  const seaSec = computeTravelSec(c, distant, { hoplite: 10, transport: 1 });
  assert.ok(seaSec >= 1200 && seaSec <= 5400, "cross-sea attack should be 20-90 min, got " + seaSec + "s");

  // Without Oracle, a 45-min incoming attack is hidden at launch (base warning 15 min)
  const mv = { kind: "aiAttack", arrivesAt: 1000 + 45 * 60000 };
  assert.equal(oracleWarningMinutes(c), 15);
  assert.equal(incomingVisible(mv, c, 1000), false);

  // With Lv20 Oracle (+50m warning -> 65m total), the 45-min attack is revealed immediately
  c.landmarks[0] = { id: "oracle", level: 20, build: null };
  assert.equal(oracleWarningMinutes(c), 65);
  assert.equal(incomingVisible(mv, c, 1000), true);
});
