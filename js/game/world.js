/**
 * Pure Aegean World Map state generator & helpers (14 large Greek islands).
 * Each island has:
 *   - 3-4x larger area with organic coastline contour (bays, headlands, beaches, inland valleys)
 *   - Exactly 6 farming villages placed INLAND, each with 1 unique randomized resource trade
 *   - Exactly 12 coastal city spots evenly placed along the shoreline with pier headings
 * Zero DOM / Three.js dependencies — runs identically on Node server & browser.
 */
import { ISLAND_ARCHETYPES, ISLAND_ARCHETYPE_ORDER, DEFAULT_WORLD_SEED } from "./data/islands.js";
import { VILLAGE_TRADE_PAIRS, VILLAGES_PER_ISLAND, CITY_SPOTS_PER_ISLAND } from "./data/villages.js";

export const ISLAND_DEFS = [
  { id: "isl_delos", name: "Delos", x: 0, z: 0, radius: 15.5, peak: 4.8, seed: 11 },
  { id: "isl_naxos", name: "Naxos", x: 48, z: 12, radius: 17.2, peak: 5.6, seed: 23 },
  { id: "isl_paros", name: "Paros", x: -46, z: 18, radius: 15.2, peak: 4.6, seed: 37 },
  { id: "isl_mykonos", name: "Mykonos", x: 32, z: -42, radius: 14.5, peak: 4.3, seed: 41 },
  { id: "isl_santorini", name: "Santorini", x: -12, z: 54, radius: 16.0, peak: 5.4, seed: 53 },
  { id: "isl_rhodes", name: "Rhodes", x: 76, z: 56, radius: 17.6, peak: 5.8, seed: 67 },
  { id: "isl_lesbos", name: "Lesbos", x: -58, z: -40, radius: 16.4, peak: 5.1, seed: 71 },
  { id: "isl_chios", name: "Chios", x: -82, z: -2, radius: 15.0, peak: 4.7, seed: 83 },
  { id: "isl_samos", name: "Samos", x: 80, z: -30, radius: 15.6, peak: 5.0, seed: 97 },
  { id: "isl_syros", name: "Syros", x: -20, z: -36, radius: 13.8, peak: 4.2, seed: 109 },
  { id: "isl_tinos", name: "Tinos", x: 8, z: -72, radius: 14.4, peak: 4.5, seed: 127 },
  { id: "isl_milos", name: "Milos", x: -58, z: 62, radius: 14.8, peak: 4.4, seed: 149 },
  { id: "isl_kos", name: "Kos", x: 96, z: 18, radius: 14.6, peak: 4.5, seed: 163 },
  { id: "isl_crete", name: "Crete", x: 34, z: 88, radius: 19.0, peak: 6.2, seed: 179 },
];

export const REEF_DEFS = [
  { x: 24, z: 24, scale: 2.0 },
  { x: -24, z: 28, scale: 1.8 },
  { x: 22, z: -18, scale: 1.9 },
  { x: -32, z: -10, scale: 1.7 },
  { x: 56, z: -12, scale: 2.1 },
  { x: -64, z: 34, scale: 1.9 },
  { x: 14, z: 54, scale: 1.8 },
  { x: 54, z: 48, scale: 2.0 },
  { x: -8, z: -56, scale: 1.9 },
  { x: 70, z: 6, scale: 1.7 },
];

const VILLAGE_NAME_PREFIXES = [
  "Olympos", "Kynthos", "Inopos", "Filoti", "Apollonas", "Naoussa",
  "Lefkes", "Ano Mera", "Oia", "Pyrgos", "Lindos", "Molyvos",
  "Kampos", "Kokkari", "Vathi", "Plaka", "Phaistos", "Gortyn",
  "Marathi", "Marpissa", "Aliki", "Chora", "Kamares", "Kastro",
];

const VILLAGE_NAME_SUFFIXES = [
  "Hamlet", "Groves", "Orchards", "Terraces", "Springs", "Fields",
  "Meadows", "Vineyards", "Hollow", "Farms", "Pastures", "Vale",
];

const BAY_NAMES = [
  "North Cove", "Sun Bay", "Marble Pier", "East Landing", "Aegean Quay", "Olive Beach",
  "South Haven", "Golden Shore", "West Inlet", "Cypress Point", "Harbor Cove", "Lighthouse Bay",
];

function seededRng(seed) {
  let s = (seed * 2654435761) >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

const TAU = Math.PI * 2;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const adiff = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b));
const round = (v, n = 100) => Math.round(v * n) / n;

function worldRng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffle(arr, rand) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function hash2(x, y, s) {
  let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(s | 0, 1442695041);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}

function noise2(x, y, s) {
  const ix = Math.floor(x), iy = Math.floor(y);
  const fx = x - ix, fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx), uy = fy * fy * (3 - 2 * fy);
  const a = hash2(ix, iy, s), b = hash2(ix + 1, iy, s);
  const c = hash2(ix, iy + 1, s), d = hash2(ix + 1, iy + 1, s);
  return (a + (b - a) * ux) * (1 - uy) + (c + (d - c) * ux) * uy;
}

function toLocal(isl, lx, lz) {
  const r = isl.terrain.rotation, c = Math.cos(r), s = Math.sin(r);
  return [(lx * c + lz * s) / isl.radius, (-lx * s + lz * c) / isl.radius];
}

export function islandLocalOffset(isl, u, v) {
  const r = isl.terrain?.rotation || 0, c = Math.cos(r), s = Math.sin(r);
  return { x: (u * c - v * s) * isl.radius, z: (u * s + v * c) * isl.radius };
}

