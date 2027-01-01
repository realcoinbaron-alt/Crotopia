import * as THREE from "three";
import { getBuildingEra } from "../game/data/buildings.js";

// Shared primitive geometries (reused across all 13 buildings & 40 levels)
const G = {
  box: new THREE.BoxGeometry(1, 1, 1),
  cyl8: new THREE.CylinderGeometry(0.5, 0.5, 1, 8),
  cyl6: new THREE.CylinderGeometry(0.5, 0.5, 1, 6),
  cone4: new THREE.ConeGeometry(0.7, 1, 4),
  cone8: new THREE.ConeGeometry(0.5, 1, 8),
  sphere: new THREE.SphereGeometry(0.5, 8, 6),
  torus: new THREE.TorusGeometry(0.5, 0.08, 6, 16),
};

// Era-keyed material palettes (1: Primitive, 2: Village, 3: Classical, 4: Golden Age, 5: Monumental)
const ERA_PALETTES = {
  1: {
    base: new THREE.MeshStandardMaterial({ color: 0x8a7554, roughness: 0.96 }),
    wall: new THREE.MeshStandardMaterial({ color: 0x7c5834, roughness: 0.92 }),
    trim: new THREE.MeshStandardMaterial({ color: 0x54381e, roughness: 0.94 }),
    roof: new THREE.MeshStandardMaterial({ color: 0xc9a85c, roughness: 0.95 }), // woven thatch
    column: new THREE.MeshStandardMaterial({ color: 0x6b4726, roughness: 0.9 }),
    accent: new THREE.MeshStandardMaterial({ color: 0xb84a39, roughness: 0.85 }),
    frieze: new THREE.MeshStandardMaterial({ color: 0x6e4e2e, roughness: 0.9 }),
  },
  2: {
    base: new THREE.MeshStandardMaterial({ color: 0xa69b86, roughness: 0.9 }),
    wall: new THREE.MeshStandardMaterial({ color: 0xd9c29e, roughness: 0.88 }), // mud brick & plaster
    trim: new THREE.MeshStandardMaterial({ color: 0x6b4423, roughness: 0.88 }), // timber beams
    roof: new THREE.MeshStandardMaterial({ color: 0xb85e38, roughness: 0.82 }), // rustic clay tiles
    column: new THREE.MeshStandardMaterial({ color: 0x8a5e36, roughness: 0.85 }),
    accent: new THREE.MeshStandardMaterial({ color: 0x3b6e9c, roughness: 0.8 }),
    frieze: new THREE.MeshStandardMaterial({ color: 0x99653c, roughness: 0.85 }),
  },
  3: {
    base: new THREE.MeshStandardMaterial({ color: 0xbeb7a8, roughness: 0.82 }),
    wall: new THREE.MeshStandardMaterial({ color: 0xe6dfd1, roughness: 0.78 }), // carved limestone
    trim: new THREE.MeshStandardMaterial({ color: 0xd2c7b2, roughness: 0.75 }),
    roof: new THREE.MeshStandardMaterial({ color: 0xc95232, roughness: 0.72 }), // terracotta
    column: new THREE.MeshStandardMaterial({ color: 0xf0eadc, roughness: 0.7 }),
    accent: new THREE.MeshStandardMaterial({ color: 0x2c68a3, roughness: 0.65 }),
    frieze: new THREE.MeshStandardMaterial({ color: 0x36669c, roughness: 0.7 }),
  },
  4: {
    base: new THREE.MeshStandardMaterial({ color: 0xe2ddd2, roughness: 0.62 }),
    wall: new THREE.MeshStandardMaterial({ color: 0xf7f4ec, roughness: 0.52 }), // gleaming marble
    trim: new THREE.MeshStandardMaterial({ color: 0xc9963e, roughness: 0.35, metalness: 0.68 }), // bronze
    roof: new THREE.MeshStandardMaterial({ color: 0x265b94, roughness: 0.55 }), // royal Aegean painted tile
    column: new THREE.MeshStandardMaterial({ color: 0xfbf9f3, roughness: 0.48 }),
    accent: new THREE.MeshStandardMaterial({ color: 0xd4a442, roughness: 0.32, metalness: 0.72 }),
    frieze: new THREE.MeshStandardMaterial({ color: 0x1d4e89, roughness: 0.55 }), // painted frieze
  },
  5: {
    base: new THREE.MeshStandardMaterial({ color: 0xf2eee4, roughness: 0.42 }),
    wall: new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.35 }), // monumental white marble
    trim: new THREE.MeshStandardMaterial({ color: 0xf7cf4a, roughness: 0.24, metalness: 0.85 }), // solid gold
    roof: new THREE.MeshStandardMaterial({ color: 0xe6b835, roughness: 0.26, metalness: 0.82 }), // gilded gold roof
    column: new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.35 }),
    accent: new THREE.MeshStandardMaterial({ color: 0xffd84d, roughness: 0.22, metalness: 0.88 }),
    frieze: new THREE.MeshStandardMaterial({ color: 0xf2c230, roughness: 0.28, metalness: 0.8 }),
  },
};

