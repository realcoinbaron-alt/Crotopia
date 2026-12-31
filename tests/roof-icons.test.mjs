import test from "node:test";
import assert from "node:assert/strict";
import { BUILDING_DEFS, BUILDING_ORDER } from "../js/game/data/buildings.js";
import { ROOF_ICONS } from "../js/render/roof-pictograms.js";

test("Every building type and farming village has a distinct vector roof icon", () => {
  const ids = Object.keys(BUILDING_DEFS);
  assert.deepEqual([...BUILDING_ORDER].sort(), [...ids].sort());
  assert.deepEqual(Object.keys(ROOF_ICONS).sort(), [...ids, "village"].sort());

  const drawings = new Map();
  const previous = globalThis.Path2D;
  globalThis.Path2D = class { constructor(d) { this.d = d; } };
  try {
    for (const id of [...ids, "village"]) {
      assert.equal(typeof ROOF_ICONS[id], "function", id + " has an icon");
      const calls = [];
      const gradient = { addColorStop() {} };
      const ctx = new Proxy({}, {
        get(target, key) {
          if (key in target) return target[key];
          if (key === "fillText" || key === "strokeText" || key === "drawImage") {
            return () => { throw new Error("Roof icons must use vector drawings"); };
          }
          return (...args) => {
            calls.push([key, ...args.map(a => a instanceof globalThis.Path2D ? a.d : a)]);
            return gradient;
          };
        },
      });
      ROOF_ICONS[id](ctx);
      assert.ok(calls.length > 0, id + " draws a pictogram");
      const drawing = JSON.stringify(calls);
      assert.ok(!drawings.has(drawing), id + " has a distinctive pictogram");
      drawings.set(drawing, id);
    }
  } finally {
    if (previous === undefined) delete globalThis.Path2D;
    else globalThis.Path2D = previous;
  }
});
