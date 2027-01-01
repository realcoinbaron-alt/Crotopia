import * as THREE from "three";
import { getBuildingEra } from "../game/data/buildings.js";

/**
 * Data-driven 40-level building visuals for all 13 Greek polis buildings.
 * Five authentically ancient-Greek eras, each with its own silhouette:
 *   1  Primitive (1-9)   humble round/rectangular wattle-and-daub huts with thatched roofs
 *   2  Village (10-19)  mud-brick houses with timber frames and clay-tile gable roofs
 *   3  Classical (20-29) limestone halls with a columned porch and pediment
 *   4  Golden Age (30-39) white marble, terracotta / bronze-tinted tile roofs, painted entablatures,
 *                         acroteria, bronze statues, colonnades and stoas
 *   5  Monumental (40)  grand marble temple: stepped crepidoma, peristyle, gilded pediment and acroteria,
 *                         gilded statue or quadriga, braziers
 * No domes, conical/spire towers, blue roofs or castle crenellations.
 */

// ---------------------------------------------------------------- shared geometry
function gableGeometry() {
  const s = new THREE.Shape();
  s.moveTo(-0.5, 0);
  s.lineTo(0.5, 0);
  s.lineTo(0, 1);
  s.closePath();
  const geo = new THREE.ExtrudeGeometry(s, { depth: 1, bevelEnabled: false });
  geo.translate(0, 0, -0.5);
  return geo;
}

const G = {
  box: new THREE.BoxGeometry(1, 1, 1),
  cyl8: new THREE.CylinderGeometry(0.5, 0.5, 1, 8),
  cyl10: new THREE.CylinderGeometry(0.5, 0.5, 1, 10),
  cyl6: new THREE.CylinderGeometry(0.5, 0.5, 1, 6),
  cone8: new THREE.ConeGeometry(0.5, 1, 8),
  cone10: new THREE.ConeGeometry(0.5, 1, 10),
  sphere: new THREE.SphereGeometry(0.5, 8, 6),
  rock: new THREE.DodecahedronGeometry(0.5, 0),
  gable: gableGeometry(),
};

function std(color, roughness = 0.85, metalness = 0) {
  return new THREE.MeshStandardMaterial({ color, roughness, metalness });
}

const M = {
  // primitive
  daub: std(0xc9ad7e, 0.96),
  daubDark: std(0xa98c60, 0.96),
  wattle: std(0x6a4726, 0.92),
  thatch: std(0xc9a24e, 0.98),
  thatchDark: std(0xa07f36, 0.98),
  earth: std(0x9c8058, 0.98),
  // village
  mudbrick: std(0xdcc49a, 0.9),
  mudbrickShade: std(0xc4a87c, 0.9),
  timber: std(0x6e4726, 0.9),
  clayTile: std(0xb85a36, 0.82),
  clayTileDark: std(0x9a4729, 0.84),
  // classical
  limestone: std(0xe4dccb, 0.78),
  limestoneShade: std(0xc9c0ad, 0.8),
  terracotta: std(0xc4512f, 0.72),
  terracottaDark: std(0xa3401f, 0.74),
  // golden
  marble: std(0xf8f5ee, 0.5),
  marbleShade: std(0xe3ddd0, 0.58),
  bronzeTile: std(0xc98a4a, 0.42, 0.45),
  bronze: std(0xb9853a, 0.34, 0.72),
  paintRed: std(0xb8322a, 0.7),
  paintBlue: std(0x2a5d9c, 0.7),
  paintOchre: std(0xd9a23a, 0.7),
  // monumental
  gold: std(0xf2c64a, 0.24, 0.86),
  goldMarble: std(0xfffdf8, 0.34),
  gildedTile: std(0xd08a3c, 0.36, 0.5),
  // props
  wood: std(0x6f4726, 0.9),
  woodLight: std(0xa47449, 0.88),
  straw: std(0xdec064, 0.94),
  clay: std(0xc2683a, 0.8),
  stone: std(0x9b958a, 0.9),
  stoneDark: std(0x7d776d, 0.92),
  crimson: std(0xc42a2a, 0.72),
  white: std(0xf7f2e6, 0.85),
  green: std(0x3b7339, 0.88),
  olive: std(0x6f8a3c, 0.9),
  flowerRed: std(0xe35050, 0.8),
  flowerGold: std(0xf2c94c, 0.8),
  flame: new THREE.MeshStandardMaterial({ color: 0xff7722, emissive: 0xff4500, emissiveIntensity: 1.15, roughness: 0.35 }),
  ember: new THREE.MeshStandardMaterial({ color: 0x3a2418, roughness: 0.95 }),
  iron: std(0x6b727c, 0.45, 0.7),
  dark: std(0x1c1c22, 0.95),
  sail: new THREE.MeshStandardMaterial({ color: 0xf3ead6, roughness: 0.85, side: THREE.DoubleSide }),
  wheat: std(0xdcb64e, 0.92),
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

/** Pitched gable roof. Ridge runs along Z. */
function gableRoof(mat, width, height, length, x, y, z, ry = 0) {
  return mesh(G.gable, mat, width, height, length, x, y, z, 0, ry, 0);
}

/** Triangular pediment facing +Z. */
function pediment(mat, width, height, depth, x, y, z) {
  // triangle lies in the XY plane, so it faces +Z (the front) without rotation
  return mesh(G.gable, mat, width, height, depth, x, y, z);
}

function column(parent, x, y, z, h, r, mat, capMat = mat) {
  parent.add(mesh(G.cyl8, mat, r * 2, h, r * 2, x, y + h / 2, z));
  parent.add(mesh(G.box, capMat, r * 2.7, r * 0.7, r * 2.7, x, y + h + r * 0.35, z));
  parent.add(mesh(G.box, capMat, r * 2.5, r * 0.45, r * 2.5, x, y + r * 0.22, z));
}

function columnRow(parent, count, x0, x1, y, z, h, r, mat, capMat) {
  for (let i = 0; i < count; i++) {
    const x = count === 1 ? (x0 + x1) / 2 : x0 + (i / (count - 1)) * (x1 - x0);
    column(parent, x, y, z, h, r, mat, capMat);
  }
}

/** Painted frieze: alternating triglyph-like blocks in red / blue / ochre, only on the entablature band. */
function paintedFrieze(parent, width, y, z, depth, h = 0.26) {
  const n = Math.max(5, Math.round(width / 0.42));
  const colors = [M.paintRed, M.paintBlue, M.paintOchre];
  const step = width / n;
  for (let i = 0; i < n; i++) {
    const x = -width / 2 + step * (i + 0.5);
    parent.add(mesh(G.box, colors[i % 3], step * 0.62, h * 0.72, depth, x, y, z));
  }
}

/** Palmette-like acroterion. */
function acroterion(parent, x, y, z, mat, s = 1) {
  parent.add(mesh(G.box, mat, 0.22 * s, 0.12 * s, 0.16 * s, x, y + 0.06 * s, z));
  parent.add(mesh(G.cone8, mat, 0.26 * s, 0.5 * s, 0.14 * s, x, y + 0.36 * s, z));
  parent.add(mesh(G.cone8, mat, 0.14 * s, 0.34 * s, 0.12 * s, x - 0.16 * s, y + 0.26 * s, z, 0, 0, 0.6));
  parent.add(mesh(G.cone8, mat, 0.14 * s, 0.34 * s, 0.12 * s, x + 0.16 * s, y + 0.26 * s, z, 0, 0, -0.6));
}

/** Bronze / gilded standing statue on a base. */
function statueFigure(parent, x, y, z, mat, s = 1, baseMat = M.marbleShade) {
  parent.add(mesh(G.box, baseMat, 0.5 * s, 0.34 * s, 0.5 * s, x, y + 0.17 * s, z));
  parent.add(mesh(G.cyl8, mat, 0.26 * s, 0.78 * s, 0.22 * s, x, y + 0.34 * s + 0.39 * s, z));
  parent.add(mesh(G.sphere, mat, 0.22 * s, 0.22 * s, 0.22 * s, x, y + 1.22 * s, z));
  parent.add(mesh(G.box, mat, 0.1 * s, 0.5 * s, 0.1 * s, x + 0.2 * s, y + 0.95 * s, z, 0, 0, -0.9));
  parent.add(mesh(G.cyl6, mat, 0.04 * s, 0.9 * s, 0.04 * s, x + 0.4 * s, y + 1.2 * s, z));
}

/** Gilded quadriga: four horses, chariot, driver. */
function quadriga(parent, x, y, z, s = 1) {
  parent.add(mesh(G.box, M.marbleShade, 1.9 * s, 0.22 * s, 0.9 * s, x, y + 0.11 * s, z));
  for (let i = 0; i < 4; i++) {
    const hx = x - 0.66 * s + i * 0.44 * s;
    parent.add(mesh(G.box, M.gold, 0.2 * s, 0.3 * s, 0.62 * s, hx, y + 0.22 * s + 0.36 * s, z + 0.12 * s));
    parent.add(mesh(G.box, M.gold, 0.14 * s, 0.34 * s, 0.16 * s, hx, y + 0.22 * s + 0.62 * s, z + 0.42 * s, -0.5, 0, 0));
    for (const [lx, lz] of [[-0.06, 0.2], [0.06, 0.2], [-0.06, -0.2], [0.06, -0.2]]) {
      parent.add(mesh(G.box, M.gold, 0.05 * s, 0.24 * s, 0.05 * s, hx + lx * s, y + 0.22 * s + 0.12 * s, z + (0.12 + lz) * s));
    }
  }
  parent.add(mesh(G.box, M.gold, 0.5 * s, 0.34 * s, 0.4 * s, x, y + 0.22 * s + 0.3 * s, z - 0.42 * s));
  parent.add(mesh(G.cyl8, M.gold, 0.16 * s, 0.5 * s, 0.14 * s, x, y + 0.22 * s + 0.7 * s, z - 0.44 * s));
  parent.add(mesh(G.sphere, M.gold, 0.15 * s, 0.15 * s, 0.15 * s, x, y + 0.22 * s + 1.02 * s, z - 0.44 * s));
}

function brazier(parent, x, y, z, mat = M.bronze, s = 1) {
  parent.add(mesh(G.cyl8, mat, 0.16 * s, 0.7 * s, 0.16 * s, x, y + 0.35 * s, z));
  parent.add(mesh(G.cyl8, mat, 0.5 * s, 0.2 * s, 0.5 * s, x, y + 0.78 * s, z));
  parent.add(mesh(G.cone8, M.flame, 0.36 * s, 0.56 * s, 0.36 * s, x, y + 1.12 * s, z));
}

function firePit(parent, x, z, s = 1) {
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2;
    parent.add(mesh(G.rock, M.stone, 0.2 * s, 0.14 * s, 0.2 * s, x + Math.cos(a) * 0.34 * s, 0.07 * s, z + Math.sin(a) * 0.34 * s));
  }
  parent.add(mesh(G.cyl8, M.ember, 0.5 * s, 0.05 * s, 0.5 * s, x, 0.03, z));
  parent.add(mesh(G.cone8, M.flame, 0.26 * s, 0.46 * s, 0.26 * s, x, 0.26 * s, z));
}