// Shared prop materials
const PM = {
  wood: new THREE.MeshStandardMaterial({ color: 0x6f4726, roughness: 0.9 }),
  woodLight: new THREE.MeshStandardMaterial({ color: 0xa47449, roughness: 0.88 }),
  straw: new THREE.MeshStandardMaterial({ color: 0xdec064, roughness: 0.94 }),
  clay: new THREE.MeshStandardMaterial({ color: 0xc2683a, roughness: 0.8 }),
  stone: new THREE.MeshStandardMaterial({ color: 0x9b958a, roughness: 0.9 }),
  marble: new THREE.MeshStandardMaterial({ color: 0xf5f2e9, roughness: 0.55 }),
  bronze: new THREE.MeshStandardMaterial({ color: 0xce9a3e, roughness: 0.35, metalness: 0.7 }),
  gold: new THREE.MeshStandardMaterial({ color: 0xf6cd46, roughness: 0.25, metalness: 0.85 }),
  crimson: new THREE.MeshStandardMaterial({ color: 0xc42a2a, roughness: 0.72 }),
  blue: new THREE.MeshStandardMaterial({ color: 0x2b6ba8, roughness: 0.72 }),
  white: new THREE.MeshStandardMaterial({ color: 0xf7f2e6, roughness: 0.85 }),
  green: new THREE.MeshStandardMaterial({ color: 0x3b7339, roughness: 0.88 }),
  flowerRed: new THREE.MeshStandardMaterial({ color: 0xe35050, roughness: 0.8 }),
  flowerGold: new THREE.MeshStandardMaterial({ color: 0xf2c94c, roughness: 0.8 }),
  flame: new THREE.MeshStandardMaterial({ color: 0xff7722, emissive: 0xff4500, emissiveIntensity: 1.15, roughness: 0.35 }),
  iron: new THREE.MeshStandardMaterial({ color: 0x6b727c, roughness: 0.45, metalness: 0.7 }),
  dark: new THREE.MeshStandardMaterial({ color: 0x1c1c22, roughness: 0.95 }),
};

function mesh(geo, mat, sx, sy, sz, px, py, pz, rx = 0, ry = 0, rz = 0) {
  const o = new THREE.Mesh(geo, mat);
  o.scale.set(sx, sy, sz);
  o.position.set(px, py, pz);
  if (rx || ry || rz) o.rotation.set(rx, ry, rz);
  o.castShadow = true;
  o.receiveShadow = true;
  return o;
}

