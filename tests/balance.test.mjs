import test from "node:test";
import assert from "node:assert/strict";
import { createInitialState } from "../js/game/state.js";
import { getUpgradeCost, getProductionRates, getStorageCap, TEMPLE_BONUS_PER_LEVEL } from "../js/game/production.js";
import { getLandmarkCost, LANDMARK_ORDER } from "../js/game/data/landmarks.js";

const TABLE_LEVELS = [1, 2, 5, 10, 20, 30, 40];

function cityWith(levels) {
  const st = createInitialState(1_800_000_000_000);
  const city = st.cities[st.activeCityId];
  // Baseline pacing is measured on a balanced island; island traits multiply these rates.
  const twin = st.world.islands.find((i) => i.archetype === "twin");
  city.islandId = twin.id;
  city.islandTrait = { ...twin.trait };
  for (const [k, v] of Object.entries(levels)) city.buildings[k] = { level: v };
  return city;
}

/** Marginal production per minute contributed by this building at level L (counting the resources it produces, temple excluded). */
function marginal(id, L) {
  const at = (lvl) => {
    const c = cityWith({ timber: 0, quarry: 0, harbor: 0, temple: 0, senate: 1, [id]: lvl });
    const r = getProductionRates(c, 1_800_000_000_000).perMin;
    if (id === "timber") return r.wood;
    if (id === "quarry") return r.stone + r.silver;
    return r.silver;
  };
  return at(L) - at(L - 1);
}

function fmtTime(sec) {
  if (sec < 60) return sec + "s";
  if (sec < 3600) return Math.round(sec / 60) + "m";
  return (sec / 3600).toFixed(1) + "h";
}

test("Economy pacing: production formulas preserved, payback bands and monotonicity enforced to Lv40", () => {
  assert.equal(TEMPLE_BONUS_PER_LEVEL, 0.04);
  const probeMax = cityWith({ senate: 40, warehouse: 40, farm: 40 });
  const maxStorage = getStorageCap(probeMax);
  const probeLv1 = cityWith({ senate: 1, warehouse: 1, farm: 1 });

  for (const id of ["timber", "quarry", "harbor"]) {
    const payback = [];
    const lines = [];
    for (let L = 1; L <= 40; L++) {
      // Use Senate level proportional to building level for realistic build time display,
      // cost itself is independent of Senate level.
      const c = getUpgradeCost(probeLv1, id, L);
      const cost = c.wood + c.stone + c.silver;
      const gain = marginal(id, L);
      const hours = cost / (gain * 60);
      payback.push(hours);
      if (TABLE_LEVELS.includes(L)) {
        const realistic = getUpgradeCost(cityWith({ senate: L }), id, L);
        lines.push(
          `  Lv.${String(L).padStart(2)} | cost ${String(cost).padStart(7)} (w ${c.wood}/s ${c.stone}/g ${c.silver}) | gain +${gain.toFixed(1).padStart(5)}/m | payback ${hours.toFixed(2).padStart(5)}h | build ${fmtTime(realistic.durationSec)}`
        );
      }
      if (L === 40) {
        assert.ok(Math.max(c.wood, c.stone, c.silver) <= maxStorage, `${id} Lv.40 cost fits storage ${maxStorage}`);
      }
    }
    console.log(`\n[${id}]\n` + lines.join("\n"));

    // Strictly monotonic from Lv1 to Lv40
    for (let L = 2; L <= 40; L++) {
      assert.ok(payback[L - 1] >= payback[L - 2], `${id} payback must grow at Lv.${L} (${payback[L - 1].toFixed(3)} < ${payback[L - 2].toFixed(3)})`);
    }

    // Absolute pacing bands: Lv5 20-40m (0.33-0.67h), Lv10 2-4h, Lv20 6-10h, Lv40 18-30h
    assert.ok(payback[4] >= 20 / 60 && payback[4] <= 40 / 60, `${id} Lv.5 payback ${(payback[4] * 60).toFixed(1)}m out of 20-40m`);
    assert.ok(payback[9] >= 2.0 && payback[9] <= 4.0, `${id} Lv.10 payback ${payback[9].toFixed(2)}h out of 2-4h`);
    assert.ok(payback[19] >= 6.0 && payback[19] <= 10.0, `${id} Lv.20 payback ${payback[19].toFixed(2)}h out of 6-10h`);
    assert.ok(payback[39] >= 18.0 && payback[39] <= 30.0, `${id} Lv.40 payback ${payback[39].toFixed(2)}h out of 18-30h`);
  }

  // Landmark Lv1 costs stay 5-8x a mid-level (Lv10) normal building
  const lv10Timber = getUpgradeCost(probeLv1, "timber", 10);
  const midCost = lv10Timber.wood + lv10Timber.stone + lv10Timber.silver;
  for (const lmId of LANDMARK_ORDER) {
    const lc = getLandmarkCost(lmId, 1);
    const total = lc.wood + lc.stone + lc.silver;
    const ratio = total / midCost;
    assert.ok(ratio >= 5.0 && ratio <= 8.0, `landmark ${lmId} Lv1 cost ratio ${ratio.toFixed(2)}x out of 5-8x`);
  }
});
