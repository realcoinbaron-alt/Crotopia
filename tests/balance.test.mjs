import test from "node:test";
import assert from "node:assert/strict";
import { createInitialState } from "../js/game/state.js";
import { getUpgradeCost, getProductionRates, getStorageCap, TEMPLE_BONUS_PER_LEVEL } from "../js/game/production.js";

const LEVELS = [1, 5, 10, 20, 30, 40];

function cityWith(levels) {
  const st = createInitialState(1_800_000_000_000);
  const city = st.cities[st.activeCityId];
  for (const [k, v] of Object.entries(levels)) city.buildings[k] = { level: v };
  return city;
}

/** Marginal production per minute contributed by this building at level L (temple excluded). */
function marginal(id, L) {
  const res = id === "timber" ? "wood" : id === "quarry" ? "stone" : "silver";
  const at = (lvl) => {
    const c = cityWith({ timber: 0, quarry: 0, harbor: 0, temple: 0, senate: 1, [id]: lvl });
    return getProductionRates(c, 1_800_000_000_000).perMin[res];
  };
  return at(L) - at(L - 1);
}

test("Option A balance: production curves and payback time stay sane to level 40", () => {
  assert.equal(TEMPLE_BONUS_PER_LEVEL, 0.04);
  for (const id of ["timber", "quarry", "harbor"]) {
    const payback = [];
    const lines = [];
    const probe = cityWith({ senate: 40, warehouse: 40, farm: 40 });
    const storage = getStorageCap(probe);
    for (let L = 1; L <= 40; L++) {
      const c = getUpgradeCost(probe, id, L);
      const cost = c.wood + c.stone + c.silver;
      const gain = marginal(id, L);
      const hours = cost / gain / 60;
      payback.push(hours);
      if (LEVELS.includes(L)) {
        lines.push(`  Lv.${L}: cost ${cost} (w ${c.wood}/s ${c.stone}/g ${c.silver}), gain +${gain}/min, per-cost ${(gain / cost).toFixed(3)}, payback ${hours.toFixed(2)}h, build ${Math.round(c.durationSec / 60)}min`);
      }
      if (L === 40) {
        assert.ok(Math.max(c.wood, c.stone, c.silver) <= storage, `${id} Lv.40 cost fits storage ${storage}`);
      }
    }
    console.log(id + "\n" + lines.join("\n"));
    // Smooth: payback never jumps by more than 35% between consecutive levels
    for (let i = 1; i < payback.length; i++) {
      assert.ok(payback[i] <= payback[i - 1] * 1.35, `${id} payback jump at Lv.${i + 1}`);
    }
    // From level 10 on, payback grows (no late-game collapse or runaway)
    for (let L = 11; L <= 40; L++) {
      assert.ok(payback[L - 1] >= payback[L - 2] * 0.999, `${id} payback decreases at Lv.${L}`);
    }
    const ratio = payback[39] / payback[9];
    console.log(`  payback Lv.40 / Lv.10 = ${ratio.toFixed(2)}`);
    assert.ok(ratio < 4, `${id} Lv.40 payback is ${ratio.toFixed(2)}x Lv.10`);
  }
});