function generateIslands(worldSeed) {
  const rand = worldRng(worldSeed);
  const pick = (arr) => arr[Math.floor(rand() * arr.length)];
  const range = (a, b) => a + (b - a) * rand();
  const int = (a, b) => a + Math.floor(rand() * (b - a + 1));

  const islands = ISLAND_DEFS.map((d) => ({ ...d }));
  // Shift each island slightly, retaining open sea between neighboring islands.
  for (let i = 0; i < islands.length; i++) {
    const isl = islands[i];
    if (i === 0) continue; // Keep Delos as the map's central reference.
    for (let attempt = 0; attempt < 8; attempt++) {
      const x = round(ISLAND_DEFS[i].x + range(-3.2, 3.2));
      const z = round(ISLAND_DEFS[i].z + range(-3.2, 3.2));
      const safe = islands.every((o, j) => j === i || Math.hypot(o.x - x, o.z - z) >= (o.radius + isl.radius) * 1.22 + 1.5);
      if (safe) { isl.x = x; isl.z = z; break; }
    }
  }

  const remaining = shuffle([...ISLAND_ARCHETYPE_ORDER], rand);
  const extras = shuffle([...ISLAND_ARCHETYPE_ORDER], rand).slice(0, Math.max(0, islands.length - remaining.length));
  const pool = [...remaining, ...extras];
  const order = shuffle(islands.map((_, i) => i), rand);

  for (const i of order) {
    const isl = islands[i];
    let best = 0, bestScore = Infinity;
    for (let p = 0; p < pool.length; p++) {
      let score = rand() * 1.5;
      for (const o of islands) {
        if (!o.archetype || o.archetype !== pool[p]) continue;
        const d = Math.hypot(o.x - isl.x, o.z - isl.z);
        score += d < 65 ? 20 : 90 / d;
      }
      if (score < bestScore) { bestScore = score; best = p; }
    }
    isl.archetype = pool.splice(best, 1)[0];
  }

  // Repair close duplicates by swapping types between islands.
  const mixPenalty = () => {
    let penalty = 0;
    for (let i = 0; i < islands.length; i++) {
      for (let j = i + 1; j < islands.length; j++) {
        const a = islands[i], b = islands[j];
        if (a.archetype && a.archetype === b.archetype) {
          const d = Math.hypot(a.x - b.x, a.z - b.z);
          penalty += Math.max(0, 85 - d) ** 2;
        }
      }
    }
    return penalty;
  };
  for (let pass = 0; pass < 5; pass++) {
    let improved = false;
    let current = mixPenalty();
    for (let i = 0; i < islands.length; i++) {
      for (let j = i + 1; j < islands.length; j++) {
        if (islands[i].archetype === islands[j].archetype) continue;
        [islands[i].archetype, islands[j].archetype] = [islands[j].archetype, islands[i].archetype];
        const next = mixPenalty();
        if (next < current) { current = next; improved = true; }
        else [islands[i].archetype, islands[j].archetype] = [islands[j].archetype, islands[i].archetype];
      }
    }
    if (!improved) break;
  }

  // Shuffle coastal families and relief options independently for visible variety.
  for (let i = 0; i < islands.length; i++) {
    const isl = islands[i];
    const arch = ISLAND_ARCHETYPES[isl.archetype];
    const noiseSeed = Math.floor(rand() * 100000) + 1;
    const modifiers = { ...arch.modifiers };
    const primary = Object.keys(modifiers).find((k) => modifiers[k] > 0);
    if (primary && isl.archetype !== "sacred") {
      modifiers[primary] += pick([0, 0, 0, 2, -2]);
    }
    isl.trait = {
      islandId: isl.id,
      archetype: arch.id,
      name: arch.name,
      icon: arch.icon,
      color: arch.color,
      description: arch.description,
      modifiers,
    };

    const shape = pick(arch.coasts);
    const relief = pick(arch.reliefs);
    const rotation = round(range(0, TAU), 10000);
    const features = [];
    const twin = isl.archetype === "twin";
    const center = () => twin
      ? [(rand() < 0.5 ? -1 : 1) * range(0.5, 0.72), range(-0.15, 0.15)]
      : [range(-0.24, 0.24), range(-0.24, 0.24)];

    const feature = (type, u, v, height, length, width) => {
      const f = { type, u: round(u, 1000), v: round(v, 1000), height: round(height), length: round(length, 1000), width: round(width, 1000), angle: round(range(0, Math.PI), 1000) };
      features.push(f);
      return f;
    };

    if (relief === "peak") {
      const [u, v] = center();
      feature("peak", u, v, range(5.0, 6.6), range(0.28, 0.38), range(0.24, 0.32));
    } else if (relief === "twin") {
      const h = twin ? range(1.8, 2.8) : range(4.6, 6.2);
      const a = range(0, Math.PI);
      if (twin) {
        feature("peak", -0.63, range(-0.1, 0.1), h, 0.25, 0.22);
        feature("peak", 0.63, range(-0.1, 0.1), h * range(0.7, 1.1), 0.25, 0.22);
      } else {
        const sep = range(0.2, 0.27);
        feature("peak", Math.cos(a) * sep, Math.sin(a) * sep, h, range(0.23, 0.29), 0.23);
        feature("peak", -Math.cos(a) * sep, -Math.sin(a) * sep, h * range(0.75, 0.95), range(0.22, 0.28), 0.22);
      }
    } else if (relief === "ridge") {
      const [u, v] = center();
      feature("ridge", u * 0.5, v * 0.5, isl.archetype === "marble" ? range(5.0, 6.0) : range(3.0, 4.2), range(0.38, 0.52), range(0.16, 0.23));
    } else if (relief === "plateau") {
      const [u, v] = center();
      feature("plateau", u * 0.6, v * 0.6, range(2.6, 3.8), range(0.35, 0.48), range(0.27, 0.36));
    } else if (relief === "volcano") {
      const [u, v] = center();
      feature("volcano", u * 0.5, v * 0.5, range(5.5, 6.8), range(0.43, 0.51), range(0.42, 0.49));
      features[features.length - 1].width = features[features.length - 1].length;
    } else if (relief === "temple") {
      const [u, v] = center();
      feature("plateau", u * 0.5, v * 0.5, range(2.5, 3.2), 0.30, 0.30);
    }

    const hillCount = int(arch.hills[0], arch.hills[1]);
    for (let h = 0; h < hillCount; h++) {
      const a = rand() * TAU, d = range(0.08, 0.48);
      const u = twin ? (h % 2 ? -1 : 1) * range(0.43, 0.78) : Math.cos(a) * d;
      const v = twin ? range(-0.25, 0.25) : Math.sin(a) * d;
      const height = isl.archetype === "forest" ? range(0.65, 1.25)
        : isl.archetype === "plains" ? range(0.15, 0.35)
        : range(0.6, 1.7);
      feature(pick(["hill", "hill", "ridge", "plateau"]), u, v, height, range(0.16, 0.30), range(0.13, 0.24));
    }

    const bays = [];
    const bayCount = shape === "twin" ? 0 : shape === "bays" ? int(2, 4) : int(0, 2);
    for (let b = 0; b < bayCount; b++) {
      bays.push({ angle: round((b / Math.max(1, bayCount)) * TAU + range(-0.45, 0.45), 1000), depth: round(range(0.13, 0.27), 1000), width: round(range(0.23, 0.43), 1000) });
    }
    const peninsulas = [];
    if (shape !== "twin") {
      const count = shape === "peninsula" ? int(1, 3) : int(0, 2);
      for (let p = 0; p < count; p++) {
        peninsulas.push({ angle: round(rand() * TAU, 1000), length: round(range(0.10, 0.21), 1000), width: round(range(0.16, 0.30), 1000) });
      }
    }

    let water = null;
    if (!twin && !["volcanic"].includes(isl.archetype) && rand() < 0.68) {
      const kind = pick(["lake", "river"]);
      const a = rand() * TAU;
      water = {
        kind,
        u: round(Math.cos(a) * range(0.30, 0.48), 1000),
        v: round(Math.sin(a) * range(0.30, 0.48), 1000),
        angle: round(a, 1000),
        size: round(range(0.10, 0.15), 1000),
        bend: round(range(0.04, 0.10), 1000),
      };
    }

    const clusters = [];
    const clusterCount = int(3, 6);
    for (let c = 0; c < clusterCount; c++) {
      const a = rand() * TAU, d = Math.sqrt(rand()) * 0.62;
      clusters.push({
        u: round(twin ? (c % 2 ? -1 : 1) * range(0.4, 0.8) : Math.cos(a) * d, 1000),
        v: round(twin ? range(-0.28, 0.28) : Math.sin(a) * d, 1000),
        spread: round(range(0.12, 0.27), 1000),
      });
    }

    isl.terrain = {
      noiseSeed, rotation, shape, relief,
      elongation: round(shape === "elongated" ? range(1.16, 1.24) : range(1.0, 1.1), 1000),
      compression: round(shape === "elongated" ? range(0.62, 0.75) : range(0.80, 0.98), 1000),
      phases: [round(rand() * TAU, 1000), round(rand() * TAU, 1000), round(rand() * TAU, 1000)],
      roughness: round(range(0.07, 0.15), 1000),
      crescent: round(range(0.42, 0.55), 1000),
      lobes: [round(range(0.56, 0.63), 1000), round(range(0.50, 0.57), 1000), round(range(0.51, 0.56), 1000)],
      sandbar: round(range(0.075, 0.11), 1000),
      bays, peninsulas, features, water, clusters,
      forestDensity: round(range(0.82, 1.18), 1000),
      placementRotation: round(rand() * TAU, 1000),
    };
    isl.peak = round(Math.max(2.5, ...features.map((f) => f.height + 1.5)));
  }
  return islands;
}

