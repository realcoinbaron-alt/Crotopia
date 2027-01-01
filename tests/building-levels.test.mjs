import test from "node:test";
import assert from "node:assert/strict";
import { BUILDING_DEFS, BUILDING_ORDER, BUILDING_MAX_LEVEL, getBuildingEra } from "../js/game/data/buildings.js";
import { getStorageCap, getUpgradeCost } from "../js/game/production.js";
import { createInitialState, migrate, STATE_VERSION } from "../js/game/state.js";

test("all 13 buildings support 40 levels with smooth curves and 5 eras", () => {
  assert.equal(BUILDING_MAX_LEVEL, 40);
  assert.equal(BUILDING_ORDER.length, 13);
  const state = createInitialState();
  const city = state.cities[state.activeCityId];
  city.buildings.senate.level = 40;
  city.buildings.warehouse.level = 40;
  city.buildings.farm.level = 40;
  const maxStorage = getStorageCap(city);

  for (const id of BUILDING_ORDER) {
    const def = BUILDING_DEFS[id];
    assert.equal(def.maxLevel, 40, id + " should have maxLevel 40");
    let prevWood = 0;
    for (let lvl = 1; lvl <= 40; lvl++) {
      const c = getUpgradeCost(city, id, lvl);
      assert.ok(Number.isFinite(c.wood) && c.wood > 0);
      assert.ok(c.wood >= prevWood, id + " wood cost monotonic at " + lvl);
      assert.ok(c.wood <= maxStorage * 1.15, id + " Lv." + lvl + " wood (" + c.wood + ") fits Lv.40 storage (" + maxStorage + ")");
      assert.ok(c.durationSec >= 5 && c.durationSec <= 86400, id + " Lv." + lvl + " time reasonable: " + c.durationSec);
      prevWood = c.wood;
    }
  }

  assert.equal(getBuildingEra(0).era, 0);
  assert.equal(getBuildingEra(1).era, 1);
  assert.equal(getBuildingEra(9).era, 1);
  assert.equal(getBuildingEra(10).era, 2);
  assert.equal(getBuildingEra(19).era, 2);
  assert.equal(getBuildingEra(20).era, 3);
  assert.equal(getBuildingEra(29).era, 3);
  assert.equal(getBuildingEra(30).era, 4);
  assert.equal(getBuildingEra(39).era, 4);
  assert.equal(getBuildingEra(40).era, 5);
});

test("version 16 migration clamps building levels to 0..40", () => {
  const s = createInitialState();
  s.version = 15;
  s.cities[s.activeCityId].buildings.barracks.level = 99;
  const m = migrate(s, Date.now());
  assert.equal(m.version, STATE_VERSION);
  assert.equal(STATE_VERSION, 20);
  assert.equal(m.cities[m.activeCityId].buildings.barracks.level, 40);
});
