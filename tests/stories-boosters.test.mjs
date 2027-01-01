import test from "node:test";
import assert from "node:assert/strict";
import { createInitialState, applyAction, tickState, migrate, STATE_VERSION, getActiveCity } from "../js/game/state.js";
import { STORY_TEMPLATES } from "../js/game/data/stories.js";
import { BOOSTER_DEFS, grantBooster, isBoosterActive, syncBoostersToCities } from "../js/game/boosters.js";
import { computePlayerPower, tickStoryEvents } from "../js/game/stories.js";
import { getUpgradeCost, getRecruitTimeSec, getShipTimeSec, getProductionRates, getFavorRatePerMin } from "../js/game/production.js";
import { resolveBattle } from "../js/game/combat.js";

test("D2: 12 story templates and 5 timed boosters exist", () => {
  assert.ok(STORY_TEMPLATES.length >= 10 && STORY_TEMPLATES.length <= 15, "Expected 10-15 story templates, got " + STORY_TEMPLATES.length);
  const ids = STORY_TEMPLATES.map((t) => t.id);
  assert.ok(ids.includes("black_plague"));
  assert.ok(ids.includes("summer_drought"));
  assert.ok(ids.includes("aegean_shipwreck"));
  assert.ok(ids.includes("oracle_riddle"));
  for (const key of ["build_boost", "attack_boost", "recruit_boost", "production_boost", "favor_boost"]) {
    assert.ok(BOOSTER_DEFS[key], "Missing booster " + key);
  }
});

test("D2: story requirements scale with player power", () => {
  const now = 1_700_000_000_000;
  const weak = createInitialState(now);
  const strong = createInitialState(now);
  const sc = getActiveCity(strong);
  sc.buildings.senate.level = 18;
  sc.buildings.barracks.level = 16;
  sc.units.swordsman = 180;
  sc.units.hoplite = 120;
  sc.units.horseman = 60;

  assert.ok(computePlayerPower(strong).score > computePlayerPower(weak).score * 3);

  // Force a fresh spawn on both with the same timestamp
  weak.stories.events = [];
  weak.stories.lastSpawnSlot = -1;
  strong.stories.events = [];
  strong.stories.lastSpawnSlot = -1;
  tickStoryEvents(weak, now + 30 * 60_000);
  tickStoryEvents(strong, now + 30 * 60_000);

  const wOpt = weak.stories.events[0].options.find((o) => o.kind === "troops" || o.kind === "resource");
  const sOpt = strong.stories.events[0].options.find((o) => o.kind === "troops" || o.kind === "resource");
  assert.ok(wOpt && sOpt);
  if (wOpt.kind === "troops") {
    assert.ok(sOpt.troopsRequired > wOpt.troopsRequired, "Troops required should scale up for stronger player");
  } else {
    assert.ok(sOpt.resourceAmount > wOpt.resourceAmount, "Resource cost should scale up for stronger player");
  }
});

test("D2: troop story mission sends troops away, returns them, and grants booster", () => {
  const now = 1_700_000_000_000;
  const state = createInitialState(now);
  const city = getActiveCity(state);
  city.units.swordsman = 25;

  // Find or inject a troop-option story
  const troopEvent = {
    id: "story_test_plague",
    templateId: "black_plague",
    title: "The Black Plague",
    icon: "☠️",
    islandId: city.islandId,
    islandName: "Delos",
    x: city.x,
    z: city.z,
    text: "Help bury the dead.",
    createdAt: now,
    status: "offered",
    finishesAt: 0,
    options: [
      { id: "bury", label: "Send troops to bury the dead", kind: "troops", troopsRequired: 6, durationSec: 300, rewardBooster: "build_boost" },
    ],
  };
  state.stories.events = [troopEvent];

  const startRes = applyAction(state, { type: "acceptStoryEvent", eventId: troopEvent.id, optionId: "bury" }, now);
  assert.equal(startRes.ok, true);
  assert.equal(city.units.swordsman, 19, "6 troops should be away on the mission");
  assert.equal(state.movements.length, 1);
  assert.equal(state.movements[0].kind, "storyMission");

  // Tick past arrival -> troops return & build_boost granted
  tickState(state, now + 310_000);
  assert.equal(city.units.swordsman, 25, "Troops must return intact");
  assert.equal(state.boosters.inventory.build_boost, 1, "Build booster granted");
  assert.equal(state.stories.completedCount, 1);
});