// Per-level small detail prop builders (all low-poly, shared geometries)
function buildProp(kind, pal) {
  const g = new THREE.Group();
  switch (kind) {
    case "archeryTarget":
      g.add(mesh(G.box, PM.wood, 0.08, 0.75, 0.08, -0.14, 0.38, 0, 0, 0, 0.15));
      g.add(mesh(G.box, PM.wood, 0.08, 0.75, 0.08, 0.14, 0.38, 0, 0, 0, -0.15));
      g.add(mesh(G.cyl8, PM.straw, 0.56, 0.14, 0.56, 0, 0.58, 0.04, Math.PI / 2, 0, 0));
      g.add(mesh(G.cyl8, PM.crimson, 0.32, 0.16, 0.32, 0, 0.58, 0.05, Math.PI / 2, 0, 0));
      g.add(mesh(G.cyl8, PM.white, 0.14, 0.17, 0.14, 0, 0.58, 0.06, Math.PI / 2, 0, 0));
      break;
    case "trainingDummy":
      g.add(mesh(G.cyl6, PM.wood, 0.12, 1.05, 0.12, 0, 0.52, 0));
      g.add(mesh(G.box, PM.wood, 0.72, 0.1, 0.1, 0, 0.78, 0));
      g.add(mesh(G.cyl8, PM.straw, 0.32, 0.44, 0.32, 0, 0.68, 0));
      g.add(mesh(G.sphere, PM.straw, 0.28, 0.28, 0.28, 0, 1.02, 0));
      break;
    case "banner":
      g.add(mesh(G.cyl6, PM.wood, 0.07, 1.65, 0.07, 0, 0.82, 0));
      g.add(mesh(G.box, pal.accent, 0.46, 0.72, 0.04, 0.24, 1.24, 0));
      g.add(mesh(G.sphere, pal.trim, 0.14, 0.14, 0.14, 0, 1.68, 0));
      break;
    case "torch":
      g.add(mesh(G.cyl6, PM.iron, 0.1, 1.15, 0.1, 0, 0.58, 0));
      g.add(mesh(G.cyl8, PM.bronze, 0.26, 0.16, 0.26, 0, 1.15, 0));
      g.add(mesh(G.cone8, PM.flame, 0.24, 0.42, 0.24, 0, 1.4, 0));
      break;
    case "brazier":
      g.add(mesh(G.cyl8, pal.trim, 0.46, 0.42, 0.46, 0, 0.21, 0));
      g.add(mesh(G.cyl8, PM.iron, 0.56, 0.18, 0.56, 0, 0.48, 0));
      g.add(mesh(G.cone8, PM.flame, 0.4, 0.56, 0.4, 0, 0.82, 0));
      break;
    case "crate":
      g.add(mesh(G.box, PM.woodLight, 0.48, 0.44, 0.48, 0, 0.22, 0));
      g.add(mesh(G.box, PM.wood, 0.34, 0.34, 0.34, 0.26, 0.17, 0.18));
      break;
    case "amphora":
      g.add(mesh(G.sphere, PM.clay, 0.34, 0.44, 0.34, -0.14, 0.24, 0));
      g.add(mesh(G.cyl6, PM.clay, 0.14, 0.2, 0.14, -0.14, 0.5, 0));
      g.add(mesh(G.sphere, PM.clay, 0.28, 0.36, 0.28, 0.18, 0.2, 0.12));
      break;
    case "statue":
      g.add(mesh(G.box, pal.base, 0.52, 0.42, 0.52, 0, 0.21, 0));
      g.add(mesh(G.cyl8, pal.column, 0.26, 0.78, 0.26, 0, 0.8, 0));
      g.add(mesh(G.sphere, pal.trim, 0.22, 0.22, 0.22, 0, 1.3, 0));
      break;
    case "marketStall":
      g.add(mesh(G.box, PM.wood, 0.92, 0.42, 0.52, 0, 0.21, 0));
      g.add(mesh(G.cyl6, PM.wood, 0.06, 0.95, 0.06, -0.42, 0.48, -0.22));
      g.add(mesh(G.cyl6, PM.wood, 0.06, 0.95, 0.06, 0.42, 0.48, -0.22));
      g.add(mesh(G.box, pal.accent, 1.0, 0.08, 0.68, 0, 0.96, 0, 0.18, 0, 0));
      break;
    case "flowers":
      g.add(mesh(G.box, PM.green, 0.66, 0.14, 0.42, 0, 0.07, 0));
      g.add(mesh(G.sphere, PM.flowerRed, 0.16, 0.16, 0.16, -0.18, 0.18, 0));
      g.add(mesh(G.sphere, PM.flowerGold, 0.16, 0.16, 0.16, 0.02, 0.2, 0.06));
      g.add(mesh(G.sphere, PM.flowerRed, 0.15, 0.15, 0.15, 0.2, 0.18, -0.04));
      break;
    case "weaponRack":
      g.add(mesh(G.box, PM.wood, 0.78, 0.08, 0.26, 0, 0.06, 0));
      g.add(mesh(G.box, PM.wood, 0.74, 0.08, 0.1, 0, 0.56, 0));
      for (const sx of [-0.24, 0, 0.24]) {
        g.add(mesh(G.cyl6, PM.woodLight, 0.04, 1.1, 0.04, sx, 0.55, 0));
        g.add(mesh(G.cone8, PM.iron, 0.08, 0.18, 0.08, sx, 1.14, 0));
      }
      break;
    case "logPile":
      for (const [lx, ly] of [[-0.18, 0.12], [0, 0.12], [0.18, 0.12], [-0.09, 0.26], [0.09, 0.26]]) {
        g.add(mesh(G.cyl6, PM.wood, 0.16, 0.85, 0.16, lx, ly, 0, Math.PI / 2, 0, 0));
      }
      break;
    case "stoneBlock":
      g.add(mesh(G.box, PM.stone, 0.58, 0.38, 0.44, 0, 0.19, 0));
      g.add(mesh(G.box, PM.marble, 0.38, 0.26, 0.34, 0.12, 0.51, -0.04));
      break;
    case "wheatSheaf":
      g.add(mesh(G.cyl8, PM.straw, 0.42, 0.62, 0.42, -0.15, 0.31, 0));
      g.add(mesh(G.cyl8, PM.straw, 0.38, 0.56, 0.38, 0.18, 0.28, 0.12));
      break;
    case "cypress":
      g.add(mesh(G.cyl6, PM.wood, 0.12, 0.45, 0.12, 0, 0.22, 0));
      g.add(mesh(G.cone8, PM.green, 0.52, 1.55, 0.52, 0, 1.12, 0));
      break;
    case "shieldDisplay":
      g.add(mesh(G.cyl6, PM.wood, 0.08, 0.9, 0.08, 0, 0.45, 0));
      g.add(mesh(G.cyl8, PM.bronze, 0.52, 0.1, 0.52, 0, 0.68, 0.06, Math.PI / 2, 0, 0));
      g.add(mesh(G.cyl8, PM.crimson, 0.34, 0.12, 0.34, 0, 0.68, 0.07, Math.PI / 2, 0, 0));
      break;
    case "scrollStand":
      g.add(mesh(G.cyl6, pal.column, 0.2, 0.68, 0.2, 0, 0.34, 0));
      g.add(mesh(G.box, PM.white, 0.42, 0.08, 0.32, 0, 0.72, 0, 0.28, 0, 0));
      break;
    default:
      g.add(mesh(G.box, pal.trim, 0.36, 0.36, 0.36, 0, 0.18, 0));
  }
  return g;
}