/** Crude stick fence along an arc. */
function stickFence(parent, cx, cz, radius, a0, a1, posts, mat = M.wattle) {
  let prev = null;
  for (let i = 0; i < posts; i++) {
    const a = a0 + (i / (posts - 1)) * (a1 - a0);
    const x = cx + Math.cos(a) * radius;
    const z = cz + Math.sin(a) * radius;
    const h = 0.62 + ((i * 7) % 3) * 0.06;
    parent.add(mesh(G.cyl6, mat, 0.08, h, 0.08, x, h / 2, z, 0.04 * ((i % 2) * 2 - 1), 0, 0.05 * ((i % 3) - 1)));
    if (prev) {
      const mx = (prev[0] + x) / 2;
      const mz = (prev[1] + z) / 2;
      const len = Math.hypot(x - prev[0], z - prev[1]);
      const ang = Math.atan2(x - prev[0], z - prev[1]);
      parent.add(mesh(G.box, mat, 0.05, 0.05, len, mx, 0.4, mz, 0, ang, 0));
    }
    prev = [x, z];
  }
}

/** Palisade of sharpened stakes along an arc. */
function palisade(parent, cx, cz, radius, a0, a1, count) {
  for (let i = 0; i < count; i++) {
    const a = a0 + (i / Math.max(1, count - 1)) * (a1 - a0);
    const x = cx + Math.cos(a) * radius;
    const z = cz + Math.sin(a) * radius;
    parent.add(mesh(G.cyl6, M.timber, 0.17, 1.15, 0.17, x, 0.57, z));
    parent.add(mesh(G.cone8, M.timber, 0.18, 0.22, 0.18, x, 1.25, z));
  }
}