/** Polar coastline radius shared by placement and rendering. */
export function getIslandCoastRadius(isl, ang) {
  const s = isl.seed || 11;
  const tr = isl.terrain;
  if (!tr) {
    const warp = 1 + Math.sin(ang * 2 + s * 0.7) * 0.13 + Math.cos(ang * 3 - s * 1.1) * 0.09 + Math.sin(ang * 5 + s * 0.4) * 0.04;
    return isl.radius * warp;
  }
  const a = ang - tr.rotation;
  const c = Math.cos(a), sn = Math.sin(a);
  if (tr.shape === "twin") {
    let best = 0;
    for (let side = -1; side <= 1; side += 2) {
      const cx = side * tr.lobes[0];
      const ax = side < 0 ? 0.56 : 0.55;
      const bz = side < 0 ? tr.lobes[1] : tr.lobes[2];
      const A = (c * c) / (ax * ax) + (sn * sn) / (bz * bz);
      const B = (-2 * c * cx) / (ax * ax);
      const C = (cx * cx) / (ax * ax) - 1;
      const disc = B * B - 4 * A * C;
      if (disc >= 0) {
        const hi = (-B + Math.sqrt(disc)) / (2 * A);
        if (hi > best) best = hi;
      }
    }
    const bridge = Math.min(Math.abs(c) > 1e-8 ? tr.lobes[0] / Math.abs(c) : Infinity, Math.abs(sn) > 1e-8 ? tr.sandbar / Math.abs(sn) : Infinity);
    return isl.radius * Math.min(1.25, Math.max(best, bridge));
  }

  let w = 1 / Math.sqrt((c * c) / (tr.elongation * tr.elongation) + (sn * sn) / (tr.compression * tr.compression));
  const n1 = noise2(c * 1.8 + 4, sn * 1.8 + 4, tr.noiseSeed) - 0.5;
  const n2 = noise2(c * 4.2 + 9, sn * 4.2 + 9, tr.noiseSeed + 7) - 0.5;
  w += n1 * tr.roughness * 2 + n2 * 0.075;
  if (tr.shape === "crescent") {
    const d = adiff(a, 0);
    w -= tr.crescent * Math.exp(-(d * d) / 0.30);
    w += 0.13 * Math.exp(-Math.pow((Math.abs(d) - 1.35) / 0.55, 2));
    // Curl the two arms inward at the opening.
    w = Math.max(0.36, w);
  } else if (tr.shape === "noise") {
    w += 0.10 * Math.sin(3 * a + tr.phases[0]) + 0.055 * Math.cos(5 * a + tr.phases[1]);
  }
  for (const b of tr.bays) {
    const d = adiff(a, b.angle);
    w -= b.depth * Math.exp(-(d * d) / (2 * b.width * b.width));
  }
  for (const p of tr.peninsulas) {
    const d = adiff(a, p.angle);
    w += p.length * Math.exp(-(d * d) / (2 * p.width * p.width));
  }
  return isl.radius * clamp(w, 0.34, 1.24);
}

