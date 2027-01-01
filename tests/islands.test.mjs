import test from "node:test";
import assert from "node:assert/strict";
import { createInitialState, applyAction, tickState, migrate, STATE_VERSION, getActiveCity, createCityState } from "../js/game/state.js";
import { createInitialWorld, getIslandCoastRadius, sampleIslandHeight, getIslandWater, isWalkableIslandTerrain } from "../js/game/world.js";
import { ISLAND_ARCHETYPES, formatIslandEffects, syncIslandTraits } from "../js/game/data/islands.js";
import { getProductionRates, getPopulationStats, getFavorRatePerMin } from "../js/game/production.js";
import { computeTravelSec } from "../js/game/combat.js";

const NOW = 1_700_000_000_000;

test("island archetypes are deterministic, mixed across the map and vary with the world seed", () => {
  const a = createInitialWorld(NOW, 42);
  assert.deepEqual(a, createInitialWorld(NOW, 42));
  const b = createInitialWorld(NOW, 43);
  assert.notDeepEqual(a.islands, b.islands);
  assert.deepEqual(new Set(a.islands.map((i) => i.archetype)), new Set(Object.keys(ISLAND_ARCHETYPES)));
  assert.equal(Object.keys(ISLAND_ARCHETYPES).length, 8);
  const forest = a.islands.find((i) => i.archetype === "forest");
  assert.match(formatIslandEffects(forest.trait), /\+\d+% wood · -10% stone/);
  for (let i = 0; i < a.islands.length; i++) {
    for (let j = i + 1; j < a.islands.length; j++) {
      const x = a.islands[i], y = a.islands[j];
      if (x.archetype === y.archetype) {
        assert.ok(Math.hypot(x.x - y.x, x.z - y.z) >= 65);
      }
    }
  }
  a.islands[0].trait.name = "changed";
  assert.notEqual(createInitialWorld(NOW, 42).islands[0].trait.name, "changed", "Generated worlds are independent");
});

test("varied islands have valid inland villages and outward coastal piers across seeds", () => {
  const shapes = new Set(), reliefs = new Set(), waters = new Set();
  for (const seed of [133742, 1, 2, 3, 42, 999]) {
    const w = createInitialWorld(NOW, seed);
    for (const isl of w.islands) {
      shapes.add(isl.terrain.shape);
      reliefs.add(isl.terrain.relief);
      if (isl.terrain.water) waters.add(isl.terrain.water.kind);
      const villages = w.villages.filter((v) => v.islandId === isl.id);
      const spots = w.colonySpots.filter((v) => v.islandId === isl.id);
      assert.equal(villages.length, 6);
      assert.equal(spots.length, 12);
      for (const v of villages) {
        assert.ok(isWalkableIslandTerrain(isl, v.x - isl.x, v.z - isl.z, true), v.id + " seed " + seed);
      }
      for (let i = 0; i < villages.length; i++) {
        for (let j = i + 1; j < villages.length; j++) {
          assert.ok(Math.hypot(villages[i].x - villages[j].x, villages[i].z - villages[j].z) > 1.5);
        }
      }
      for (const sp of spots) {
        const x = sp.x - isl.x, z = sp.z - isl.z;
        const radial = Math.atan2(z, x);
        const t = Math.hypot(x, z) / getIslandCoastRadius(isl, radial);
        assert.ok(t >= 0.78 && t <= 0.92);
        assert.ok(sampleIslandHeight(isl, x, z) > 0.4, sp.id);
        assert.ok(Math.cos(sp.coastAngle - radial) > 0.4, sp.id + " faces outward");
        let sea = false;
        for (let d = 0.5; d <= isl.radius * 0.4; d += 0.5) {
          const px = x + Math.cos(sp.coastAngle) * d;
          const pz = z + Math.sin(sp.coastAngle) * d;
          const pt = Math.hypot(px, pz) / getIslandCoastRadius(isl, Math.atan2(pz, px));
          if (pt >= 1) sea = true;
          else assert.equal(sea, false, sp.id + " crosses back onto land");
        }
        assert.ok(sea, sp.id + " reaches sea");
      }
      if (isl.archetype === "forest") {
        assert.ok(["none", "rolling"].includes(isl.terrain.relief));
        assert.ok(isl.terrain.features.every((f) => f.height <= 1.25));
      }
      if (isl.archetype === "volcanic") assert.ok(isl.terrain.features.some((f) => f.type === "volcano"));
      if (isl.archetype === "twin") {
        const r = isl.terrain.rotation;
        assert.ok(getIslandCoastRadius(isl, r) > getIslandCoastRadius(isl, r + Math.PI / 2) * 5);
        assert.ok(Math.abs(sampleIslandHeight(isl, 0, 0) - 0.3) < 0.05, "Twin island center is a low sandbar");
      }
      assert.equal(getIslandWater(isl, isl.radius * 3, isl.radius * 3) < 1, true);
    }
  }
  for (const s of ["noise", "elongated", "crescent", "bays", "peninsula", "twin"]) assert.ok(shapes.has(s), s);
  for (const s of ["ridge", "plateau", "peak", "twin", "volcano", "temple", "none"]) assert.ok(reliefs.has(s), s);
  assert.deepEqual(waters, new Set(["lake", "river"]));
});