// Per-building prop pools (cycled deterministically for every level 1..40)
const BUILDING_PROPS = {
  senate: ["banner", "statue", "torch", "cypress", "flowers", "scrollStand", "brazier", "amphora"],
  timber: ["logPile", "crate", "torch", "banner", "cypress", "wheatSheaf", "amphora", "brazier"],
  quarry: ["stoneBlock", "crate", "torch", "statue", "banner", "brazier", "amphora", "cypress"],
  harbor: ["crate", "amphora", "banner", "torch", "marketStall", "brazier", "statue", "logPile"],
  farm: ["wheatSheaf", "flowers", "crate", "amphora", "cypress", "banner", "torch", "marketStall"],
  warehouse: ["amphora", "crate", "logPile", "stoneBlock", "torch", "banner", "brazier", "statue"],
  barracks: ["archeryTarget", "trainingDummy", "weaponRack", "banner", "torch", "shieldDisplay", "crate", "statue"],
  temple: ["brazier", "statue", "cypress", "flowers", "torch", "banner", "amphora", "scrollStand"],
  academy: ["scrollStand", "statue", "cypress", "flowers", "torch", "banner", "brazier", "amphora"],
  marketplace: ["marketStall", "amphora", "crate", "banner", "flowers", "torch", "statue", "brazier"],
  wall: ["banner", "torch", "weaponRack", "shieldDisplay", "stoneBlock", "brazier", "crate", "statue"],
  cave: ["stoneBlock", "torch", "crate", "amphora", "brazier", "banner", "cypress", "statue"],
  tower: ["banner", "torch", "shieldDisplay", "brazier", "weaponRack", "stoneBlock", "statue", "cypress"],
};