// ---------------------------------------------------------------- props (per-level details)
function buildProp(kind) {
  const g = new THREE.Group();
  switch (kind) {
    case "archeryTarget":
      g.add(mesh(G.box, M.wood, 0.08, 0.75, 0.08, -0.14, 0.38, 0, 0, 0, 0.15));
      g.add(mesh(G.box, M.wood, 0.08, 0.75, 0.08, 0.14, 0.38, 0, 0, 0, -0.15));
      g.add(mesh(G.cyl8, M.straw, 0.56, 0.14, 0.56, 0, 0.58, 0.04, Math.PI / 2, 0, 0));
      g.add(mesh(G.cyl8, M.crimson, 0.32, 0.16, 0.32, 0, 0.58, 0.05, Math.PI / 2, 0, 0));
      g.add(mesh(G.cyl8, M.white, 0.14, 0.17, 0.14, 0, 0.58, 0.06, Math.PI / 2, 0, 0));
      break;
    case "trainingDummy":
      g.add(mesh(G.cyl6, M.wood, 0.12, 1.05, 0.12, 0, 0.52, 0));
      g.add(mesh(G.box, M.wood, 0.72, 0.1, 0.1, 0, 0.78, 0));
      g.add(mesh(G.cyl8, M.straw, 0.32, 0.44, 0.32, 0, 0.68, 0));
      g.add(mesh(G.sphere, M.straw, 0.28, 0.28, 0.28, 0, 1.02, 0));
      break;
    case "banner":
      g.add(mesh(G.cyl6, M.wood, 0.07, 1.65, 0.07, 0, 0.82, 0));
      g.add(mesh(G.box, M.crimson, 0.46, 0.62, 0.04, 0.24, 1.26, 0));
      g.add(mesh(G.sphere, M.bronze, 0.12, 0.12, 0.12, 0, 1.68, 0));
      break;
    case "torch":
      g.add(mesh(G.cyl6, M.wood, 0.08, 1.1, 0.08, 0, 0.55, 0));
      g.add(mesh(G.cone8, M.flame, 0.22, 0.4, 0.22, 0, 1.28, 0));
      break;
    case "brazier":
      brazier(g, 0, 0, 0, M.bronze, 0.9);
      break;
    case "crate":
      g.add(mesh(G.box, M.woodLight, 0.48, 0.44, 0.48, 0, 0.22, 0));
      g.add(mesh(G.box, M.wood, 0.34, 0.34, 0.34, 0.26, 0.17, 0.18));
      break;
    case "amphora":
      g.add(mesh(G.sphere, M.clay, 0.34, 0.44, 0.34, -0.14, 0.24, 0));
      g.add(mesh(G.cyl6, M.clay, 0.14, 0.2, 0.14, -0.14, 0.5, 0));
      g.add(mesh(G.sphere, M.clay, 0.28, 0.36, 0.28, 0.18, 0.2, 0.12));
      break;
    case "statue":
      statueFigure(g, 0, 0, 0, M.marble, 0.9);
      break;
    case "bronzeStatue":
      statueFigure(g, 0, 0, 0, M.bronze, 0.95);
      break;
    case "marketStall":
      g.add(mesh(G.box, M.wood, 0.92, 0.42, 0.52, 0, 0.21, 0));
      g.add(mesh(G.cyl6, M.wood, 0.06, 0.95, 0.06, -0.42, 0.48, -0.22));
      g.add(mesh(G.cyl6, M.wood, 0.06, 0.95, 0.06, 0.42, 0.48, -0.22));
      g.add(mesh(G.box, M.clayTile, 1.0, 0.07, 0.68, 0, 0.96, 0, 0.18, 0, 0));
      g.add(mesh(G.sphere, M.flowerGold, 0.16, 0.14, 0.16, -0.2, 0.48, 0.05));
      break;
    case "flowers":
      g.add(mesh(G.box, M.green, 0.66, 0.14, 0.42, 0, 0.07, 0));
      g.add(mesh(G.sphere, M.flowerRed, 0.16, 0.16, 0.16, -0.18, 0.18, 0));
      g.add(mesh(G.sphere, M.flowerGold, 0.16, 0.16, 0.16, 0.02, 0.2, 0.06));
      g.add(mesh(G.sphere, M.flowerRed, 0.15, 0.15, 0.15, 0.2, 0.18, -0.04));
      break;
    case "weaponRack":
      g.add(mesh(G.box, M.wood, 0.78, 0.08, 0.26, 0, 0.06, 0));
      g.add(mesh(G.box, M.wood, 0.74, 0.08, 0.1, 0, 0.56, 0));
      for (const sx of [-0.24, 0, 0.24]) {
        g.add(mesh(G.cyl6, M.woodLight, 0.04, 1.1, 0.04, sx, 0.55, 0));
        g.add(mesh(G.cone8, M.iron, 0.08, 0.18, 0.08, sx, 1.14, 0));
      }
      break;
    case "logPile":
      for (const [lx, ly] of [[-0.18, 0.12], [0, 0.12], [0.18, 0.12], [-0.09, 0.26], [0.09, 0.26]]) {
        g.add(mesh(G.cyl6, M.wood, 0.16, 0.85, 0.16, lx, ly, 0, Math.PI / 2, 0, 0));
      }
      break;
    case "stoneBlock":
      g.add(mesh(G.box, M.stone, 0.58, 0.38, 0.44, 0, 0.19, 0));
      g.add(mesh(G.box, M.marble, 0.38, 0.26, 0.34, 0.12, 0.51, -0.04));
      break;
    case "wheatSheaf":
      g.add(mesh(G.cyl8, M.straw, 0.42, 0.62, 0.42, -0.15, 0.31, 0));
      g.add(mesh(G.cyl8, M.straw, 0.38, 0.56, 0.38, 0.18, 0.28, 0.12));
      break;
    case "oliveTree":
      g.add(mesh(G.cyl6, M.wood, 0.14, 0.6, 0.14, 0, 0.3, 0));
      g.add(mesh(G.sphere, M.olive, 0.9, 0.7, 0.9, 0, 0.9, 0));
      break;
    case "cypress":
      g.add(mesh(G.cyl6, M.wood, 0.12, 0.45, 0.12, 0, 0.22, 0));
      g.add(mesh(G.cone8, M.green, 0.46, 1.6, 0.46, 0, 1.15, 0));
      break;
    case "shieldDisplay":
      g.add(mesh(G.cyl6, M.wood, 0.08, 0.9, 0.08, 0, 0.45, 0));
      g.add(mesh(G.cyl8, M.bronze, 0.52, 0.1, 0.52, 0, 0.68, 0.06, Math.PI / 2, 0, 0));
      g.add(mesh(G.cyl8, M.crimson, 0.34, 0.12, 0.34, 0, 0.68, 0.07, Math.PI / 2, 0, 0));
      break;
    case "scrollStand":
      g.add(mesh(G.cyl6, M.marbleShade, 0.2, 0.68, 0.2, 0, 0.34, 0));
      g.add(mesh(G.box, M.white, 0.42, 0.08, 0.32, 0, 0.72, 0, 0.28, 0, 0));
      break;
    case "post":
      g.add(mesh(G.cyl6, M.wattle, 0.12, 1.5, 0.12, 0, 0.75, 0));
      g.add(mesh(G.box, M.straw, 0.34, 0.12, 0.06, 0.12, 1.38, 0));
      break;
    default:
      g.add(mesh(G.box, M.wood, 0.36, 0.36, 0.36, 0, 0.18, 0));
  }
  return g;
}

const BUILDING_PROPS = {
  senate: ["banner", "statue", "torch", "oliveTree", "flowers", "scrollStand", "brazier", "amphora"],
  timber: ["logPile", "crate", "torch", "post", "oliveTree", "logPile", "amphora", "crate"],
  quarry: ["stoneBlock", "crate", "torch", "stoneBlock", "post", "brazier", "amphora", "oliveTree"],
  harbor: ["crate", "amphora", "banner", "torch", "marketStall", "brazier", "crate", "logPile"],
  farm: ["wheatSheaf", "flowers", "crate", "amphora", "oliveTree", "wheatSheaf", "torch", "marketStall"],
  warehouse: ["amphora", "crate", "logPile", "stoneBlock", "torch", "amphora", "brazier", "crate"],
  barracks: ["archeryTarget", "trainingDummy", "weaponRack", "banner", "torch", "shieldDisplay", "crate", "statue"],
  temple: ["brazier", "statue", "cypress", "flowers", "torch", "oliveTree", "amphora", "bronzeStatue"],
  academy: ["scrollStand", "statue", "oliveTree", "flowers", "torch", "scrollStand", "brazier", "amphora"],
  marketplace: ["marketStall", "amphora", "crate", "banner", "flowers", "torch", "statue", "brazier"],
  wall: ["banner", "torch", "weaponRack", "shieldDisplay", "stoneBlock", "brazier", "crate", "statue"],
  cave: ["stoneBlock", "torch", "crate", "amphora", "brazier", "stoneBlock", "oliveTree", "statue"],
  tower: ["banner", "torch", "shieldDisplay", "brazier", "weaponRack", "stoneBlock", "statue", "oliveTree"],
};

/** Signature flavor prop placed beside the level-1 hut. */
const HUT_FLAVOR = {
  senate: "post",
  timber: "logPile",
  quarry: "stoneBlock",
  harbor: "crate",
  farm: "wheatSheaf",
  warehouse: "amphora",
  barracks: "archeryTarget",
  temple: "brazier",
  academy: "scrollStand",
  marketplace: "marketStall",
  wall: "post",
  cave: "stoneBlock",
  tower: "post",
};

const FOOT = {
  senate: 4.6, timber: 3.6, quarry: 3.6, harbor: 4.0, farm: 3.8, warehouse: 3.9, barracks: 4.2,
  temple: 4.4, academy: 4.0, marketplace: 4.4, wall: 5.0, cave: 3.6, tower: 3.0,
};

// ---------------------------------------------------------------- ERA 1: primitive huts
function roundHut(parent, x, z, r, wallH, opts = {}) {
  const wallMat = opts.wallMat || M.daub;
  parent.add(mesh(G.cyl10, wallMat, r * 2, wallH, r * 2, x, wallH / 2, z));
  // wattle stakes around the wall
  const stakes = Math.round(r * 9);
  for (let i = 0; i < stakes; i++) {
    const a = (i / stakes) * Math.PI * 2;
    parent.add(mesh(G.box, M.wattle, 0.07, wallH * 0.96, 0.05, x + Math.cos(a) * (r + 0.02), wallH / 2, z + Math.sin(a) * (r + 0.02), 0, -a, 0));
  }
  // thatched conical roof with overhang + ridge cap
  const roofH = r * 1.15;
  parent.add(mesh(G.cone10, M.thatchDark, (r + 0.42) * 2.05, 0.16, (r + 0.42) * 2.05, x, wallH + 0.02, z));
  parent.add(mesh(G.cone10, M.thatch, (r + 0.36) * 2, roofH, (r + 0.36) * 2, x, wallH + roofH / 2, z));
  parent.add(mesh(G.cyl8, M.thatchDark, 0.34, 0.22, 0.34, x, wallH + roofH + 0.04, z));
  // dark doorway facing +Z
  parent.add(mesh(G.box, M.dark, r * 0.62, wallH * 0.72, 0.08, x, wallH * 0.36, z + r - 0.01));
  parent.add(mesh(G.box, M.wattle, r * 0.78, 0.1, 0.1, x, wallH * 0.76, z + r + 0.01));
}

