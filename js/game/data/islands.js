/**
 * Pure island archetypes: production traits and matching landscape descriptions.
 * Modifier values are percentages (20 = +20%).
 */
export const DEFAULT_WORLD_SEED = 133742;

export const ISLAND_ARCHETYPES = {
  forest: {
    id: "forest", name: "Forest Isle", icon: "🌲", color: "#6fbf5a",
    description: "Dense forests cover low rolling hills. There are no mountains here.",
    modifiers: { wood: 20, stone: -10 },
    coasts: ["noise", "elongated", "bays", "crescent"],
    reliefs: ["none", "rolling"], hills: [3, 6],
    look: { sand: 0xdcc895, low: 0x3f7d35, high: 0x2d652d, rock: 0x65775a, peak: 0x788568, tree: 0x245d2c, forest: 240, treeScale: 1.55, rocks: 3 },
  },
  marble: {
    id: "marble", name: "Marble Peaks", icon: "⛰️", color: "#e4e0d6",
    description: "Great pale mountains and rocky ridges, with only scattered trees.",
    modifiers: { stone: 20, wood: -10 },
    coasts: ["noise", "elongated", "peninsula", "crescent"],
    reliefs: ["peak", "twin", "ridge"], hills: [1, 3],
    look: { sand: 0xd8ccb0, low: 0x8e9565, high: 0xa9a394, rock: 0xb7b0a4, peak: 0xf0ece2, tree: 0x557343, forest: 20, treeScale: 1.05, rocks: 24 },
  },
  silver: {
    id: "silver", name: "Silver Coast", icon: "🪙", color: "#a8c8dc",
    description: "Rocky coves and silver mines surround sheltered natural harbors.",
    modifiers: { silver: 20, wood: -10 },
    coasts: ["crescent", "bays"],
    reliefs: ["ridge", "plateau", "peak"], hills: [2, 4],
    look: { sand: 0xc9c3b2, low: 0x718d70, high: 0x687e76, rock: 0x82909a, peak: 0xc4d0d8, tree: 0x426d50, forest: 32, treeScale: 1.1, rocks: 30 },
  },
  plains: {
    id: "plains", name: "Fertile Plains", icon: "🌾", color: "#e8c45f",
    description: "Wide, flat golden fields feed a larger population.",
    modifiers: { population: 20, silver: -10 },
    coasts: ["elongated", "noise", "crescent", "peninsula"],
    reliefs: ["none"], hills: [0, 2],
    look: { sand: 0xe9d39c, low: 0xe0bd45, high: 0xc9a638, rock: 0x9c8c62, peak: 0xb8a979, tree: 0x6b8137, forest: 12, treeScale: 1.05, rocks: 3 },
  },
  volcanic: {
    id: "volcanic", name: "Volcanic Isle", icon: "🌋", color: "#f08a4b",
    description: "A dark volcano smokes above shores of black sand.",
    modifiers: { stone: 15, silver: 5, wood: -15 },
    coasts: ["noise", "peninsula", "elongated"],
    reliefs: ["volcano"], hills: [0, 2],
    look: { sand: 0x292827, low: 0x514d43, high: 0x51453e, rock: 0x594943, peak: 0x8a6553, tree: 0x3d5635, forest: 18, treeScale: 1.0, rocks: 18 },
  },
  sacred: {
    id: "sacred", name: "Sacred Isle", icon: "🏛️", color: "#d7b8f0",
    description: "An ancient temple crowns a hill surrounded by olive groves.",
    modifiers: { favor: 30, wood: -5, stone: -5, silver: -5 },
    coasts: ["noise", "bays", "elongated", "crescent"],
    reliefs: ["temple"], hills: [1, 3],
    look: { sand: 0xead7ad, low: 0x91a568, high: 0x7d9660, rock: 0xb6ad96, peak: 0xd8cda9, tree: 0x8b9e68, forest: 90, treeScale: 1.15, rocks: 5 },
  },
  windswept: {
    id: "windswept", name: "Windswept Isle", icon: "💨", color: "#8fe0d2",
    description: "Grassy highlands and steep cliffs catch favorable winds for departing fleets.",
    modifiers: { naval: 20, wood: -10 },
    coasts: ["elongated", "peninsula", "crescent", "noise"],
    reliefs: ["plateau", "ridge"], hills: [2, 4],
    look: { sand: 0xa99f83, low: 0x80a65d, high: 0x9bb96d, rock: 0x777c70, peak: 0x8fa86a, tree: 0x4e7540, forest: 16, treeScale: 0.85, rocks: 16 },
  },
  twin: {
    id: "twin", name: "Twin Isle", icon: "🏝️", color: "#f2dfaa",
    description: "Two balanced landmasses joined by a narrow sandbar.",
    modifiers: {},
    coasts: ["twin"],
    reliefs: ["twin", "rolling", "none"], hills: [1, 3],
    look: { sand: 0xefdba9, low: 0x6da34e, high: 0x548a42, rock: 0x958b79, peak: 0xbcb09c, tree: 0x3d7838, forest: 65, treeScale: 1.15, rocks: 8 },
  },
};

export const ISLAND_ARCHETYPE_ORDER = Object.keys(ISLAND_ARCHETYPES);

export function formatIslandEffects(trait) {
  if (!trait) return "";
  const m = trait.modifiers || {};
  const parts = [];
  const sign = (n) => (n > 0 ? "+" : "-") + Math.abs(n) + "%";
  const all = m.wood !== undefined && m.wood === m.stone && m.wood === m.silver;
  for (const [key, val] of Object.entries(m)) {
    if (!val) continue;
    if (all && ["wood", "stone", "silver"].includes(key)) {
      if (key === "wood") parts.push(sign(val) + " all");
      continue;
    }
    parts.push(sign(val) + " " + (key === "naval" ? "naval speed" : key));
  }
  return parts.length ? parts.join(" · ") : "Balanced production";
}

export function getCityIslandTrait(cityOrState) {
  if (!cityOrState) return null;
  if (cityOrState.cities) {
    const city = cityOrState.cities[cityOrState.activeCityId] || Object.values(cityOrState.cities)[0];
    const isl = cityOrState.world?.islands?.find((i) => i.id === city?.islandId);
    return isl?.trait || city?.islandTrait || null;
  }
  const trait = cityOrState.islandTrait;
  if (trait && (!trait.islandId || !cityOrState.islandId || trait.islandId === cityOrState.islandId)) return trait;
  return null;
}

export function islandMultiplier(cityOrState, key) {
  const trait = getCityIslandTrait(cityOrState);
  return 1 + (Number(trait?.modifiers?.[key]) || 0) / 100;
}

/** Copy authoritative island traits onto cities, including new and conquered cities. */
export function syncIslandTraits(state) {
  if (!state?.world?.islands) return;
  const byId = new Map(state.world.islands.map((i) => [i.id, i]));
  const cities = [...Object.values(state.cities || {}), ...Object.values(state.world.aiCities || {})];
  for (const c of cities) {
    if (!c) continue;
    const isl = byId.get(c.islandId);
    if (isl?.trait) {
      if (c.islandTrait && c.islandTrait.islandId === isl.id && c.islandTrait.archetype === isl.trait.archetype &&
          JSON.stringify(c.islandTrait.modifiers) === JSON.stringify(isl.trait.modifiers)) continue;
      c.islandTrait = { ...isl.trait, modifiers: { ...isl.trait.modifiers } };
    }
  }
}