/** Shared inland water mask, in normalized island coordinates. */
export function getIslandWater(isl, lx, lz) {
  const tr = isl.terrain;
  if (!tr?.water) return 0;
  const [u, v] = toLocal(isl, lx, lz);
  const w = tr.water;
  if (w.kind === "lake") {
    const du = (u - w.u) / (w.size * 1.25);
    const dv = (v - w.v) / w.size;
    const d = Math.sqrt(du * du + dv * dv) + (noise2(u * 8 + 3, v * 8 + 3, tr.noiseSeed) - 0.5) * 0.25;
    return 1 - smooth(0.65, 1.05, d);
  }
  const c = Math.cos(w.angle), s = Math.sin(w.angle);
  const along = u * c + v * s;
  const across = -u * s + v * c;
  const center = Math.sin((along - 0.18) * 6) * w.bend;
  const width = 0.035 + 0.025 * smooth(0.2, 1.1, along);
  return smooth(0.12, 0.25, along) * (1 - smooth(width * 0.55, width * 1.25, Math.abs(across - center)));
}

function reliefHeight(f, u, v) {
  const du = u - f.u, dv = v - f.v;
  const c = Math.cos(f.angle), s = Math.sin(f.angle);
  const x = (du * c + dv * s) / f.length;
  const y = (-du * s + dv * c) / f.width;
  const q = x * x + y * y;
  if (q > 9) return 0;
  switch (f.type) {
    case "peak": return f.height * Math.pow(Math.max(0, 1 - Math.sqrt(q) / 1.65), 1.45);
    case "ridge": return f.height * Math.exp(-q * 1.15) * (0.88 + 0.12 * Math.cos(x * 5));
    case "plateau": return f.height * (1 - smooth(0.55, 1.25, Math.sqrt(q)));
    case "volcano": {
      const d = Math.sqrt(q);
      const cone = f.height * Math.pow(Math.max(0, 1 - d / 1.45), 1.05);
      const crater = d < 0.34 ? f.height * 0.50 * (1 - smooth(0.12, 0.34, d)) : 0;
      return Math.max(0, cone - crater);
    }
    default: return f.height * Math.exp(-q * 1.3);
  }
}

/** Deterministic terrain height, shared by game data and renderer. */
export function sampleIslandHeight(isl, lx, lz) {
  const dist = Math.hypot(lx, lz);
  const ang = Math.atan2(lz, lx);
  const coastR = getIslandCoastRadius(isl, ang);
  const t = dist / Math.max(1, coastR);
  if (t >= 1.18) return -3.2;
  if (t >= 1) {
    if (isl.terrain) return Math.max(-3.2, 0.28 - (t - 1) * 19.4);
    return 0.28 - (t - 1) * 19;
  }
  const s = isl.seed || 11;
  const tr = isl.terrain;
  if (!tr) {
    const shoreFade = Math.pow(Math.max(0, 1 - t), 0.75);
    const valleyDip = Math.exp(-Math.pow((t - 0.42) / 0.18, 2)) * 0.45;
    const ridge = Math.sin(lx * 0.24 + s) * Math.cos(lz * 0.24 - s * 0.5) * 0.85;
    const peakBoost = Math.exp(-Math.pow(t / 0.28, 2)) * isl.peak * 0.55;
    return 0.28 + shoreFade * (isl.peak * 0.52) + peakBoost - valleyDip + ridge * Math.max(0, 1 - t * 1.05);
  }

  const [u, v] = toLocal(isl, lx, lz);
  const n = noise2(u * 3.5 + 12, v * 3.5 + 12, tr.noiseSeed + 19) - 0.5;
  let base;
  if (isl.archetype === "windswept") {
    base = 0.28 + 1.85 * (1 - smooth(0.94, 1, t)) + 0.35 * (1 - t);
  } else if (isl.archetype === "plains") {
    base = 0.28 + 0.85 * smooth(0, 0.20, 1 - t);
  } else {
    base = 0.28 + 1.35 * Math.pow(1 - t, 0.85);
  }

  let relief = 0;
  for (const f of tr.features) {
    const h = reliefHeight(f, u, v);
    // Keep mountains distinct while allowing smaller hills to merge naturally.
    relief = Math.max(relief, h) + Math.min(relief, h) * 0.25;
  }
  if (tr.relief === "none" && isl.archetype === "forest") relief = Math.min(relief, 1.35);

  const inland = 1 - smooth(0.62, 0.84, t);
  const rough = isl.archetype === "marble" || isl.archetype === "volcanic" ? 0.65 : isl.archetype === "plains" ? 0.08 : 0.28;
  let h = base + relief * inland + n * rough * (1 - t);

  if (tr.shape === "twin") {
    const sandbar = 1 - smooth(0.16, 0.34, Math.abs(u));
    h = h * (1 - sandbar) + 0.30 * sandbar;
  }
  const water = getIslandWater(isl, lx, lz);
  if (water > 0) h -= water * (tr.water.kind === "lake" ? 0.48 : 0.42) * smooth(0, 0.12, 1 - t);
  return h;
}