// Building footprint style descriptors so each of the 13 buildings has a distinct architectural silhouette across all 5 eras
const ARCH = {
  senate: { w: 4.4, d: 3.4, h: 1.9, roofType: "gable", cols: 6, dome: true },
  timber: { w: 3.2, d: 2.6, h: 1.35, roofType: "pitched", cols: 0, crane: true },
  quarry: { w: 3.5, d: 2.7, h: 1.3, roofType: "flat", cols: 0, terrace: true },
  harbor: { w: 4.0, d: 2.4, h: 1.35, roofType: "pitched", cols: 2, pier: true },
  farm: { w: 3.5, d: 2.8, h: 1.3, roofType: "pitched", cols: 0, silo: true },
  warehouse: { w: 3.8, d: 3.0, h: 1.65, roofType: "gable", cols: 4 },
  barracks: { w: 4.1, d: 3.1, h: 1.65, roofType: "fort", cols: 4, battlement: true },
  temple: { w: 3.9, d: 4.4, h: 2.15, roofType: "gable", cols: 6, sacred: true },
  academy: { w: 3.9, d: 3.3, h: 1.85, roofType: "dome", cols: 6 },
  marketplace: { w: 4.2, d: 3.2, h: 1.3, roofType: "agora", cols: 6 },
  wall: { w: 4.8, d: 1.35, h: 1.9, roofType: "wall", cols: 0, battlement: true },
  cave: { w: 3.5, d: 3.0, h: 1.75, roofType: "cave", cols: 2 },
  tower: { w: 2.2, d: 2.2, h: 3.3, roofType: "tower", cols: 4, battlement: true },
};