function rectHut(parent, x, z, w, d, wallH, ry = 0) {
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  g.rotation.y = ry;
  g.add(mesh(G.box, M.daub, w, wallH, d, 0, wallH / 2, 0));
  for (const sx of [-w / 2, w / 2]) {
    for (const sz of [-d / 2, d / 2]) g.add(mesh(G.box, M.wattle, 0.12, wallH + 0.05, 0.12, sx, wallH / 2, sz));
  }
  // sloped thatched roof: two thick slabs
  const over = 0.34;
  const rise = 0.62;
  const half = d / 2 + over;
  const slope = Math.atan2(rise, half);
  const len = Math.hypot(half, rise);
  for (const side of [-1, 1]) {
    g.add(mesh(G.box, M.thatch, w + over * 2, 0.2, len, 0, wallH + rise / 2, side * half / 2, side * slope, 0, 0));
  }
  g.add(mesh(G.box, M.thatchDark, w + over * 2 + 0.06, 0.16, 0.26, 0, wallH + rise + 0.06, 0));
  // gable ends filled with daub (triangle in XY plane, rotated to close the +/-X ends)
  for (const sx of [-1, 1]) {
    const end = mesh(G.gable, M.daubDark, d, rise, 0.06, sx * (w / 2 + 0.01), wallH, 0, 0, Math.PI / 2, 0);
    g.add(end);
  }
  g.add(mesh(G.box, M.dark, w * 0.3, wallH * 0.7, 0.06, 0, wallH * 0.35, d / 2 + 0.01));
  parent.add(g);
  return g;
}

function buildPrimitive(id, lvl) {
  const g = new THREE.Group();
  const t = (lvl - 1) / 8; // 0..1 growth across 1..9
  g.add(mesh(G.cyl10, M.earth, 3.4 + t * 1.6, 0.08, 3.0 + t * 1.4, 0, 0.04, 0.2));

  if (id === "wall") {
    // Primitive "wall": a wooden stake fence that thickens into a palisade with a gate
    const n = 9 + lvl * 2;
    palisade(g, 0, -0.4, 3.0, Math.PI * 0.08, Math.PI * 0.92, n);
    if (lvl >= 4) {
      g.add(mesh(G.cyl6, M.timber, 0.3, 1.7, 0.3, -0.8, 0.85, 2.55));
      g.add(mesh(G.cyl6, M.timber, 0.3, 1.7, 0.3, 0.8, 0.85, 2.55));
      g.add(mesh(G.box, M.timber, 1.9, 0.22, 0.26, 0, 1.72, 2.55));
    }
    if (lvl >= 7) {
      for (const sx of [-2.9, 2.9]) {
        g.add(mesh(G.box, M.timber, 0.9, 1.9, 0.9, sx, 0.95, 0.2));
        g.add(mesh(G.box, M.thatch, 1.15, 0.22, 1.15, sx, 2.0, 0.2));
      }
    }
  } else if (id === "tower") {
    // Primitive lookout: tall timber posts with a thatched platform
    const h = 2.2 + t * 0.9;
    for (const [sx, sz] of [[-0.55, -0.55], [0.55, -0.55], [-0.55, 0.55], [0.55, 0.55]]) {
      g.add(mesh(G.cyl6, M.timber, 0.16, h, 0.16, sx, h / 2, sz));
    }
    g.add(mesh(G.box, M.woodLight, 1.6, 0.14, 1.6, 0, h, 0));
    for (const [sx, sz] of [[-0.7, 0], [0.7, 0], [0, -0.7], [0, 0.7]]) {
      g.add(mesh(G.box, M.wattle, sx ? 0.06 : 1.5, 0.36, sz ? 0.06 : 1.5, sx, h + 0.25, sz));
    }
    for (const [sx, sz] of [[-0.62, -0.62], [0.62, -0.62], [-0.62, 0.62], [0.62, 0.62]]) {
      g.add(mesh(G.cyl6, M.timber, 0.1, 0.9, 0.1, sx, h + 0.5, sz));
    }
    g.add(mesh(G.cone8, M.thatch, 2.3, 0.9, 2.3, 0, h + 1.35, 0, 0, Math.PI / 8, 0));
    // ladder
    g.add(mesh(G.box, M.wood, 0.06, h, 0.06, -0.22, h / 2, 1.0, -0.25, 0, 0));
    g.add(mesh(G.box, M.wood, 0.06, h, 0.06, 0.22, h / 2, 1.0, -0.25, 0, 0));
    for (let i = 1; i < 6; i++) g.add(mesh(G.box, M.woodLight, 0.46, 0.05, 0.05, 0, (h / 6) * i, 1.0 - ((h / 6) * i) * 0.25));
    if (lvl >= 6) roundHut(g, -1.9, 0.9, 0.75, 0.8);
  } else if (id === "cave") {
    // Primitive cave: natural rock hollow with a hide curtain, a fire pit and a crude post
    g.add(mesh(G.rock, M.stone, 3.0, 2.2, 2.6, 0, 0.9, -0.3));
    g.add(mesh(G.rock, M.stoneDark, 1.8, 1.4, 1.4, 1.2, 0.55, 0.3));
    g.add(mesh(G.rock, M.stoneDark, 1.5, 1.2, 1.3, -1.25, 0.5, 0.35));
    g.add(mesh(G.box, M.dark, 0.95, 1.05, 0.3, 0, 0.52, 1.0));
    if (lvl >= 3) g.add(mesh(G.box, M.wattle, 1.2, 0.16, 0.3, 0, 1.12, 1.05));
    firePit(g, 0.2, 2.1, 0.9);
    const post = buildProp("post");
    post.position.set(-1.3, 0, 1.9);
    g.add(post);
    if (lvl >= 6) roundHut(g, 2.2, 1.4, 0.72, 0.78);
  } else {
    const r = 0.95 + t * 0.42;
    const wallH = 0.95 + t * 0.3;
    if (id === "harbor") {
      roundHut(g, -0.7, -0.6, r, wallH);
      // little wooden jetty and a dugout
      g.add(mesh(G.box, M.woodLight, 1.0, 0.12, 2.4, 1.3, 0.12, 1.6));
      for (const sz of [0.8, 2.3]) {
        g.add(mesh(G.cyl6, M.timber, 0.12, 0.5, 0.12, 0.85, 0.1, sz));
        g.add(mesh(G.cyl6, M.timber, 0.12, 0.5, 0.12, 1.75, 0.1, sz));
      }
      g.add(mesh(G.cyl8, M.wood, 0.5, 1.5, 0.7, 2.25, 0.12, 1.9, Math.PI / 2, 0, 0));
    } else {
      roundHut(g, lvl >= 5 ? -0.75 : 0, -0.35, r, wallH);
    }
    // second hut from level 5
    if (lvl >= 5 && id !== "harbor") rectHut(g, 1.55, 0.55, 1.35 + t * 0.3, 1.15 + t * 0.2, 0.85 + t * 0.15, -0.35);
    if (lvl >= 5 && id === "harbor") rectHut(g, -2.2, 0.9, 1.3, 1.1, 0.85, 0.4);
    // bigger hut gets a lean-to store from level 3
    if (lvl >= 3 && lvl < 5) {
      g.add(mesh(G.box, M.thatch, 1.1, 0.1, 0.9, r + 0.35, 0.78, 0.1, 0, 0, -0.45));
      g.add(mesh(G.cyl6, M.wattle, 0.08, 0.62, 0.08, r + 0.8, 0.31, 0.45));
      g.add(mesh(G.cyl6, M.wattle, 0.08, 0.62, 0.08, r + 0.8, 0.31, -0.25));
    }
    // crude fence (front arc) at level 1, full palisade from level 7
    if (lvl < 7) stickFence(g, 0, 0, 2.25 + t * 0.5, Math.PI * 0.12, Math.PI * 0.88, 7 + lvl);
    else palisade(g, 0, 0, 2.9, -Math.PI * 0.15, Math.PI * 1.15, 26);
    if (lvl >= 8) {
      g.add(mesh(G.cyl6, M.timber, 0.22, 1.5, 0.22, -0.7, 0.75, 2.85));
      g.add(mesh(G.cyl6, M.timber, 0.22, 1.5, 0.22, 0.7, 0.75, 2.85));
    }
    firePit(g, lvl >= 5 ? 0.35 : 1.35, 1.35, 1);
    const post = buildProp("post");
    post.position.set(-1.55, 0, 1.25);
    g.add(post);
    const flavor = buildProp(HUT_FLAVOR[id] || "crate");
    flavor.position.set(id === "harbor" ? -2.0 : 1.75, 0, lvl >= 5 ? -1.35 : 1.2);
    g.add(flavor);
  }
  return g;
}

