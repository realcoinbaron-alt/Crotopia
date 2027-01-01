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
  assert.equal(STATE_VERSION, 17);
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
  const cap0 = getStorageCap(c);
  const silver0 = getProductionRates(c, 2000).perMin.silver;
  applyAction(s, { type: "buildLandmark", slot: 0, landmarkId: "treasury" }, 2000);
  tickState(s, 2000 + getLandmarkCost("treasury", 1).durationSec * 1000 + 10);
  assert.equal(getStorageCap(c), cap0 + 1500);
  assert.ok(getProductionRates(c, 2000).perMin.silver > silver0);
  const old = JSON.parse(JSON.stringify(s));
  old.version = 16;
  for (const city of Object.values(old.cities)) delete city.landmarks;
  const m = migrate(old, 5000);
  assert.equal(m.version, 17);
  assert.deepEqual(m.cities[m.activeCityId].landmarks[1], null);
});