test("island traits modify production, population, favor and naval travel for every city on the island", () => {
  const s = createInitialState(NOW);
  for (const isl of s.world.islands) {
    for (let k = 0; k < 2; k++) {
      const c = createCityState("test_" + k, "Test", { islandId: isl.id, x: isl.x, z: isl.z });
      c.buildings.timber.level = 5;
      c.buildings.quarry.level = 5;
      c.buildings.harbor.level = 5;
      c.buildings.temple.level = 3;
      c.god = "zeus";
      const neutral = structuredClone(c);
      delete neutral.islandTrait;
      const temp = { cities: { c }, world: s.world };
      syncIslandTraits(temp);
      const actual = getProductionRates(c, NOW);
      const base = getProductionRates(neutral, NOW);
      for (const res of ["wood", "stone", "silver"]) {
        const pct = isl.trait.modifiers[res] || 0;
        assert.ok(Math.abs(actual.perSec[res] - base.perSec[res] * (1 + pct / 100)) < 1e-8, isl.name + " " + res);
        assert.equal(actual.breakdown[res].islandPct, pct);
      }
      assert.equal(getPopulationStats(c).max, Math.round(getPopulationStats(neutral).max * (1 + (isl.trait.modifiers.population || 0) / 100)));
      assert.ok(Math.abs(getFavorRatePerMin(c, NOW) - getFavorRatePerMin(neutral, NOW) * (1 + (isl.trait.modifiers.favor || 0) / 100)) <= 0.1);

      const targetIsl = s.world.islands.find((i) => i.id !== isl.id);
      const target = { islandId: targetIsl.id, x: targetIsl.x, z: targetIsl.z };
      const travel = computeTravelSec(c, target, { bireme: 1 });
      const baseTravel = computeTravelSec(neutral, target, { bireme: 1 });
      if (isl.archetype === "windswept") assert.ok(travel < baseTravel);
      else assert.equal(travel, baseTravel);

      const before = { ...c.resources };
      c.buildings.warehouse.level = 10;
      const st = createInitialState(NOW);
      st.cities.city_1 = c;
      c.islandTrait = { ...c.islandTrait, modifiers: { wood: 999, stone: 999, silver: 999 } };
      tickState(st, NOW + 10000);
      assert.deepEqual(c.islandTrait.modifiers, isl.trait.modifiers, "Tick restores the island's authoritative trait");
      assert.ok(Math.abs(c.resources.wood - before.wood - base.perSec.wood * (1 + (isl.trait.modifiers.wood || 0) / 100) * 10) < 1e-6);
    }
  }
});