// ---------------------------------------------------------------- ERA 2: village mud-brick houses
function villageHouse(parent, x, z, w, d, h, ry = 0, roofMat = M.clayTile) {
  const b = new THREE.Group();
  b.position.set(x, 0, z);
  b.rotation.y = ry;
  b.add(mesh(G.box, M.stone, w + 0.2, 0.22, d + 0.2, 0, 0.11, 0));
  b.add(mesh(G.box, M.mudbrick, w, h, d, 0, 0.22 + h / 2, 0));
  // timber frame: corner posts + horizontal beam
  for (const sx of [-w / 2, w / 2]) for (const sz of [-d / 2, d / 2]) b.add(mesh(G.box, M.timber, 0.14, h, 0.14, sx, 0.22 + h / 2, sz));
  b.add(mesh(G.box, M.timber, w + 0.04, 0.12, d + 0.04, 0, 0.22 + h - 0.06, 0));
  b.add(mesh(G.box, M.timber, w + 0.04, 0.1, 0.06, 0, 0.22 + h * 0.5, d / 2 + 0.01));
  // clay-tile gable roof
  const roofH = Math.min(1.0, d * 0.38);
  b.add(gableRoof(roofMat, w + 0.5, roofH, d + 0.55, 0, 0.22 + h, 0));
  b.add(mesh(G.box, M.clayTileDark, 0.22, 0.12, d + 0.6, 0, 0.22 + h + roofH + 0.02, 0));
  // door + small window
  b.add(mesh(G.box, M.timber, w * 0.24, h * 0.66, 0.06, 0, 0.22 + h * 0.33, d / 2 + 0.01));
  b.add(mesh(G.box, M.dark, w * 0.14, h * 0.22, 0.05, w * 0.3, 0.22 + h * 0.62, d / 2 + 0.01));
  parent.add(b);
  return b;
}

function buildVillage(id, lvl) {
  const g = new THREE.Group();
  const t = (lvl - 10) / 9;
  const s = 1 + t * 0.08;
  if (id === "wall") {
    g.add(mesh(G.box, M.stone, 5.4, 0.3, 1.3, 0, 0.15, 0));
    g.add(mesh(G.box, M.mudbrickShade, 5.2, 1.5, 0.9, 0, 1.05, 0));
    g.add(mesh(G.box, M.mudbrick, 5.2, 0.18, 1.0, 0, 1.88, 0));
    for (const sx of [-2.5, 2.5]) {
      g.add(mesh(G.box, M.mudbrickShade, 1.15, 2.3, 1.15, sx, 1.15, 0));
      g.add(mesh(G.box, M.timber, 1.3, 0.14, 1.3, sx, 2.36, 0));
    }
    g.add(mesh(G.box, M.timber, 1.1, 1.3, 0.1, 0, 0.95, 0.46));
    return g;
  }
  if (id === "tower") {
    g.add(mesh(G.box, M.stone, 2.2, 0.3, 2.2, 0, 0.15, 0));
    g.add(mesh(G.box, M.mudbrickShade, 1.8, 3.2 + t * 0.4, 1.8, 0, 0.3 + (3.2 + t * 0.4) / 2, 0));
    for (const sx of [-0.9, 0.9]) for (const sz of [-0.9, 0.9]) g.add(mesh(G.box, M.timber, 0.14, 3.2 + t * 0.4, 0.14, sx, 0.3 + (3.2 + t * 0.4) / 2, sz));
    const top = 0.3 + 3.2 + t * 0.4;
    g.add(mesh(G.box, M.timber, 2.1, 0.16, 2.1, 0, top + 0.08, 0));
    g.add(gableRoof(M.clayTile, 2.3, 0.6, 2.3, 0, top + 0.16, 0));
    g.add(mesh(G.box, M.dark, 0.4, 0.55, 0.06, 0, top - 0.6, 0.91));
    g.add(mesh(G.box, M.timber, 0.5, 0.9, 0.06, 0, 0.75, 0.91));
    return g;
  }
  if (id === "cave") {
    g.add(mesh(G.rock, M.stone, 3.4, 2.5, 2.9, 0, 1.0, -0.3));
    g.add(mesh(G.rock, M.stoneDark, 1.8, 1.4, 1.3, 1.35, 0.6, 0.4));
    g.add(mesh(G.box, M.dark, 1.1, 1.25, 0.3, 0, 0.62, 1.1));
    for (const sx of [-0.72, 0.72]) g.add(mesh(G.box, M.timber, 0.18, 1.45, 0.2, sx, 0.72, 1.2));
    g.add(mesh(G.box, M.timber, 1.7, 0.22, 0.26, 0, 1.5, 1.2));
    villageHouse(g, 2.3, 1.2, 1.3, 1.1, 0.9, -0.4);
    return g;
  }
  const w = (id === "senate" || id === "temple" ? 3.3 : 2.9) * s;
  const d = (id === "temple" ? 3.2 : 2.4) * s;
  const h = (id === "senate" || id === "temple" ? 1.7 : 1.45) * s;
  villageHouse(g, lvl >= 15 ? -0.55 : 0, -0.3, w, d, h);
  if (id === "temple") {
    // village shrine: timber porch posts + small altar
    for (const sx of [-0.9, 0.9]) g.add(mesh(G.cyl6, M.timber, 0.16, h * 0.95, 0.16, sx + (lvl >= 15 ? -0.55 : 0), h * 0.48, d / 2 + 0.35));
    g.add(mesh(G.box, M.timber, 2.3, 0.14, 0.9, lvl >= 15 ? -0.55 : 0, h + 0.05, d / 2 + 0.3));
    g.add(mesh(G.box, M.stone, 0.7, 0.6, 0.6, lvl >= 15 ? -0.55 : 0, 0.3, d / 2 + 1.3));
  }
  if (id === "senate") {
    // village council house: covered timber porch with benches
    for (const sx of [-1.2, 0, 1.2]) g.add(mesh(G.cyl6, M.timber, 0.14, h * 0.9, 0.14, sx + (lvl >= 15 ? -0.55 : 0), h * 0.45, d / 2 + 0.55));
    g.add(mesh(G.box, M.clayTile, 3.0, 0.1, 1.0, lvl >= 15 ? -0.55 : 0, h * 0.95, d / 2 + 0.5, 0.25, 0, 0));
  }
  if (id === "farm") {
    g.add(mesh(G.cyl8, M.mudbrick, 1.0, 1.2, 1.0, -w / 2 - 0.7, 0.6, -0.6));
    g.add(mesh(G.cone8, M.thatch, 1.2, 0.6, 1.2, -w / 2 - 0.7, 1.5, -0.6));
    for (let i = 0; i < 3; i++) g.add(mesh(G.box, M.wheat, 2.2, 0.16, 0.3, 0.2, 0.08, 2.0 + i * 0.45));
  }
  if (id === "timber") {
    g.add(mesh(G.box, M.timber, 0.14, 1.9, 0.14, w / 2 + 0.5, 0.95, 0.4));
    g.add(mesh(G.box, M.timber, 1.3, 0.12, 0.12, w / 2 + 0.95, 1.8, 0.4, 0, 0, -0.3));
  }
  if (id === "harbor") {
    g.add(mesh(G.box, M.woodLight, 1.2, 0.14, 2.6, 0.4, 0.1, d / 2 + 1.2));
  }
  if (id === "marketplace") {
    const st = buildProp("marketStall");
    st.position.set(2.2, 0, 1.4);
    g.add(st);
  }
  // annex from level 15
  if (lvl >= 15) villageHouse(g, w / 2 + 0.55, 0.55, 1.6, 1.5, 1.15, 0);
  return g;
}