export function isWalkableIslandTerrain(isl, lx, lz, inland = true) {
  const t = Math.hypot(lx, lz) / getIslandCoastRadius(isl, Math.atan2(lz, lx));
  if (t > (inland ? 0.63 : 0.93)) return false;
  const h = sampleIslandHeight(isl, lx, lz);
  if (h < 0.4 || getIslandWater(isl, lx, lz) > 0.05) return false;
  if (isl.terrain?.shape === "twin" && Math.abs(toLocal(isl, lx, lz)[0]) < 0.30) return false;
  const e = 0.65;
  const gx = (sampleIslandHeight(isl, lx + e, lz) - sampleIslandHeight(isl, lx - e, lz)) / (2 * e);
  const gz = (sampleIslandHeight(isl, lx, lz + e) - sampleIslandHeight(isl, lx, lz - e)) / (2 * e);
  return Math.hypot(gx, gz) < (inland ? 0.85 : 1.5) && (!inland || h < 4.5);
}

export function getIslandCoastNormal(isl, ang) {
  const e = 0.01;
  const point = (a) => {
    const r = getIslandCoastRadius(isl, a);
    return [Math.cos(a) * r, Math.sin(a) * r];
  };
  const p0 = point(ang - e), p1 = point(ang + e);
  const tx = p1[0] - p0[0], tz = p1[1] - p0[1];
  let nx = tz, nz = -tx;
  const len = Math.hypot(nx, nz) || 1;
  nx /= len; nz /= len;
  const rx = Math.cos(ang), rz = Math.sin(ang);
  // Blend slightly toward the radial direction at sharp bays.
  let dot = nx * rx + nz * rz;
  if (dot < 0.65) {
    nx = nx * 0.45 + rx * 0.55;
    nz = nz * 0.45 + rz * 0.55;
  }
  const normal = Math.atan2(nz, nx);
  return round(normal, 1000);
}

function placeVariedVillages(isl, villages) {
  const tr = isl.terrain;
  const rand = worldRng(tr.noiseSeed * 31 + 7);
  const candidates = [];
  for (let i = 0; i < 260; i++) {
    let a = tr.rotation + tr.placementRotation + rand() * TAU;
    let t = 0.25 + rand() * 0.36;
    if (tr.shape === "twin") {
      // Distribute across both lobes, away from the sandbar.
      const side = i % 2;
      a = tr.rotation + (side ? Math.PI : 0) + (rand() - 0.5) * 1.5;
      t = 0.34 + rand() * 0.28;
    }
    const r = getIslandCoastRadius(isl, a) * t;
    const lx = Math.cos(a) * r, lz = Math.sin(a) * r;
    if (!isWalkableIslandTerrain(isl, lx, lz, true)) continue;
    candidates.push({ lx, lz, side: toLocal(isl, lx, lz)[0] < 0 ? 0 : 1 });
  }
  if (candidates.length < villages.length) {
    for (let i = 0; i < 360; i++) {
      const a = (i / 360) * TAU;
      for (const t of [0.22, 0.32, 0.42, 0.52, 0.60]) {
        const r = getIslandCoastRadius(isl, a) * t;
        const lx = Math.cos(a) * r, lz = Math.sin(a) * r;
        if (sampleIslandHeight(isl, lx, lz) > 0.4 && getIslandWater(isl, lx, lz) < 0.05 &&
            (tr.shape !== "twin" || Math.abs(toLocal(isl, lx, lz)[0]) >= 0.3)) {
          candidates.push({ lx, lz, side: toLocal(isl, lx, lz)[0] < 0 ? 0 : 1 });
        }
      }
    }
  }
  const chosen = [];
  for (let i = 0; i < villages.length; i++) {
    const pool = tr.shape === "twin" ? candidates.filter((c) => c.side === i % 2) : candidates;
    let best = pool[0], bestScore = -Infinity;
    if (!chosen.length) {
      best = pool[Math.floor(rand() * pool.length)];
    } else {
      for (const c of pool) {
        let min = Infinity;
        for (const p of chosen) min = Math.min(min, Math.hypot(c.lx - p.lx, c.lz - p.lz));
        const score = min * (0.90 + rand() * 0.20);
        if (score > bestScore) { bestScore = score; best = c; }
      }
    }
    chosen.push(best);
    villages[i].x = round(isl.x + best.lx);
    villages[i].z = round(isl.z + best.lz);
  }
  return villages;
}

function variedCoastAngles(isl, count) {
  const tr = isl.terrain;
  const rand = worldRng(tr.noiseSeed * 17 + 91);
  const start = tr.rotation + tr.placementRotation;
  const N = 360;
  const cumulative = [0];
  let prev = null;
  for (let i = 0; i <= N; i++) {
    const a = start + (i / N) * TAU;
    const r = getIslandCoastRadius(isl, a);
    const p = [Math.cos(a) * r, Math.sin(a) * r];
    if (prev) {
      let weight = 1;
      if (tr.shape === "twin" && Math.abs(Math.cos(a - tr.rotation) * r / isl.radius) < 0.30) weight = 0;
      cumulative.push(cumulative[cumulative.length - 1] + Math.hypot(p[0] - prev[0], p[1] - prev[1]) * weight);
    }
    prev = p;
  }
  const total = cumulative[cumulative.length - 1];
  const angles = [];
  let j = 1;
  for (let i = 0; i < count; i++) {
    const target = ((i + 0.5 + (rand() - 0.5) * 0.30) / count) * total;
    while (j < N && cumulative[j] < target) j++;
    angles.push(adiff(start + (j / N) * TAU, 0));
  }
  return angles;
}