test("players can choose a starting island once and colonies inherit island traits", () => {
  const s = createInitialState(NOW);
  const city = getActiveCity(s);
  const oldSpot = city.spotId;
  const forest = s.world.islands.find((i) => i.archetype === "forest");
  const target = forest.id === city.islandId ? s.world.islands.find((i) => i.archetype === "marble") : forest;
  assert.equal(applyAction(s, { type: "chooseStartingIsland", islandId: "missing" }, NOW).ok, false);
  const chosen = applyAction(s, { type: "chooseStartingIsland", islandId: target.id }, NOW);
  assert.equal(chosen.ok, true, chosen.error);
  assert.equal(city.islandId, target.id);
  assert.equal(city.islandTrait.archetype, target.archetype);
  assert.equal(s.world.colonySpots.find((sp) => sp.id === oldSpot).claimedBy, null);
  assert.equal(s.world.colonySpots.find((sp) => sp.id === city.spotId).claimedBy, "self");
  assert.equal(applyAction(s, { type: "chooseStartingIsland", islandId: "isl_delos" }, NOW).ok, false);

  const locked = createInitialState(NOW);
  assert.equal(applyAction(locked, { type: "unlockVillage", villageId: "v_delos_1" }, NOW).ok, true);
  assert.equal(applyAction(locked, { type: "chooseStartingIsland", islandId: "isl_naxos" }, NOW).ok, false);

  const colonyIsland = s.world.islands.find((i) => i.archetype === "sacred");
  const spot = s.world.colonySpots.find((sp) => sp.islandId === colonyIsland.id && !sp.claimedBy);
  s.movements.push({ id: "mv_test_colony", kind: "foundCity", spotId: spot.id, fromCityId: city.id, fromName: city.name, cityName: "New Colony", departedAt: NOW, arrivesAt: NOW + 1000, units: {} });
  tickState(s, NOW + 2000);
  const colony = Object.values(s.cities).find((c) => c.name === "New Colony");
  assert.ok(colony);
  assert.equal(colony.islandTrait.archetype, "sacred");
});

test("v21 saves regenerate island terrain while preserving cities, spots, villages and ownership", () => {
  const s = createInitialState(NOW, 133742, 77);
  const c = getActiveCity(s);
  const colonySpot = s.world.colonySpots.find((sp) => sp.islandId === "isl_naxos" && !sp.claimedBy);
  colonySpot.claimedBy = "self";
  const colony = createCityState("city_2", "Colony", { islandId: "isl_naxos", x: colonySpot.x, z: colonySpot.z });
  colony.spotId = colonySpot.id;
  s.cities.city_2 = colony;

  const local = s.world.villages.find((v) => v.id === "v_delos_1");
  local.owner = "self"; local.level = 3;
  s.unlockedVillages[local.id] = true;
  const remote = s.world.villages.find((v) => v.id === "v_syros_1");
  remote.owner = "self"; remote.defenders = 0;
  s.unlockedVillages[remote.id] = true;
  s.takenOverVillages[remote.id] = true;
  const other = s.world.colonySpots.find((sp) => sp.islandId === "isl_paros" && !sp.claimedBy);
  other.claimedBy = "player:Rival";

  s.version = 21;
  delete s.world.layoutVersion;
  delete s.world.seed;
  for (const i of s.world.islands) { delete i.terrain; delete i.trait; delete i.archetype; }
  for (const city of Object.values(s.cities)) delete city.islandTrait;
  for (const p of [...s.world.villages, ...s.world.colonySpots, ...Object.values(s.cities), ...Object.values(s.world.aiCities)]) {
    p.x += 2; p.z -= 1;
  }
  const old = structuredClone(s);
  const m = migrate(JSON.parse(JSON.stringify(s)), NOW);
  assert.equal(m.version, STATE_VERSION);
  assert.equal(STATE_VERSION, 22);
  const fresh = createInitialWorld(NOW);
  assert.deepEqual(m.world.islands, fresh.islands);
  assert.deepEqual(m.world.villages.map((v) => v.id), old.world.villages.map((v) => v.id));
  assert.deepEqual(m.world.colonySpots.map((v) => [v.id, v.claimedBy]), old.world.colonySpots.map((v) => [v.id, v.claimedBy]));
  for (const v of m.world.villages) {
    const prev = old.world.villages.find((o) => o.id === v.id);
    const f = fresh.villages.find((o) => o.id === v.id);
    assert.equal(v.owner, prev.owner);
    assert.equal(v.level, prev.level);
    assert.deepEqual(v.trade, prev.trade);
    assert.deepEqual([v.x, v.z], [f.x, f.z]);
  }
  for (const city of [...Object.values(m.cities), ...Object.values(m.world.aiCities)]) {
    const prev = m.cities[city.id] ? old.cities[city.id] : old.world.aiCities[city.id];
    assert.equal(city.islandId, prev.islandId);
    const spot = fresh.colonySpots.find((sp) => sp.id === prev.spotId);
    assert.deepEqual([city.x, city.z], [spot.x, spot.z]);
    assert.ok(city.islandTrait);
  }
  assert.equal(m.unlockedVillages.v_delos_1, true);
  assert.equal(m.takenOverVillages.v_syros_1, true);
  assert.deepEqual(migrate(JSON.parse(JSON.stringify(m)), NOW).world.islands, m.world.islands);
});