test("D2: activating all 5 boosters applies real gameplay multipliers", () => {
  const now = 1_700_000_000_000;
  const state = createInitialState(now);
  const city = getActiveCity(state);
  city.buildings.timber.level = 10;
  city.buildings.temple.level = 5;
  city.god = "zeus";
  city.buildings.barracks.level = 5;
  city.buildings.harbor.level = 5;

  // Measure baseline
  const baseBuild = getUpgradeCost(city, "timber", 11, now).durationSec;
  const baseRecruit = getRecruitTimeSec(city, "swordsman", now);
  const baseShip = getShipTimeSec(city, "bireme", now);
  const baseRates = getProductionRates(city, now);
  const baseFavor = getFavorRatePerMin(city, now);

  for (const id of Object.keys(BOOSTER_DEFS)) {
    grantBooster(state, id, 1);
    const act = applyAction(state, { type: "activateBooster", boosterId: id }, now);
    assert.equal(act.ok, true, "Failed to activate " + id);
    assert.equal(isBoosterActive(state, id, now + 1000), true);
  }
  syncBoostersToCities(state);

  const boostedBuild = getUpgradeCost(city, "timber", 11, now + 1000).durationSec;
  const boostedRecruit = getRecruitTimeSec(city, "swordsman", now + 1000);
  const boostedShip = getShipTimeSec(city, "bireme", now + 1000);
  const boostedRates = getProductionRates(city, now + 1000);
  const boostedFavor = getFavorRatePerMin(city, now + 1000);

  assert.ok(boostedBuild < baseBuild * 0.78, "build_boost should cut build time by ~30%");
  assert.ok(boostedRecruit < baseRecruit * 0.82, "recruit_boost should cut unit time by ~25%");
  assert.ok(boostedShip < baseShip * 0.82, "recruit_boost should cut ship time by ~25%");
  assert.ok(boostedRates.perMin.wood > baseRates.perMin.wood * 1.25, "production_boost should raise production by +30%");
  assert.ok(boostedFavor > baseFavor * 1.35, "favor_boost should raise favor by +40%");

  // Verify attack_boost (+20%) improves combat outcome
  const sNoBoost = createInitialState(now);
  const sBoost = createInitialState(now);
  grantBooster(sBoost, "attack_boost", 1);
  applyAction(sBoost, { type: "activateBooster", boosterId: "attack_boost" }, now);
  const atk = { slinger: 8 };
  const def = { swordsman: 55 };
  sNoBoost.rngSeed = 42; sBoost.rngSeed = 42;
  const rNo = resolveBattle(sNoBoost, { attackerUnits: { ...atk }, defender: { units: { ...def }, wallLevel: 0 }, attackerCity: getActiveCity(sNoBoost), now: now + 1000 });
  const rYes = resolveBattle(sBoost, { attackerUnits: { ...atk }, defender: { units: { ...def }, wallLevel: 0 }, attackerCity: getActiveCity(sBoost), now: now + 1000 });
  assert.ok((rYes.landLossesDef.swordsman || 0) > (rNo.landLossesDef.swordsman || 0), "attack_boost should inflict more defender losses");
});

test("D2: v18 save migrates cleanly to v19 with boosters and stories", () => {
  const s = createInitialState(1_700_000_000_000);
  const old = structuredClone(s);
  old.version = 18;
  delete old.boosters;
  delete old.stories;
  const migrated = migrate(old, 1_700_000_000_000);
  assert.equal(migrated.version, STATE_VERSION);
  assert.equal(migrated.version, 22);
  assert.ok(migrated.boosters && migrated.boosters.inventory);
  assert.ok(migrated.stories && Array.isArray(migrated.stories.events));
});