// ---------------------------------------------------------------- shared temple-form for eras 3-5
const ERA_STYLE = {
  3: { wall: M.limestone, shade: M.limestoneShade, col: M.limestone, roof: M.terracotta, tile: M.terracottaDark, trim: M.limestoneShade, painted: false, gold: false, steps: 2 },
  4: { wall: M.marble, shade: M.marbleShade, col: M.marble, roof: M.bronzeTile, tile: M.terracotta, trim: M.marbleShade, painted: true, gold: false, steps: 3 },
  5: { wall: M.goldMarble, shade: M.marbleShade, col: M.goldMarble, roof: M.gildedTile, tile: M.terracotta, trim: M.gold, painted: true, gold: true, steps: 3 },
};

function crepidoma(parent, w, d, steps, st) {
  const sh = 0.2;
  for (let i = 0; i < steps; i++) {
    const k = steps - i;
    parent.add(mesh(G.box, i === steps - 1 ? st.wall : st.shade, w + k * 0.42, sh, d + k * 0.42, 0, sh * (i + 0.5), 0));
  }
  return sh * steps;
}

/**
 * Greek temple-form hall.
 * opts: { w, d, h, frontCols, peristyle, stoa, acroteria, statue: 'bronze'|'gold'|null, pedimentMat }
 */
function templeHall(parent, st, era, o) {
  const { w, d, h } = o;
  const base = crepidoma(parent, w + (o.peristyle ? 1.3 : 0.6), d + (o.peristyle ? 1.3 : 0.9), st.steps, st);
  // cella
  parent.add(mesh(G.box, st.wall, w, h, d, 0, base + h / 2, o.peristyle ? 0 : -0.25));
  const cellaFront = (o.peristyle ? 0 : -0.25) + d / 2;
  parent.add(mesh(G.box, M.dark, w * 0.2, h * 0.62, 0.06, 0, base + h * 0.31, cellaFront + 0.01));

  const colH = h * 0.96;
  const r = era >= 4 ? 0.17 : 0.15;
  const frontZ = o.peristyle ? d / 2 + 0.62 : d / 2 + 0.35;
  const nFront = o.frontCols || 4;
  columnRow(parent, nFront, -w / 2 - (o.peristyle ? 0.45 : -0.1), w / 2 + (o.peristyle ? 0.45 : -0.1), base, frontZ, colH, r, st.col, st.shade);
  if (o.peristyle) {
    const backZ = -d / 2 - 0.62;
    columnRow(parent, nFront, -w / 2 - 0.45, w / 2 + 0.45, base, backZ, colH, r, st.col, st.shade);
    const sideN = Math.max(2, Math.round(d / 1.1));
    for (let i = 1; i < sideN; i++) {
      const z = backZ + (i / sideN) * (frontZ - backZ);
      column(parent, -w / 2 - 0.45, base, z, colH, r, st.col, st.shade);
      column(parent, w / 2 + 0.45, base, z, colH, r, st.col, st.shade);
    }
  }
  // entablature: architrave + frieze + cornice
  const entW = w + (o.peristyle ? 1.25 : 0.55);
  const entD = d + (o.peristyle ? 1.6 : 0.95);
  const entZ = o.peristyle ? 0 : 0.1;
  const entY = base + colH + 0.12;
  parent.add(mesh(G.box, st.wall, entW, 0.22, entD, 0, entY, entZ));
  const friezeY = entY + 0.24;
  parent.add(mesh(G.box, st.painted ? M.paintBlue : st.shade, entW + 0.02, 0.26, entD + 0.02, 0, friezeY, entZ));
  if (st.painted) {
    paintedFrieze(parent, entW - 0.1, friezeY, entZ + entD / 2 + 0.02, 0.04);
    paintedFrieze(parent, entW - 0.1, friezeY, entZ - entD / 2 - 0.02, 0.04);
  }
  const corniceY = friezeY + 0.22;
  parent.add(mesh(G.box, era === 5 ? M.gold : st.shade, entW + 0.22, 0.14, entD + 0.22, 0, corniceY, entZ));

  // gable roof + pediments front and back
  const roofBase = corniceY + 0.07;
  const roofH = Math.min(1.15, entD * 0.26) * (era === 5 ? 1.08 : 1);
  parent.add(gableRoof(st.roof, entW + 0.1, roofH, entD + 0.1, 0, roofBase, entZ));
  const pedW = entW + 0.1;
  const pedZf = entZ + entD / 2 + 0.08;
  const pedMat = era === 5 ? M.goldMarble : st.wall;
  parent.add(pediment(pedMat, pedW, roofH * 0.98, 0.16, 0, roofBase, pedZf));
  parent.add(pediment(pedMat, pedW, roofH * 0.98, 0.16, 0, roofBase, entZ - entD / 2 - 0.08));
  // pediment base moulding (horizontal geison)
  parent.add(mesh(G.box, era === 5 ? M.gold : st.shade, pedW + 0.1, 0.1, 0.2, 0, roofBase + 0.02, pedZf));
  if (era === 5) {
    // gilded raking cornices
    const slope = Math.atan2(roofH, pedW / 2);
    const len = Math.hypot(roofH, pedW / 2);
    parent.add(mesh(G.box, M.gold, len, 0.1, 0.2, -pedW / 4, roofBase + roofH / 2, pedZf + 0.02, 0, 0, slope));
    parent.add(mesh(G.box, M.gold, len, 0.1, 0.2, pedW / 4, roofBase + roofH / 2, pedZf + 0.02, 0, 0, -slope));
  }
  if (era >= 4 && era < 5) {
    // sculpted pediment figures (bronze), small
    for (const sx of [-0.22, 0, 0.22]) {
      parent.add(mesh(G.cyl8, M.bronze, 0.12, 0.3 + (sx === 0 ? 0.12 : 0), 0.1, sx * pedW, roofBase + 0.2, pedZf + 0.1));
    }
  }

  // acroteria
  if (o.acroteria) {
    const am = era === 5 ? M.gold : era === 4 ? M.bronze : st.shade;
    acroterion(parent, 0, roofBase + roofH, pedZf, am, era === 5 ? 1.25 : 1);
    acroterion(parent, -pedW / 2 + 0.1, roofBase, pedZf, am, era === 5 ? 1.05 : 0.85);
    acroterion(parent, pedW / 2 - 0.1, roofBase, pedZf, am, era === 5 ? 1.05 : 0.85);
  }

  // rooftop statue / quadriga (monumental)
  if (o.statue === "quadriga") quadriga(parent, 0, roofBase + roofH - 0.02, entZ, 1.25);
  else if (o.statue === "gold") statueFigure(parent, 0, roofBase + roofH - 0.05, entZ, M.gold, 1.1, M.gold);
  else if (o.statue === "bronze") statueFigure(parent, 0, roofBase + roofH - 0.05, entZ, M.bronze, 0.9, st.shade);

  return { base, frontZ, roofTop: roofBase + roofH, entW, entD, colH };
}