/** Deterministically builds the 6 inland farming villages for one island, each with 1 unique trade pair. */
export function generateIslandVillages(isl) {
  const rand = seededRng(isl.seed * 97 + 13);
  const pairs = VILLAGE_TRADE_PAIRS.map((p) => ({ ...p }));
  // Deterministic Fisher-Yates shuffle so all 6 trades are unique on the island
  for (let i = pairs.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [pairs[i], pairs[j]] = [pairs[j], pairs[i]];
  }

  const baseAngle = rand() * Math.PI * 2;
  const villages = [];
  for (let i = 0; i < VILLAGES_PER_ISLAND; i++) {
    const ang = baseAngle + (i / VILLAGES_PER_ISLAND) * Math.PI * 2 + (rand() - 0.5) * 0.24;
    const coastR = getIslandCoastRadius(isl, ang);
    // Strictly INLAND (32% to 52% of coastline radius)
    const r = coastR * (0.34 + rand() * 0.16);
    const x = Math.round((isl.x + Math.cos(ang) * r) * 100) / 100;
    const z = Math.round((isl.z + Math.sin(ang) * r) * 100) / 100;
    const pref = VILLAGE_NAME_PREFIXES[(isl.seed + i * 3) % VILLAGE_NAME_PREFIXES.length];
    const suff = VILLAGE_NAME_SUFFIXES[(isl.seed + i * 5) % VILLAGE_NAME_SUFFIXES.length];
    const ratioBonus = Math.round((rand() * 0.1) * 100) / 100; // +0.00..+0.10 variety
    villages.push({
      id: `v_${isl.id.replace("isl_", "")}_${i + 1}`,
      islandId: isl.id,
      slotIndex: i,
      name: `${pref} ${suff}`,
      x,
      z,
      mood: 88 + Math.floor(rand() * 10),
      level: 1,
      cooldownUntil: 0,
      owner: null,
      defenders: isl.id === "isl_delos" ? 0 : 2,
      trade: {
        give: pairs[i].give,
        receive: pairs[i].receive,
        ratioBonus,
      },
      upgrade: null,
    });
  }
  if (isl.terrain) return placeVariedVillages(isl, villages);
  return villages;
}

/** Deterministically builds the 12 coastal city spots around an island's shoreline. */
export function generateIslandCitySpots(isl) {
  const spots = [];
  const startAngle = ((isl.seed % 12) / 12) * Math.PI * 2;
  const variedAngles = isl.terrain ? variedCoastAngles(isl, CITY_SPOTS_PER_ISLAND) : null;
  for (let i = 0; i < CITY_SPOTS_PER_ISLAND; i++) {
    let ang = variedAngles ? variedAngles[i] : startAngle + (i / CITY_SPOTS_PER_ISLAND) * Math.PI * 2;
    let coastR = getIslandCoastRadius(isl, ang);
    // Right near the coast (84% of coastline radius) with outward sea angle for the pier
    let fraction = 0.84;
    const r0Ang = ang;
    let normal = Math.round(ang * 1000) / 1000;
    if (isl.terrain) {
      fraction = 0.82 + ((isl.terrain.noiseSeed + i * 7) % 5) * 0.015;
      // Choose a coastal position whose pier reaches open water.
      const coast = coastR;
      normal = getIslandCoastNormal(isl, r0Ang);
      const reachesSea = (f, direction) => {
        const x = Math.cos(r0Ang) * coast * f;
        const z = Math.sin(r0Ang) * coast * f;
        if (!isWalkableIslandTerrain(isl, x, z, false)) return false;
        let leftLand = false;
        for (let d = 0.5; d <= isl.radius * 0.40; d += 0.5) {
          const px = x + Math.cos(direction) * d;
          const pz = z + Math.sin(direction) * d;
          const pt = Math.hypot(px, pz) / getIslandCoastRadius(isl, Math.atan2(pz, px));
          if (pt >= 1) leftLand = true;
          else if (leftLand) return false;
        }
        return leftLand;
      };
      if (!reachesSea(fraction, normal)) {
        let found = false;
        for (const direction of [normal, round(ang, 1000)]) {
          for (const f of [fraction, 0.86, 0.89, 0.91]) {
            if (reachesSea(f, direction)) { fraction = f; normal = direction; found = true; break; }
          }
          if (found) break;
        }
        if (!found) {
          outer: for (const delta of [0.06, -0.06, 0.12, -0.12, 0.18, -0.18, 0.24, -0.24]) {
            const a = adiff(ang + delta, 0);
            const cr = getIslandCoastRadius(isl, a);
            const direction = Math.round(a * 1000) / 1000;
            for (const f of [0.82, 0.85, 0.88]) {
              const x = Math.cos(a) * cr * f, z = Math.sin(a) * cr * f;
              if (!isWalkableIslandTerrain(isl, x, z, false)) continue;
              let left = false, valid = true;
              for (let d = 0.5; d <= isl.radius * 0.40; d += 0.5) {
                const px = x + Math.cos(direction) * d, pz = z + Math.sin(direction) * d;
                const pt = Math.hypot(px, pz) / getIslandCoastRadius(isl, Math.atan2(pz, px));
                if (pt >= 1) left = true;
                else if (left) { valid = false; break; }
              }
              if (left && valid) {
                ang = a; coastR = cr; fraction = f; normal = direction;
                break outer;
              }
            }
          }
        }
      }
    }
    const r = coastR * fraction;
    const x = Math.round((isl.x + Math.cos(ang) * r) * 100) / 100;
    const z = Math.round((isl.z + Math.sin(ang) * r) * 100) / 100;
    spots.push({
      id: `spot_${isl.id.replace("isl_", "")}_${i + 1}`,
      islandId: isl.id,
      slotIndex: i,
      name: `${isl.name} ${BAY_NAMES[i % BAY_NAMES.length]}`,
      x,
      z,
      coastAngle: normal,
      claimedBy: null,
    });
  }
  return spots;
}

/** Finds the nearest unclaimed coastal spot on an island (or any island if islandId is null). */
export function findNearestEmptySpot(world, islandId, x = 0, z = 0) {
  const spots = (world?.colonySpots || []).filter(
    (s) => !s.claimedBy && (!islandId || s.islandId === islandId)
  );
  if (!spots.length) return null;
  spots.sort((a, b) => Math.hypot(a.x - x, a.z - z) - Math.hypot(b.x - x, b.z - z));
  return spots[0];
}

const worldCache = new Map();