function addExtension(g, id, extIndex, pal, era) {
  // Every 5th level (5, 10, 15, 20, 25, 30, 35, 40) adds a major structural wing / annex / tower / courtyard
  const hScale = 1 + (era - 1) * 0.16;
  if (extIndex === 1) {
    // Lv 5+: Front stone/timber courtyard & porch
    g.add(mesh(G.box, pal.base, 3.6, 0.2, 1.5, 0, 0.1, 2.35));
    g.add(mesh(G.box, pal.trim, 0.2, 0.42, 1.4, -1.75, 0.3, 2.35));
    g.add(mesh(G.box, pal.trim, 0.2, 0.42, 1.4, 1.75, 0.3, 2.35));
  } else if (extIndex === 2) {
    // Lv 10+: Left side annex wing
    g.add(mesh(G.box, pal.wall, 1.75, 1.45 * hScale, 2.2, -2.75, 0.2 + 0.72 * hScale, 0));
    g.add(mesh(G.cone4, pal.roof, 1.95, 0.85, 2.4, -2.75, 0.2 + 1.45 * hScale + 0.42, 0, 0, Math.PI / 4, 0));
  } else if (extIndex === 3) {
    // Lv 15+: Right side annex wing
    g.add(mesh(G.box, pal.wall, 1.75, 1.45 * hScale, 2.2, 2.75, 0.2 + 0.72 * hScale, 0));
    g.add(mesh(G.cone4, pal.roof, 1.95, 0.85, 2.4, 2.75, 0.2 + 1.45 * hScale + 0.42, 0, 0, Math.PI / 4, 0));
  } else if (extIndex === 4) {
    // Lv 20+: Rear vaulted hall / upper terrace
    g.add(mesh(G.box, pal.wall, 3.4, 1.65 * hScale, 1.6, 0, 0.2 + 0.82 * hScale, -2.1));
    g.add(mesh(G.box, pal.frieze, 3.55, 0.24, 1.72, 0, 0.2 + 1.65 * hScale, -2.1));
  } else if (extIndex === 5) {
    // Lv 25+: Twin front corner watchtowers / pylons
    for (const sx of [-2.45, 2.45]) {
      g.add(mesh(G.box, pal.wall, 1.05, 2.35 * hScale, 1.05, sx, 0.2 + 1.18 * hScale, 1.9));
      g.add(mesh(G.cone4, pal.roof, 1.25, 0.78, 1.25, sx, 0.2 + 2.35 * hScale + 0.38, 1.9, 0, Math.PI / 4, 0));
    }
  } else if (extIndex === 6) {
    // Lv 30+: Rear twin flanking towers + painted frieze colonnade
    for (const sx of [-2.55, 2.55]) {
      g.add(mesh(G.cyl8, pal.column, 0.95, 2.65 * hScale, 0.95, sx, 0.2 + 1.32 * hScale, -1.9));
      g.add(mesh(G.cone8, pal.roof, 1.25, 0.85, 1.25, sx, 0.2 + 2.65 * hScale + 0.4, -1.9));
    }
  } else if (extIndex === 7) {
    // Lv 35+: Grand bronze-trimmed triumphal entrance arch
    g.add(mesh(G.cyl8, pal.column, 0.34, 2.1, 0.34, -0.95, 1.15, 2.85));
    g.add(mesh(G.cyl8, pal.column, 0.34, 2.1, 0.34, 0.95, 1.15, 2.85));
    g.add(mesh(G.box, pal.frieze, 2.55, 0.36, 0.56, 0, 2.28, 2.85));
    g.add(mesh(G.box, pal.accent, 2.7, 0.14, 0.64, 0, 2.5, 2.85));
  } else if (extIndex === 8) {
    // Lv 40: Monumental gilded dome / crown spire + twin glowing braziers + victory statue
    const topY = 2.05 * hScale;
    g.add(mesh(G.cyl8, pal.column, 1.65, 0.95, 1.65, 0, topY, 0));
    g.add(mesh(G.sphere, PM.gold, 1.72, 1.18, 1.72, 0, topY + 0.46, 0));
    g.add(mesh(G.cone8, PM.gold, 0.32, 0.88, 0.32, 0, topY + 1.28, 0));
    const bL = buildProp("brazier", pal);
    bL.position.set(-1.55, 0.18, 3.05);
    const bR = buildProp("brazier", pal);
    bR.position.set(1.55, 0.18, 3.05);
    g.add(bL, bR);
  }
}

/**
 * Builds any of the 13 Greek Polis buildings at any level 1..40:
 * - Era overhaul at 1, 10, 20, 30, 40 (Primitive -> Village -> Classical -> Golden -> Monumental)
 * - Structural extension every 5th level (5, 10, 15, 20, 25, 30, 35, 40)
 * - Small unique detail added at EVERY level 1..40
 */