function stoa(parent, st, era, x, z, len, ry = 0, cols = 5) {
  const s = new THREE.Group();
  s.position.set(x, 0, z);
  s.rotation.y = ry;
  s.add(mesh(G.box, st.shade, 1.5, 0.18, len, 0, 0.09, 0));
  s.add(mesh(G.box, st.wall, 0.25, 1.7, len, -0.6, 1.03, 0));
  columnRow(s, cols, 0, 0, 0.18, 0, 1.6, 0.12, st.col, st.shade);
  // columnRow spaces along x; place columns along z manually instead
  s.remove(s.children[s.children.length - 1]);
  // remove the row just added (caps included) — simpler: rebuild along z
  while (s.children.length > 2) s.remove(s.children[s.children.length - 1]);
  for (let i = 0; i < cols; i++) {
    const zz = -len / 2 + 0.3 + (i / (cols - 1)) * (len - 0.6);
    column(s, 0.5, 0.18, zz, 1.6, 0.12, st.col, st.shade);
  }
  s.add(mesh(G.box, st.wall, 1.5, 0.2, len + 0.1, 0, 1.95, 0));
  if (st.painted) paintedFrieze(s, 0.1, 1.95, 0, 0.1);
  s.add(gableRoof(st.roof, 1.8, 0.42, len + 0.2, 0, 2.05, 0));
  parent.add(s);
  return s;
}

function squareTower(parent, st, era, x, z, size, h, roof = "flat") {
  parent.add(mesh(G.box, st.shade, size + 0.3, 0.25, size + 0.3, x, 0.12, z));
  parent.add(mesh(G.box, st.wall, size, h, size, x, 0.25 + h / 2, z));
  if (st.painted) paintedFrieze(parent, size - 0.1, 0.25 + h - 0.3, z + size / 2 + 0.02, 0.04, 0.22);
  parent.add(mesh(G.box, era === 5 ? M.gold : st.shade, size + 0.25, 0.16, size + 0.25, x, 0.25 + h + 0.08, z));
  const top = 0.25 + h + 0.16;
  if (roof === "tiled") {
    parent.add(gableRoof(st.roof, size + 0.4, size * 0.32, size + 0.4, x, top, z));
  } else {
    // flat roof with a low parapet (no crenellations)
    parent.add(mesh(G.box, st.shade, size + 0.1, 0.08, size + 0.1, x, top + 0.04, z));
    for (const [dx, dz, sx, sz] of [[0, size / 2, size + 0.12, 0.1], [0, -size / 2, size + 0.12, 0.1], [size / 2, 0, 0.1, size + 0.12], [-size / 2, 0, 0.1, size + 0.12]]) {
      parent.add(mesh(G.box, st.wall, sx, 0.3, sz, x + dx, top + 0.2, z + dz));
    }
  }
  // slit windows
  parent.add(mesh(G.box, M.dark, size * 0.16, h * 0.2, 0.05, x, 0.25 + h * 0.68, z + size / 2 + 0.01));
  return top;
}

