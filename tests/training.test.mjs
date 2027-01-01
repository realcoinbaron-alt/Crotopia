import test from "node:test";
import assert from "node:assert/strict";
import { createInitialState, applyAction, tickState, migrate, STATE_VERSION } from "../js/game/state.js";
import { UNIT_DEFS } from "../js/game/data/units.js";
import { TRAINING_STAGES, getUnitCounterProfile, analyzeGarrison, buildAvailableRecommended } from "../js/game/training.js";

test("Unit stats match counter design: Slingers high offense/low defense, Swordsmen high blunt+sharp def/weak distance", () => {
  const sw = UNIT_DEFS.swordsman;
  const sl = UNIT_DEFS.slinger;
  const hm = UNIT_DEFS.horseman;
  assert.ok(sl.attack >= 20 && sl.defense.distance <= 5 && sl.defense.blunt <= 10, "Slinger: strong offense, weak defense");
  assert.ok(sw.attack <= 8 && sw.defense.blunt >= 20 && sw.defense.sharp >= 18 && sw.defense.distance <= 8, "Swordsman: weak offense, strong blunt+sharp def, weak vs distance");
  assert.ok(hm.defense.sharp <= 3, "Horseman: weak vs sharp (Hoplites)");

  const swProf = getUnitCounterProfile("swordsman");
  assert.equal(swProf.weakDef, "distance");
  const hmProf = getUnitCounterProfile("horseman");
  assert.equal(hmProf.weakDef, "sharp");
});

test("Training campaign: 9 progressive battles, counter matchups, escalating rewards, lesson lines, and migration", () => {
  assert.equal(STATE_VERSION, 21);
  assert.equal(TRAINING_STAGES.length, 9);
  const t0 = 1_800_000_000_000;
  const s = createInitialState(t0);
  const city = s.cities[s.activeCityId];

  // Stage 1: 4 Swordsmen -> weak vs distance; 4 Slingers crush them!
  const g1 = analyzeGarrison(TRAINING_STAGES[0].garrison);
  assert.equal(g1.weakestType, "distance");
  city.units.slinger = 6;
  const rec1 = buildAvailableRecommended(TRAINING_STAGES[0], city.units);
  assert.equal(rec1.slinger, 4);

  const atk = applyAction(s, { type: "attackTraining", units: { slinger: 5 }, fastTestSec: 5 }, t0);
  assert.equal(atk.ok, true);
  assert.equal(atk.stage, 1);
  tickState(s, t0 + 10000);
  assert.equal(s.training.stage, 1);
  assert.deepEqual(s.training.completed, [1]);
  assert.ok(s.training.lastLesson.includes("Distance"));
  assert.equal(s.reports[0].isTraining, true);
  assert.equal(s.reports[0].lesson, TRAINING_STAGES[0].lesson);

  // Stage 6 (8 Horsemen) countered by Hoplites -> grants units & reputation
  s.training.stage = 5;
  city.units.hoplite = 15;
  const repBefore = s.reputation;
  const atk6 = applyAction(s, { type: "attackTraining", units: { hoplite: 15 }, fastTestSec: 5 }, t0 + 20000);
  assert.equal(atk6.ok, true);
  tickState(s, t0 + 30000);
  assert.equal(s.training.stage, 6);
  assert.ok(s.reputation > repBefore, "Stage 6 grants reputation reward");

  // Migration adds training state & Bandit Hold to older saves
  const old = JSON.parse(JSON.stringify(s));
  old.version = 17;
  delete old.training;
  delete old.world.aiCities.ai_bandit_hold;
  const m = migrate(old, t0 + 40000);
  assert.equal(m.version, 21);
  assert.ok(m.training && m.training.stage === 0);
  assert.ok(m.world.aiCities.ai_bandit_hold);
});