export function buildBuildingAtLevel(id, level) {
  const lvl = Math.max(1, Math.min(40, Math.floor(Number(level) || 1)));
  const eraInfo = getBuildingEra(lvl);
  const era = eraInfo.era; // 1..5
  const pal = ERA_PALETTES[era] || ERA_PALETTES[1];
  const arch = ARCH[id] || ARCH.senate;

  const g = new THREE.Group();
  const eraScale = 0.84 + (era - 1) * 0.08 + ((lvl - 1) % 10) * 0.008;
  const w = arch.w * eraScale;
  const d = arch.d * eraScale;
  const h = arch.h * (0.82 + (era - 1) * 0.16);

  // 1. Foundation plinth (grows into stepped marble stylobate in Classical/Golden/Monumental eras)
  const plinthH = era >= 3 ? 0.36 : 0.22;
  g.add(mesh(G.box, pal.base, w + 0.7, plinthH, d + 0.7, 0, plinthH * 0.5, 0));
  if (era >= 3) {
    g.add(mesh(G.box, pal.column, w + 0.35, 0.18, d + 0.35, 0, plinthH + 0.09, 0));
  }
  const baseTop = plinthH + (era >= 3 ? 0.18 : 0);

  // 2. Main building core styled by building type + Era
  if (arch.roofType === "cave") {
    // Rock mound + fortified entrance portal
    g.add(mesh(G.sphere, PM.stone, w * 1.15, h * 1.35, d * 1.15, 0, baseTop + h * 0.45, -0.15));
    g.add(mesh(G.box, PM.dark, 1.35, 1.25, 0.5, 0, baseTop + 0.62, d * 0.42));
    g.add(mesh(G.box, pal.trim, 1.75, 0.26, 0.72, 0, baseTop + 1.34, d * 0.42));
    if (era >= 3) {
      g.add(mesh(G.cyl8, pal.column, 0.26, 1.35, 0.26, -0.85, baseTop + 0.68, d * 0.46));
      g.add(mesh(G.cyl8, pal.column, 0.26, 1.35, 0.26, 0.85, baseTop + 0.68, d * 0.46));
    }
  } else if (arch.roofType === "wall") {
    // Fortified rampart segment with gate & merlons
    g.add(mesh(G.box, pal.wall, w, h, d, 0, baseTop + h * 0.5, 0));
    g.add(mesh(G.box, PM.dark, 1.15, h * 0.62, d + 0.06, 0, baseTop + h * 0.31, 0));
    const merlons = Math.max(4, Math.floor(w / 0.85));
    for (let i = 0; i < merlons; i++) {
      const mx = -w * 0.44 + (i / (merlons - 1)) * w * 0.88;
      g.add(mesh(G.box, pal.trim, 0.42, 0.42, d * 0.5, mx, baseTop + h + 0.21, d * 0.22));
    }
  } else if (arch.roofType === "tower") {
    // Tall coastal watchtower
    g.add(mesh(G.cyl8, pal.wall, w, h, d, 0, baseTop + h * 0.5, 0));
    g.add(mesh(G.cyl8, pal.frieze, w * 1.12, 0.32, d * 1.12, 0, baseTop + h, 0));
    g.add(mesh(G.cone8, pal.roof, w * 1.24, 1.15, d * 1.24, 0, baseTop + h + 0.7, 0));
  } else {
    // Core hall
    g.add(mesh(G.box, pal.wall, w * 0.88, h, d * 0.84, 0, baseTop + h * 0.5, 0));
    // Painted frieze band (Golden & Monumental) or timber beam (Primitive/Village)
    g.add(mesh(G.box, pal.frieze, w * 0.96, era >= 4 ? 0.28 : 0.16, d * 0.92, 0, baseTop + h + 0.08, 0));

    // Roof silhouette
    if (arch.roofType === "dome" || (arch.dome && era >= 4)) {
      g.add(mesh(G.sphere, pal.roof, w * 0.78, h * 0.68, d * 0.78, 0, baseTop + h + 0.22, 0));
    } else if (arch.roofType === "fort" || arch.battlement) {
      g.add(mesh(G.box, pal.roof, w * 0.96, 0.26, d * 0.92, 0, baseTop + h + 0.22, 0));
      for (const mx of [-w * 0.42, -w * 0.16, w * 0.16, w * 0.42]) {
        g.add(mesh(G.box, pal.trim, 0.38, 0.34, 0.26, mx, baseTop + h + 0.46, d * 0.44));
      }
      if (era >= 2) {
        g.add(mesh(G.cone4, pal.roof, w * 0.78, 0.85, d * 0.78, 0, baseTop + h + 0.72, 0, 0, Math.PI / 4, 0));
      }
    } else {
      g.add(mesh(G.cone4, pal.roof, w * 1.18, 0.95 + era * 0.12, d * 1.18, 0, baseTop + h + 0.62 + era * 0.06, 0, 0, Math.PI / 4, 0));
    }

    // Front colonnade (appears from Classical era or on temples/senate/agora)
    const colCount = era >= 3 ? Math.max(4, arch.cols) : arch.cols >= 4 ? 4 : 0;
    if (colCount > 0) {
      for (let i = 0; i < colCount; i++) {
        const cx = -w * 0.42 + (i / Math.max(1, colCount - 1)) * w * 0.84;
        g.add(mesh(G.cyl8, pal.column, 0.22, h, 0.22, cx, baseTop + h * 0.5, d * 0.46));
      }
    }
  }

  // Building-specific iconic touches
  if (arch.pier) {
    g.add(mesh(G.box, PM.wood, 1.35, 0.2, 2.8, 0, 0.12, d * 0.6 + 1.2));
  }
  if (arch.silo) {
    g.add(mesh(G.cyl8, pal.wall, 1.0, h * 0.9, 1.0, -w * 0.55, baseTop + h * 0.45, -0.5));
    g.add(mesh(G.cone8, pal.roof, 1.15, 0.65, 1.15, -w * 0.55, baseTop + h * 0.9 + 0.3, -0.5));
  }
  if (arch.crane) {
    g.add(mesh(G.box, PM.wood, 0.14, 1.8, 0.14, w * 0.52, baseTop + 0.9, 0.4));
    g.add(mesh(G.box, PM.wood, 1.2, 0.12, 0.12, w * 0.52 + 0.4, baseTop + 1.65, 0.4, 0, 0, -0.35));
  }

  // 3. Structural extensions every 5th level (5, 10, 15, 20, 25, 30, 35, 40)
  const extCount = Math.floor(lvl / 5);
  for (let eIdx = 1; eIdx <= extCount; eIdx++) {
    addExtension(g, id, eIdx, pal, era);
  }

  // 4. Per-level small details: every single level 1..40 adds a deterministic detail around the building
  // Cap visible peripheral rings cleanly while guaranteeing lvl N always differs visually from lvl N-1
  const pool = BUILDING_PROPS[id] || BUILDING_PROPS.senate;
  const ringCount = Math.min(lvl, 24);
  const baseRadius = Math.max(w, d) * 0.56 + 0.65;
  for (let i = 0; i < ringCount; i++) {
    const propKind = pool[i % pool.length];
    const ring = Math.floor(i / 8);
    const slot = i % 8;
    const angle = (slot / 8) * Math.PI * 2 + ring * 0.42 + 0.25;
    const radius = baseRadius + ring * 0.72;
    const px = Math.cos(angle) * radius;
    const pz = Math.sin(angle) * radius;
    const prop = buildProp(propKind, pal);
    prop.position.set(px, 0.04, pz);
    prop.rotation.y = -angle;
    prop.scale.setScalar(0.88 + (era - 1) * 0.05);
    g.add(prop);
  }

  // For levels 25..40, add upper gilded roof ornaments / statues along the roofline so every level 25..40 visibly advances too
  if (lvl > 24) {
    const roofOrnaments = lvl - 24; // 1..16
    for (let j = 0; j < roofOrnaments; j++) {
      const ang = (j / 16) * Math.PI * 2;
      const rx = Math.cos(ang) * (w * 0.44);
      const rz = Math.sin(ang) * (d * 0.44);
      const orbMat = era >= 5 ? PM.gold : era >= 4 ? PM.bronze : pal.accent;
      g.add(mesh(G.cone8, orbMat, 0.2, 0.44, 0.2, rx, baseTop + h + 0.45, rz));
    }
  }

  g.userData.era = era;
  g.userData.level = lvl;
  return g;
}