function buildClassicalPlus(id, lvl, era) {
  const g = new THREE.Group();
  const st = ERA_STYLE[era];
  const grow = era === 3 ? (lvl - 20) / 9 : era === 4 ? (lvl - 30) / 9 : 0;
  const golden = era >= 4;
  const monumental = era === 5;
  const k = 1 + grow * 0.06 + (era - 3) * 0.06 + (monumental ? 0.08 : 0);

  if (id === "wall") {
    const len = 5.6 * k;
    const h = 1.9 + (era - 3) * 0.25;
    const steps = st.steps;
    g.add(mesh(G.box, st.shade, len + 0.4, 0.25, 1.5, 0, 0.12, 0));
    g.add(mesh(G.box, st.wall, len, h, 0.95, 0, 0.25 + h / 2, 0));
    // ashlar courses
    for (let i = 1; i < 4; i++) g.add(mesh(G.box, st.shade, len + 0.01, 0.04, 0.97, 0, 0.25 + (h / 4) * i, 0));
    g.add(mesh(G.box, monumental ? M.gold : st.shade, len + 0.2, 0.18, 1.15, 0, 0.25 + h + 0.09, 0));
    g.add(mesh(G.box, st.wall, len, 0.42, 0.16, 0, 0.25 + h + 0.39, 0.42));
    g.add(mesh(G.box, M.dark, 1.1, h * 0.62, 1.0, 0, 0.25 + h * 0.31, 0));
    if (golden) paintedFrieze(g, len - 0.4, 0.25 + h - 0.22, 0.49, 0.04, 0.22);
    for (const sx of [-len / 2, len / 2]) squareTower(g, st, era, sx, 0, 1.35, h + 0.9, golden ? "tiled" : "flat");
    if (monumental) {
      statueFigure(g, -len / 2, 0.25 + h + 0.9 + 0.16 + 1.35 * 0.32, 0, M.gold, 0.8, M.gold);
      brazier(g, -1.2, 0, 1.3, M.gold, 0.9);
      brazier(g, 1.2, 0, 1.3, M.gold, 0.9);
    }
    return g;
  }

  if (id === "tower") {
    const h = 3.4 + (era - 3) * 0.6;
    const top = squareTower(g, st, era, 0, 0, 1.9 * k, h, "tiled");
    g.add(mesh(G.box, M.timber, 0.6, 1.0, 0.06, 0, 0.75, 0.96 * k));
    if (golden) {
      // balcony gallery with small columns
      g.add(mesh(G.box, st.shade, 2.5, 0.14, 2.5, 0, 0.25 + h * 0.62, 0));
    }
    if (monumental) {
      acroterion(g, 0, top + 1.9 * k * 0.32, 0, M.gold, 1.1);
      brazier(g, -1.5, 0, 1.4, M.gold, 0.9);
      brazier(g, 1.5, 0, 1.4, M.gold, 0.9);
    } else if (golden) {
      g.add(mesh(G.box, M.bronze, 0.12, 0.5, 0.12, 0, top + 1.9 * k * 0.32 + 0.2, 0));
    }
    return g;
  }

  if (id === "cave") {
    g.add(mesh(G.rock, M.stone, 3.8 * k, 2.8, 3.1 * k, 0, 1.1, -0.4));
    g.add(mesh(G.rock, M.stoneDark, 1.9, 1.5, 1.4, 1.5, 0.6, 0.4));
    g.add(mesh(G.rock, M.stoneDark, 1.6, 1.3, 1.3, -1.55, 0.55, 0.45));
    // built stone portal with columns and pediment
    const base = crepidoma(g, 2.6, 1.2, st.steps, st);
    g.children[g.children.length - 1].position.z = 1.35;
    for (let i = g.children.length - st.steps; i < g.children.length; i++) g.children[i].position.z = 1.35;
    g.add(mesh(G.box, M.dark, 1.05, 1.35, 0.3, 0, base + 0.68, 1.15));
    column(g, -0.85, base, 1.55, 1.6, 0.15, st.col, st.shade);
    column(g, 0.85, base, 1.55, 1.6, 0.15, st.col, st.shade);
    g.add(mesh(G.box, st.wall, 2.4, 0.24, 0.5, 0, base + 1.74, 1.55));
    if (st.painted) paintedFrieze(g, 2.2, base + 1.74, 1.81, 0.04, 0.2);
    g.add(pediment(monumental ? M.goldMarble : st.wall, 2.5, 0.6, 0.45, 0, base + 1.86, 1.55));
    if (golden) {
      const am = monumental ? M.gold : M.bronze;
      acroterion(g, 0, base + 2.46, 1.6, am, 0.8);
      acroterion(g, -1.15, base + 1.86, 1.6, am, 0.7);
      acroterion(g, 1.15, base + 1.86, 1.6, am, 0.7);
    }
    if (monumental) {
      brazier(g, -1.6, 0, 2.2, M.gold, 0.9);
      brazier(g, 1.6, 0, 2.2, M.gold, 0.9);
    }
    return g;
  }

  // Hall-type buildings
  const spec = {
    senate: { w: 3.6, d: 2.8, h: 2.0, frontCols: 6 },
    temple: { w: 2.9, d: 4.0, h: 2.2, frontCols: 6 },
    academy: { w: 3.4, d: 2.8, h: 1.9, frontCols: 6 },
    barracks: { w: 3.8, d: 2.8, h: 1.9, frontCols: 6 },
    warehouse: { w: 3.5, d: 2.7, h: 1.9, frontCols: 4 },
    harbor: { w: 3.6, d: 2.3, h: 1.7, frontCols: 5 },
    marketplace: { w: 3.2, d: 2.2, h: 1.6, frontCols: 6 },
    timber: { w: 3.0, d: 2.3, h: 1.6, frontCols: 4 },
    quarry: { w: 3.0, d: 2.3, h: 1.5, frontCols: 4 },
    farm: { w: 3.1, d: 2.4, h: 1.6, frontCols: 4 },
  }[id] || { w: 3.4, d: 2.6, h: 1.8, frontCols: 4 };

  const civic = id === "senate" || id === "temple" || id === "academy";
  // Golden Age and Monumental halls are surrounded by a peristyle; Classical halls keep a front porch only
  const peristyle = golden || (era === 3 && id === "temple");
  const info = templeHall(g, st, era, {
    w: spec.w * k,
    d: spec.d * k,
    h: spec.h * (1 + (era - 3) * 0.08),
    frontCols: spec.frontCols,
    peristyle,
    acroteria: golden || civic || era === 3 && (id === "barracks" || id === "warehouse"),
    statue: monumental ? (civic ? "quadriga" : "gold") : golden && civic ? "bronze" : null,
  });

  // side stoas in the Golden Age / Monumental era for public buildings
  if (golden && id !== "farm" && id !== "timber" && id !== "quarry" || golden && monumental) {
    const off = spec.w * k / 2 + (peristyle ? 1.6 : 1.25);
    stoa(g, st, era, -off, -0.2, spec.d * k + 0.6, 0, 4);
    if (id === "marketplace" || monumental) stoa(g, st, era, off, -0.2, spec.d * k + 0.6, Math.PI, 4);
  }

  // building-specific Greek touches
  if (id === "temple") {
    g.add(mesh(G.box, st.shade, 1.1, 0.3, 0.8, 0, 0.15, info.frontZ + 1.5));
    g.add(mesh(G.box, st.wall, 0.9, 0.5, 0.6, 0, 0.55, info.frontZ + 1.5));
    g.add(mesh(G.cone8, M.flame, 0.3, 0.4, 0.3, 0, 0.98, info.frontZ + 1.5));
  }
  if (id === "farm") {
    for (let i = 0; i < 3; i++) g.add(mesh(G.box, M.wheat, 2.4, 0.16, 0.32, -0.2, 0.08, info.frontZ + 1.2 + i * 0.46));
    const tree = buildProp("oliveTree");
    tree.position.set(spec.w * k / 2 + 1.2, 0, -0.8);
    g.add(tree);
  }
  if (id === "timber") {
    g.add(mesh(G.box, M.timber, 0.14, 2.0, 0.14, spec.w * k / 2 + 0.9, 1.0, 0.4));
    g.add(mesh(G.box, M.timber, 1.3, 0.12, 0.12, spec.w * k / 2 + 1.35, 1.9, 0.4, 0, 0, -0.3));
    const logs = buildProp("logPile");
    logs.position.set(-spec.w * k / 2 - 0.9, 0, 1.0);
    g.add(logs);
  }
  if (id === "quarry") {
    for (const [bx, bz, bs] of [[-2.4, -1.2, 1.0], [-2.7, 0.2, 0.7], [2.5, -1.0, 0.9]]) {
      g.add(mesh(G.box, era >= 4 ? M.marbleShade : M.stone, bs, bs * 0.8, bs * 0.9, bx, bs * 0.4, bz));
    }
  }
  if (id === "harbor") {
    g.add(mesh(G.box, M.woodLight, 1.3, 0.16, 2.8, 0.3, 0.1, info.frontZ + 1.5));
    for (const sz of [0.6, 2.4]) {
      g.add(mesh(G.cyl6, M.timber, 0.14, 0.6, 0.14, -0.3, 0.05, info.frontZ + sz));
      g.add(mesh(G.cyl6, M.timber, 0.14, 0.6, 0.14, 0.9, 0.05, info.frontZ + sz));
    }
  }
  if (id === "barracks") {
    const rack = buildProp("weaponRack");
    rack.position.set(-spec.w * k / 2 - 0.9, 0, info.frontZ + 0.4);
    g.add(rack);
    const shield = buildProp("shieldDisplay");
    shield.position.set(spec.w * k / 2 + 0.9, 0, info.frontZ + 0.4);
    g.add(shield);
  }
  if (id === "warehouse") {
    for (const [ax, az] of [[-2.3, 1.3], [-2.0, 1.7], [2.3, 1.4]]) {
      const a = buildProp("amphora");
      a.position.set(ax, 0, az);
      g.add(a);
    }
  }

  // extensions every 5th level inside an era: rear annex hall (25 / 35) and side annex (15 is village)
  if ((era === 3 && lvl >= 25) || (era === 4 && lvl >= 35)) {
    const aw = spec.w * 0.55;
    g.add(mesh(G.box, st.wall, aw, spec.h * 0.8, 1.3, 0, info.base + spec.h * 0.4, -spec.d * k / 2 - (peristyle ? 1.3 : 0.7)));
    g.add(gableRoof(st.roof, aw + 0.3, 0.5, 1.6, 0, info.base + spec.h * 0.8, -spec.d * k / 2 - (peristyle ? 1.3 : 0.7)));
  }

  if (monumental) {
    brazier(g, -1.5, 0, info.frontZ + 1.25, M.gold, 1);
    brazier(g, 1.5, 0, info.frontZ + 1.25, M.gold, 1);
    statueFigure(g, -2.6, 0, info.frontZ + 0.9, M.gold, 0.95, M.goldMarble);
    statueFigure(g, 2.6, 0, info.frontZ + 0.9, M.gold, 0.95, M.goldMarble);
  } else if (golden && civic) {
    statueFigure(g, -spec.w * k / 2 - 1.0, 0, info.frontZ + 0.6, M.bronze, 0.9);
  }
  return g;
}

// ---------------------------------------------------------------- per-level details
function addLevelDetails(g, id, lvl, era) {
  const pool = BUILDING_PROPS[id] || BUILDING_PROPS.senate;
  const foot = FOOT[id] || 4;
  // details accumulated within the current era so each era starts with a clean silhouette,
  // and every level still adds one new detail.
  const eraStart = era === 1 ? 1 : era === 2 ? 10 : era === 3 ? 20 : era === 4 ? 30 : 40;
  const count = era === 5 ? 4 : Math.min(lvl - eraStart + 1, 9);
  const radius = foot * 0.5 + (era === 1 ? 1.25 : 0.95);
  for (let i = 0; i < count; i++) {
    let kind = pool[(i + era) % pool.length];
    if (era >= 4 && kind === "statue") kind = "bronzeStatue";
    if (era === 1 && (kind === "statue" || kind === "brazier" || kind === "banner")) kind = i % 2 ? "crate" : "amphora";
    const prop = buildProp(kind);
    // spread along the front and sides, never directly behind where the camera can't see
    const a = Math.PI * 0.02 + (i / 9) * Math.PI * 0.96;
    const rr = radius + (i % 2) * 0.45;
    prop.position.set(Math.cos(a) * rr * 1.05, 0, Math.sin(a) * rr * 0.9 + 0.3);
    prop.rotation.y = Math.PI / 2 - a;
    prop.scale.setScalar(era === 1 ? 0.8 : 0.86);
    g.add(prop);
  }
}

/**
 * Builds any of the 13 Greek Polis buildings at any level 1..40.
 */
export function buildBuildingAtLevel(id, level) {
  const lvl = Math.max(1, Math.min(40, Math.floor(Number(level) || 1)));
  const era = getBuildingEra(lvl).era;
  let g;
  if (era === 1) g = buildPrimitive(id, lvl);
  else if (era === 2) g = buildVillage(id, lvl);
  else g = buildClassicalPlus(id, lvl, era);
  addLevelDetails(g, id, lvl, era);
  g.userData.era = era;
  g.userData.level = lvl;
  return g;
}