/** Cached deterministic generation; each caller receives an independent mutable world. */
export function createInitialWorld(now = Date.now(), worldSeed = DEFAULT_WORLD_SEED) {
  const seed = worldSeed >>> 0;
  let base = worldCache.get(seed);
  if (!base) {
    base = generateInitialWorld(0, seed);
    if (worldCache.size >= 8) worldCache.delete(worldCache.keys().next().value);
    worldCache.set(seed, base);
  }
  const world = JSON.parse(JSON.stringify(base));
  for (const id of Object.keys(base.aiCities)) {
    const initial = base.aiCities[id].nextAiActionAt;
    if (initial < 9e15) world.aiCities[id].nextAiActionAt = initial + now;
  }
  return world;
}

function generateInitialWorld(now = Date.now(), worldSeed = DEFAULT_WORLD_SEED) {
  const islands = generateIslands(worldSeed >>> 0);
  const villages = [];
  const colonySpots = [];

  for (const isl of islands) {
    villages.push(...generateIslandVillages(isl));
    colonySpots.push(...generateIslandCitySpots(isl));
  }

  // Helper to claim a coastal spot for an AI city (returns its x, z, spotId)
  const claimSpotFor = (islandId, slotIdx, ownerId) => {
    const spot = colonySpots.find((s) => s.islandId === islandId && s.slotIndex === slotIdx)
      || colonySpots.find((s) => s.islandId === islandId && !s.claimedBy);
    if (!spot) return { x: 0, z: 0, spotId: null };
    spot.claimedBy = ownerId;
    return { x: spot.x, z: spot.z, spotId: spot.id };
  };

  // Reserve Delos slot 0 for the player's starting city
  const starterSpot = colonySpots.find((s) => s.islandId === "isl_delos" && s.slotIndex === 0);
  if (starterSpot) starterSpot.claimedBy = "self";

  const pBandit = claimSpotFor("isl_delos", 4, "ai_bandit_hold");
  const pSparta = claimSpotFor("isl_delos", 8, "ai_sparta");
  const pCorinth = claimSpotFor("isl_naxos", 2, "ai_corinth");
  const pThebes = claimSpotFor("isl_paros", 3, "ai_thebes");
  const pAthens = claimSpotFor("isl_mykonos", 1, "ai_athens");
  const pRhodes = claimSpotFor("isl_rhodes", 5, "ai_rhodes");
  const pLesbos = claimSpotFor("isl_lesbos", 2, "ai_lesbos");
  const pKnossos = claimSpotFor("isl_crete", 4, "ai_knossos");
  const pTinos = claimSpotFor("isl_tinos", 6, "ai_tinos");

  const aiCities = {
    ai_bandit_hold: {
      id: "ai_bandit_hold",
      name: "Bandit Hold",
      owner: "Training Camp",
      allianceId: null,
      islandId: "isl_delos",
      ...pBandit,
      wallLevel: 0,
      points: 120,
      isTrainingOutpost: true,
      resources: { wood: 250, stone: 200, silver: 180 },
      units: { swordsman: 4 },
      nextAiActionAt: 9e15,
    },
    ai_sparta: {
      id: "ai_sparta",
      name: "New Sparta",
      owner: "Leonidas (AI)",
      allianceId: "al_spartan",
      islandId: "isl_delos",
      ...pSparta,
      wallLevel: 1,
      points: 420,
      resources: { wood: 450, stone: 420, silver: 380 },
      units: { swordsman: 4, slinger: 2, hoplite: 3, bireme: 1 },
      nextAiActionAt: now + 90000,
    },
    ai_corinth: {
      id: "ai_corinth",
      name: "Corinthia",
      owner: "Periander (AI)",
      allianceId: "al_aegean",
      islandId: "isl_naxos",
      ...pCorinth,
      wallLevel: 2,
      points: 680,
      resources: { wood: 650, stone: 600, silver: 550 },
      units: { swordsman: 6, archer: 4, hoplite: 5, bireme: 2, light_ship: 1 },
      nextAiActionAt: now + 120000,
    },
    ai_thebes: {
      id: "ai_thebes",
      name: "Thebes",
      owner: "Epaminondas (AI)",
      allianceId: "al_spartan",
      islandId: "isl_paros",
      ...pThebes,
      wallLevel: 2,
      points: 590,
      resources: { wood: 520, stone: 580, silver: 480 },
      units: { swordsman: 5, hoplite: 6, slinger: 3, bireme: 1 },
      nextAiActionAt: now + 150000,
    },
    ai_athens: {
      id: "ai_athens",
      name: "Athenai",
      owner: "Pericles (AI)",
      allianceId: "al_delian",
      islandId: "isl_mykonos",
      ...pAthens,
      wallLevel: 3,
      points: 890,
      resources: { wood: 820, stone: 790, silver: 910 },
      units: { swordsman: 8, archer: 6, hoplite: 7, bireme: 3, light_ship: 2 },
      nextAiActionAt: now + 180000,
    },
    ai_rhodes: {
      id: "ai_rhodes",
      name: "Colossus Port",
      owner: "Diagoras (AI)",
      allianceId: "al_aegean",
      islandId: "isl_rhodes",
      ...pRhodes,
      wallLevel: 3,
      points: 940,
      resources: { wood: 900, stone: 850, silver: 880 },
      units: { swordsman: 9, slinger: 6, hoplite: 8, trireme: 1, bireme: 2 },
      nextAiActionAt: now + 210000,
    },
    ai_lesbos: {
      id: "ai_lesbos",
      name: "Mytilene",
      owner: "Pittacus (AI)",
      allianceId: "al_delian",
      islandId: "isl_lesbos",
      ...pLesbos,
      wallLevel: 1,
      points: 510,
      resources: { wood: 540, stone: 480, silver: 510 },
      units: { swordsman: 5, archer: 4, hoplite: 4, bireme: 1 },
      nextAiActionAt: now + 170000,
    },
    ai_knossos: {
      id: "ai_knossos",
      name: "Knossos",
      owner: "Minos (AI)",
      allianceId: "al_aegean",
      islandId: "isl_crete",
      ...pKnossos,
      wallLevel: 4,
      points: 1240,
      resources: { wood: 1100, stone: 1050, silver: 1200 },
      units: { swordsman: 10, hoplite: 10, archer: 8, trireme: 2, bireme: 3 },
      nextAiActionAt: now + 230000,
    },
    ai_tinos: {
      id: "ai_tinos",
      name: "Poseidonia",
      owner: "Nereus (AI)",
      allianceId: "al_delian",
      islandId: "isl_tinos",
      ...pTinos,
      wallLevel: 2,
      points: 630,
      resources: { wood: 610, stone: 590, silver: 640 },
      units: { swordsman: 6, slinger: 5, hoplite: 5, bireme: 2 },
      nextAiActionAt: now + 200000,
    },
  };

  return {
    layoutVersion: 22,
    seed: worldSeed >>> 0,
    islands,
    villages,
    villageSpots: [], // Legacy empty-spot flow replaced by per-player Grepolis-style village unlocking
    aiCities,
    colonySpots,
  };
}

export function createInitialSocial(now = Date.now()) {
  return {
    playerAllianceId: null,
    alliances: {
      al_delian: {
        id: "al_delian",
        name: "Delian League",
        tag: "DEL",
        description: "Maritime confederation of free Aegean poleis led by Athenai.",
        members: ["Pericles (AI)", "Pittacus (AI)", "Nereus (AI)"],
      },
      al_spartan: {
        id: "al_spartan",
        name: "Peloponnesian Pact",
        tag: "PEL",
        description: "Iron phalanxes of New Sparta and Thebes.",
        members: ["Leonidas (AI)", "Epaminondas (AI)"],
      },
      al_aegean: {
        id: "al_aegean",
        name: "Aegean Traders",
        tag: "AEG",
        description: "Wealthy merchant cities of Corinthia, Rhodes, and Knossos.",
        members: ["Periander (AI)", "Diagoras (AI)", "Minos (AI)"],
      },
    },
    allianceChat: [
      { id: "chat_0", author: "Herald", text: "Join an alliance or found your own to coordinate attacks and support!", at: now },
    ],
    messages: [
      {
        id: "msg_welcome",
        from: "Pericles (AI)",
        subject: "Welcome to the Aegean",
        body: "Greetings, Archon! Unlock the 6 inland farming villages on Delos (your first is free!) and trade with them to grow quickly.",
        at: now,
        read: false,
      },
    ],
  };
}

export function distanceBetween(a, b) {
  return Math.hypot((a.x || 0) - (b.x || 0), (a.z || 0) - (b.z || 0));
}

export function getDistance(a, b) {
  return Math.hypot((a?.x || 0) - (b?.x || 0), (a?.z || 0) - (b?.z || 0));
}

/** Preserve island, entity ids and ownership while moving a saved v20/v21 world to new terrain. */
export function migrateIslandLayout(data, now = Date.now(), forcedSeed = null) {
  const world = data.world;
  const seed = forcedSeed ?? world.seed ?? DEFAULT_WORLD_SEED;
  const fresh = createInitialWorld(now, seed);
  const oldSpots = world.colonySpots || [];
  const oldSpotMap = new Map(oldSpots.map((s) => [s.id, s]));
  const previousIslands = world.islands || [];

  world.islands = fresh.islands.map((isl) => {
    const prev = previousIslands.find((o) => o.id === isl.id);
    return prev ? { ...prev, ...isl } : isl;
  });
  for (const prev of previousIslands) {
    if (!fresh.islands.some((i) => i.id === prev.id)) world.islands.push(prev);
  }

  const oldVillages = new Map((world.villages || []).map((v) => [v.id, v]));
  world.villages = fresh.villages.map((fv) => {
    const prev = oldVillages.get(fv.id);
    if (!prev) return fv;
    return { ...fv, ...prev, x: fv.x, z: fv.z, islandId: fv.islandId, trade: prev.trade || fv.trade };
  });
  for (const v of oldVillages.values()) {
    if (!fresh.villages.some((f) => f.id === v.id)) world.villages.push(v);
  }

  world.colonySpots = fresh.colonySpots.map((sp) => {
    const prev = oldSpotMap.get(sp.id);
    if (prev) return { ...sp, claimedBy: prev.claimedBy ?? null };
    return { ...sp, claimedBy: sp.claimedBy === "self" ? null : sp.claimedBy };
  });

  const used = new Set();
  const moveCity = (city, key) => {
    if (!city) return;
    let id = city.spotId;
    let old = oldSpots.find((s) => s.id === id && s.islandId === city.islandId);
    if (!old && city.islandId) {
      const same = oldSpots.filter((s) => s.islandId === city.islandId);
      const matching = same.filter((s) => !used.has(s.id));
      const owned = matching.find((s) => s.claimedBy === key);
      const pool = matching.length ? matching : same;
      old = same.find((s) => Math.hypot(s.x - city.x, s.z - city.z) < 0.05)
        || owned
        || [...pool].sort((a, b) => Math.hypot(a.x - city.x, a.z - city.z) - Math.hypot(b.x - city.x, b.z - city.z))[0];
      id = old?.id;
    }
    let spot = world.colonySpots.find((s) => s.id === id && s.islandId === city.islandId);
    if (!spot) spot = world.colonySpots.find((s) => s.islandId === city.islandId && !s.claimedBy && !used.has(s.id));
    if (spot) {
      city.x = spot.x;
      city.z = spot.z;
      city.spotId = spot.id;
      used.add(spot.id);
      if (!spot.claimedBy) spot.claimedBy = key;
    }
  };
  for (const [aid, ai] of Object.entries(world.aiCities || {})) moveCity(ai, aid);
  for (const city of Object.values(data.cities || {})) moveCity(city, "self");

  world.seed = fresh.seed;
  world.layoutVersion = 22;
}
