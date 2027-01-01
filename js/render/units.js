import * as THREE from "three";

export const ALL_UNIT_MODEL_IDS = [
  "swordsman", "slinger", "archer", "hoplite", "horseman", "chariot", "catapult",
  "transport", "bireme", "light_ship", "fire_ship", "trireme", "colony_ship",
  "minotaur", "hydra", "harpy", "pegasus", "cerberus",
];

// Shared materials (kept compact for low draw/state overhead)
const MAT = {
  skin: new THREE.MeshStandardMaterial({ color: 0xe6b892, roughness: 0.85 }),
  tunicWhite: new THREE.MeshStandardMaterial({ color: 0xf1ebdc, roughness: 0.9 }),
  tunicBlue: new THREE.MeshStandardMaterial({ color: 0x356496, roughness: 0.88 }),
  tunicTan: new THREE.MeshStandardMaterial({ color: 0xd8c39b, roughness: 0.92 }),
  tunicGreen: new THREE.MeshStandardMaterial({ color: 0x3d6d3f, roughness: 0.88 }),
  bronze: new THREE.MeshStandardMaterial({ color: 0xcf9b42, roughness: 0.36, metalness: 0.68 }),
  gold: new THREE.MeshStandardMaterial({ color: 0xf2c952, roughness: 0.3, metalness: 0.75 }),
  iron: new THREE.MeshStandardMaterial({ color: 0x8e96a0, roughness: 0.42, metalness: 0.7 }),
  crimson: new THREE.MeshStandardMaterial({ color: 0xc42828, roughness: 0.72 }),
  wood: new THREE.MeshStandardMaterial({ color: 0x6e4726, roughness: 0.88 }),
  woodDark: new THREE.MeshStandardMaterial({ color: 0x472d18, roughness: 0.9 }),
  leather: new THREE.MeshStandardMaterial({ color: 0x5c3a21, roughness: 0.88 }),
  horseBrown: new THREE.MeshStandardMaterial({ color: 0x7c4a26, roughness: 0.85 }),
  horseWhite: new THREE.MeshStandardMaterial({ color: 0xf5f4ef, roughness: 0.7 }),
  sailCream: new THREE.MeshStandardMaterial({ color: 0xf6efdc, roughness: 0.85, side: THREE.DoubleSide }),
  sailRed: new THREE.MeshStandardMaterial({ color: 0xc8372d, roughness: 0.8, side: THREE.DoubleSide }),
  sailBlue: new THREE.MeshStandardMaterial({ color: 0x2f6ba3, roughness: 0.8, side: THREE.DoubleSide }),
  sailGold: new THREE.MeshStandardMaterial({ color: 0xe6b93c, roughness: 0.75, side: THREE.DoubleSide }),
  stone: new THREE.MeshStandardMaterial({ color: 0x9b958b, roughness: 0.92 }),
  fire: new THREE.MeshStandardMaterial({ color: 0xff6a1a, emissive: 0xff4500, emissiveIntensity: 1.1, roughness: 0.4 }),
  fireCore: new THREE.MeshStandardMaterial({ color: 0xffe066, emissive: 0xffaa00, emissiveIntensity: 1.2, roughness: 0.3 }),
  minotaurFur: new THREE.MeshStandardMaterial({ color: 0x5d3720, roughness: 0.9 }),
  horn: new THREE.MeshStandardMaterial({ color: 0xefe3c8, roughness: 0.65 }),
  hydraScale: new THREE.MeshStandardMaterial({ color: 0x1f7a68, roughness: 0.55 }),
  hydraBelly: new THREE.MeshStandardMaterial({ color: 0x6ec49c, roughness: 0.7 }),
  harpyFeather: new THREE.MeshStandardMaterial({ color: 0x8f6642, roughness: 0.8 }),
  harpyWing: new THREE.MeshStandardMaterial({ color: 0xd9b377, roughness: 0.75 }),
  obsidian: new THREE.MeshStandardMaterial({ color: 0x232026, roughness: 0.65 }),
  ember: new THREE.MeshStandardMaterial({ color: 0xff3b1f, emissive: 0xff2200, emissiveIntensity: 1.1 }),
};

// Shared primitive geometries
const GEO = {
  leg: new THREE.BoxGeometry(0.14, 0.45, 0.14),
  arm: new THREE.BoxGeometry(0.11, 0.4, 0.11),
  torso: new THREE.CylinderGeometry(0.18, 0.24, 0.56, 7),
  head: new THREE.SphereGeometry(0.16, 8, 8),
  box1: new THREE.BoxGeometry(1, 1, 1),
  cyl8: new THREE.CylinderGeometry(0.5, 0.5, 1, 8),
  cyl6: new THREE.CylinderGeometry(0.5, 0.5, 1, 6),
  cone6: new THREE.ConeGeometry(0.5, 1, 6),
  sphere8: new THREE.SphereGeometry(0.5, 8, 8),
};

function m(geo, mat, sx = 1, sy = 1, sz = 1, px = 0, py = 0, pz = 0, rx = 0, ry = 0, rz = 0) {
  const mesh = new THREE.Mesh(geo, mat);
  if (sx !== 1 || sy !== 1 || sz !== 1) mesh.scale.set(sx, sy, sz);
  mesh.position.set(px, py, pz);
  if (rx || ry || rz) mesh.rotation.set(rx, ry, rz);
  mesh.castShadow = true;
  return mesh;
}

function buildHumanoid(tunicMat) {
  const root = new THREE.Group();
  const leftLeg = m(GEO.leg, MAT.skin, 1, 1, 1, -0.1, 0.225, 0);
  const rightLeg = m(GEO.leg, MAT.skin, 1, 1, 1, 0.1, 0.225, 0);
  const torso = m(GEO.torso, tunicMat, 1, 1, 1, 0, 0.68, 0);
  const head = m(GEO.head, MAT.skin, 1, 1, 1, 0, 1.1, 0);

  const leftArmPivot = new THREE.Group();
  leftArmPivot.position.set(-0.24, 0.88, 0);
  leftArmPivot.add(m(GEO.arm, MAT.skin, 1, 1, 1, 0, -0.18, 0));

  const rightArmPivot = new THREE.Group();
  rightArmPivot.position.set(0.24, 0.88, 0);
  rightArmPivot.add(m(GEO.arm, MAT.skin, 1, 1, 1, 0, -0.18, 0));

  root.add(leftLeg, rightLeg, torso, head, leftArmPivot, rightArmPivot);
  return { root, leftLeg, rightLeg, leftArmPivot, rightArmPivot, head, animKind: "biped" };
}

function buildHorse(bodyMat, maneMat, scale = 1) {
  const g = new THREE.Group();
  g.add(m(GEO.box1, bodyMat, 0.44, 0.42, 0.96, 0, 0.72, 0));
  g.add(m(GEO.box1, bodyMat, 0.22, 0.44, 0.26, 0, 1.02, 0.42, 0.42, 0, 0));
  g.add(m(GEO.box1, bodyMat, 0.2, 0.2, 0.36, 0, 1.18, 0.6, 0.2, 0, 0));
  g.add(m(GEO.box1, maneMat, 0.08, 0.38, 0.16, 0, 1.08, 0.32, 0.42, 0, 0));
  g.add(m(GEO.box1, maneMat, 0.08, 0.38, 0.1, 0, 0.64, -0.52, -0.35, 0, 0));
  const legs = [];
  for (const [lx, lz] of [[-0.14, 0.34], [0.14, 0.34], [-0.14, -0.34], [0.14, -0.34]]) {
    const leg = m(GEO.box1, bodyMat, 0.11, 0.56, 0.11, lx, 0.28, lz);
    g.add(leg);
    legs.push(leg);
  }
  g.scale.setScalar(scale);
  return { group: g, legs };
}

function buildSwordsman() {
  const p = buildHumanoid(MAT.tunicBlue);
  p.root.add(m(GEO.cyl8, MAT.leather, 0.46, 0.12, 0.46, 0, 0.56, 0)); // belt
  p.root.add(m(GEO.sphere8, MAT.iron, 0.34, 0.24, 0.34, 0, 1.17, 0)); // light iron cap
  // Round buckler shield
  p.leftArmPivot.add(m(GEO.cyl8, MAT.wood, 0.42, 0.06, 0.42, -0.09, -0.18, 0.08, 0, 0, Math.PI / 2));
  p.leftArmPivot.add(m(GEO.sphere8, MAT.bronze, 0.16, 0.08, 0.16, -0.13, -0.18, 0.08));
  // Short Greek sword
  p.rightArmPivot.add(m(GEO.box1, MAT.bronze, 0.16, 0.05, 0.05, 0.02, -0.34, 0.1));
  p.rightArmPivot.add(m(GEO.box1, MAT.iron, 0.07, 0.04, 0.62, 0.02, -0.34, 0.42));
  p.rightArmPivot.rotation.x = -0.35;
  return p;
}

function buildSlinger() {
  const p = buildHumanoid(MAT.tunicTan);
  p.root.add(m(GEO.cyl8, MAT.crimson, 0.33, 0.06, 0.33, 0, 1.16, 0)); // headband
  p.root.add(m(GEO.box1, MAT.leather, 0.14, 0.18, 0.16, -0.22, 0.54, 0.04)); // stone pouch
  // Raised sling cord + stone
  p.rightArmPivot.rotation.x = -2.2;
  p.rightArmPivot.add(m(GEO.box1, MAT.leather, 0.03, 0.42, 0.03, 0, -0.52, 0.05, 0.3, 0, 0));
  p.rightArmPivot.add(m(GEO.sphere8, MAT.stone, 0.15, 0.15, 0.15, 0, -0.72, 0.12));
  return p;
}

function buildArcher() {
  const p = buildHumanoid(MAT.tunicGreen);
  // Quiver + arrow fletchings on back
  p.root.add(m(GEO.cyl6, MAT.leather, 0.16, 0.48, 0.16, -0.06, 0.78, -0.22, 0.18, 0, -0.25));
  p.root.add(m(GEO.cone6, MAT.tunicWhite, 0.12, 0.14, 0.12, -0.1, 1.04, -0.25));
  // Curved wooden bow in left hand
  const bow = new THREE.Group();
  bow.position.set(-0.04, -0.24, 0.24);
  bow.add(m(GEO.box1, MAT.wood, 0.05, 0.38, 0.06, 0, 0.18, 0.06, 0.35, 0, 0));
  bow.add(m(GEO.box1, MAT.wood, 0.05, 0.38, 0.06, 0, -0.18, 0.06, -0.35, 0, 0));
  bow.add(m(GEO.box1, MAT.tunicWhite, 0.02, 0.68, 0.02, 0, 0, -0.04)); // bowstring
  bow.add(m(GEO.box1, MAT.wood, 0.03, 0.03, 0.52, 0.04, 0, 0.16)); // arrow
  p.leftArmPivot.add(bow);
  p.leftArmPivot.rotation.x = -0.8;
  return p;
}

function buildHoplite() {
  const p = buildHumanoid(MAT.tunicWhite);
  p.root.add(m(GEO.cyl8, MAT.bronze, 0.42, 0.36, 0.42, 0, 0.76, 0)); // cuirass
  p.root.add(m(GEO.sphere8, MAT.bronze, 0.38, 0.38, 0.38, 0, 1.14, 0)); // Corinthian helmet
  p.root.add(m(GEO.box1, MAT.crimson, 0.08, 0.26, 0.48, 0, 1.35, -0.02)); // crimson crest
  // Large round aspis shield
  p.leftArmPivot.add(m(GEO.cyl8, MAT.bronze, 0.62, 0.07, 0.62, -0.1, -0.18, 0.08, 0, 0, Math.PI / 2));
  p.leftArmPivot.add(m(GEO.cyl8, MAT.crimson, 0.44, 0.08, 0.44, -0.11, -0.18, 0.08, 0, 0, Math.PI / 2));
  // Long dory spear
  p.rightArmPivot.add(m(GEO.cyl6, MAT.wood, 0.05, 1.75, 0.05, 0.02, 0.22, 0.1));
  p.rightArmPivot.add(m(GEO.cone6, MAT.iron, 0.11, 0.22, 0.11, 0.02, 1.15, 0.1));
  return p;
}

function buildHorseman() {
  const root = new THREE.Group();
  const horse = buildHorse(MAT.horseBrown, MAT.woodDark, 1);
  root.add(horse.group);
  // Rider
  const rider = buildHumanoid(MAT.tunicBlue);
  rider.root.position.set(0, 0.56, -0.04);
  rider.root.add(m(GEO.cyl8, MAT.bronze, 0.4, 0.32, 0.4, 0, 0.76, 0));
  rider.root.add(m(GEO.sphere8, MAT.bronze, 0.36, 0.34, 0.36, 0, 1.14, 0));
  rider.root.add(m(GEO.box1, MAT.crimson, 0.06, 0.18, 0.36, 0, 1.3, -0.04));
  rider.rightArmPivot.add(m(GEO.cyl6, MAT.wood, 0.05, 1.6, 0.05, 0.04, 0.15, 0.22, 0.45, 0, 0));
  rider.rightArmPivot.add(m(GEO.cone6, MAT.iron, 0.1, 0.2, 0.1, 0.04, 0.88, 0.58, 0.45, 0, 0));
  root.add(rider.root);
  return { root, leftLeg: horse.legs[0], rightLeg: horse.legs[1], leftArmPivot: rider.leftArmPivot, rightArmPivot: rider.rightArmPivot, legs: horse.legs, animKind: "quadruped" };
}

function buildChariot() {
  const root = new THREE.Group();
  const hL = buildHorse(MAT.horseBrown, MAT.woodDark, 0.82);
  hL.group.position.set(-0.34, 0, 0.72);
  const hR = buildHorse(MAT.horseBrown, MAT.woodDark, 0.82);
  hR.group.position.set(0.34, 0, 0.72);
  root.add(hL.group, hR.group);
  // Yoke & shaft
  root.add(m(GEO.box1, MAT.wood, 0.84, 0.06, 0.08, 0, 0.72, 0.9));
  root.add(m(GEO.box1, MAT.wood, 0.08, 0.06, 1.15, 0, 0.5, 0.2));
  // Chariot body & bronze rail
  root.add(m(GEO.box1, MAT.woodDark, 0.86, 0.1, 0.72, 0, 0.36, -0.45));
  root.add(m(GEO.box1, MAT.bronze, 0.88, 0.48, 0.1, 0, 0.62, -0.1));
  root.add(m(GEO.box1, MAT.bronze, 0.1, 0.44, 0.68, -0.4, 0.58, -0.44));
  root.add(m(GEO.box1, MAT.bronze, 0.1, 0.44, 0.68, 0.4, 0.58, -0.44));
  // Two wheels
  for (const wx of [-0.52, 0.52]) {
    root.add(m(GEO.cyl8, MAT.wood, 0.66, 0.09, 0.66, wx, 0.34, -0.45, 0, 0, Math.PI / 2));
    root.add(m(GEO.cyl8, MAT.bronze, 0.24, 0.11, 0.24, wx, 0.34, -0.45, 0, 0, Math.PI / 2));
  }
  // Driver
  const drv = buildHumanoid(MAT.tunicWhite);
  drv.root.scale.setScalar(0.84);
  drv.root.position.set(0, 0.36, -0.48);
  drv.root.add(m(GEO.sphere8, MAT.gold, 0.36, 0.36, 0.36, 0, 1.14, 0));
  drv.root.add(m(GEO.box1, MAT.crimson, 0.08, 0.24, 0.42, 0, 1.32, -0.02));
  drv.rightArmPivot.add(m(GEO.cyl6, MAT.wood, 0.05, 1.45, 0.05, 0.04, 0.2, 0.15, 0.25, 0, 0));
  root.add(drv.root);
  return { root, leftLeg: hL.legs[0], rightLeg: hR.legs[1], leftArmPivot: drv.leftArmPivot, rightArmPivot: drv.rightArmPivot, legs: [...hL.legs, ...hR.legs], animKind: "quadruped" };
}

function buildCatapult() {
  const root = new THREE.Group();
  // Heavy wooden frame
  root.add(m(GEO.box1, MAT.wood, 0.18, 0.16, 1.55, -0.44, 0.36, 0));
  root.add(m(GEO.box1, MAT.wood, 0.18, 0.16, 1.55, 0.44, 0.36, 0));
  root.add(m(GEO.box1, MAT.woodDark, 1.04, 0.14, 0.22, 0, 0.36, 0.52));
  root.add(m(GEO.box1, MAT.woodDark, 1.04, 0.14, 0.22, 0, 0.36, -0.52));
  // Uprights & crossbar
  root.add(m(GEO.box1, MAT.wood, 0.16, 0.92, 0.18, -0.42, 0.84, 0.28));
  root.add(m(GEO.box1, MAT.wood, 0.16, 0.92, 0.18, 0.42, 0.84, 0.28));
  root.add(m(GEO.box1, MAT.bronze, 1.02, 0.16, 0.2, 0, 1.24, 0.28));
  // Throwing arm & boulder
  const arm = new THREE.Group();
  arm.position.set(0, 0.44, 0.16);
  arm.add(m(GEO.box1, MAT.wood, 0.12, 0.12, 1.35, 0, 0.36, -0.42, 0.52, 0, 0));
  arm.add(m(GEO.cyl6, MAT.iron, 0.34, 0.14, 0.34, 0, 0.72, -0.96));
  arm.add(m(GEO.sphere8, MAT.stone, 0.34, 0.34, 0.34, 0, 0.86, -0.96));
  root.add(arm);
  // Four wheels
  for (const [wx, wz] of [[-0.58, 0.5], [0.58, 0.5], [-0.58, -0.5], [0.58, -0.5]]) {
    root.add(m(GEO.cyl8, MAT.woodDark, 0.56, 0.12, 0.56, wx, 0.28, wz, 0, 0, Math.PI / 2));
    root.add(m(GEO.cyl8, MAT.iron, 0.2, 0.14, 0.2, wx, 0.28, wz, 0, 0, Math.PI / 2));
  }
  return { root, leftLeg: arm, rightLeg: arm, leftArmPivot: arm, rightArmPivot: arm, animKind: "siege" };
}

function addOarBank(g, count, zStart, zEnd, yPos, spreadX, length) {
  for (let i = 0; i < count; i++) {
    const z = zStart + (count === 1 ? 0 : (i / (count - 1)) * (zEnd - zStart));
    g.add(m(GEO.box1, MAT.wood, length, 0.04, 0.05, -spreadX, yPos, z, 0, 0, 0.28));
    g.add(m(GEO.box1, MAT.wood, length, 0.04, 0.05, spreadX, yPos, z, 0, 0, -0.28));
  }
}

function buildShip(kind) {
  const root = new THREE.Group();
  const isTrireme = kind === "trireme";
  const isColony = kind === "colony_ship";
  const isTransport = kind === "transport";
  const isFire = kind === "fire_ship";
  const isLight = kind === "light_ship";

  const hullLen = isTrireme ? 2.55 : isColony ? 2.35 : isTransport ? 1.85 : 2.15;
  const hullW = isColony ? 1.05 : isTransport ? 0.92 : 0.72;
  const hullMat = isFire ? MAT.woodDark : MAT.wood;

  // Hull + tapered bow & curved sternpost
  root.add(m(GEO.box1, hullMat, hullW, 0.34, hullLen, 0, 0.18, 0));
  root.add(m(GEO.cone6, hullMat, hullW * 0.95, 0.65, hullW * 0.95, 0, 0.18, hullLen * 0.5 + 0.26, Math.PI / 2, 0, 0));
  root.add(m(GEO.box1, hullMat, hullW * 0.6, 0.48, 0.22, 0, 0.44, -hullLen * 0.48, -0.35, 0, 0));

  // Bronze naval ram on warships
  if (kind === "bireme" || isLight || isTrireme) {
    const ramMat = isTrireme ? MAT.gold : MAT.bronze;
    root.add(m(GEO.cone6, ramMat, 0.24, 0.62, 0.24, 0, 0.12, hullLen * 0.5 + 0.65, Math.PI / 2, 0, 0));
  }

  // Mast + square sail
  const mastH = isTrireme || isColony ? 1.8 : 1.45;
  const sailMat = isColony ? MAT.sailGold : isLight ? MAT.sailRed : isFire ? MAT.crimson : kind === "bireme" ? MAT.sailBlue : MAT.sailCream;
  root.add(m(GEO.cyl6, MAT.woodDark, 0.08, mastH, 0.08, 0, 0.3 + mastH * 0.5, isColony ? 0.2 : 0.05));
  root.add(m(GEO.box1, MAT.woodDark, hullW * 1.55, 0.06, 0.06, 0, 0.3 + mastH * 0.85, isColony ? 0.2 : 0.05));
  root.add(m(GEO.box1, sailMat, hullW * 1.45, mastH * 0.56, 0.07, 0, 0.3 + mastH * 0.55, (isColony ? 0.2 : 0.05) + 0.06));

  if (isTransport) {
    // Cargo crates & benches
    root.add(m(GEO.box1, MAT.tunicTan, 0.34, 0.28, 0.34, -0.16, 0.48, -0.45));
    root.add(m(GEO.box1, MAT.leather, 0.28, 0.24, 0.28, 0.18, 0.46, -0.42));
    root.add(m(GEO.box1, MAT.woodDark, 0.7, 0.08, 0.18, 0, 0.4, 0.46));
  } else if (kind === "bireme") {
    // Two banks of oars + shield rail
    addOarBank(root, 4, -0.65, 0.65, 0.22, hullW * 0.76, 0.62);
    addOarBank(root, 4, -0.58, 0.58, 0.34, hullW * 0.78, 0.68);
    for (const sx of [-hullW * 0.52, hullW * 0.52]) {
      for (const sz of [-0.45, 0, 0.45]) root.add(m(GEO.cyl8, MAT.bronze, 0.22, 0.04, 0.22, sx, 0.4, sz, 0, 0, Math.PI / 2));
    }
  } else if (isLight) {
    // Fast attack deck & crimson pennant
    addOarBank(root, 5, -0.7, 0.7, 0.24, hullW * 0.78, 0.68);
    root.add(m(GEO.box1, MAT.crimson, 0.06, 0.22, 0.52, 0, 0.3 + mastH + 0.06, -0.16));
  } else if (isFire) {
    // Glowing fire pot at bow with flames
    root.add(m(GEO.cyl8, MAT.iron, 0.46, 0.28, 0.46, 0, 0.46, hullLen * 0.42));
    root.add(m(GEO.cone6, MAT.fire, 0.42, 0.65, 0.42, 0, 0.86, hullLen * 0.42));
    root.add(m(GEO.cone6, MAT.fireCore, 0.24, 0.46, 0.24, 0, 0.84, hullLen * 0.42));
    addOarBank(root, 3, -0.55, 0.35, 0.24, hullW * 0.75, 0.58);
  } else if (isTrireme) {
    // Three distinct oar banks on each side + twin gold-trimmed sails
    addOarBank(root, 5, -0.85, 0.85, 0.16, hullW * 0.78, 0.64);
    addOarBank(root, 5, -0.8, 0.8, 0.28, hullW * 0.84, 0.74);
    addOarBank(root, 5, -0.75, 0.75, 0.4, hullW * 0.9, 0.84);
    root.add(m(GEO.cyl6, MAT.woodDark, 0.06, 1.1, 0.06, 0, 0.85, -0.72));
    root.add(m(GEO.box1, MAT.sailGold, 0.82, 0.55, 0.06, 0, 0.98, -0.68));
  } else if (isColony) {
    // Settler pavilion, cargo, and golden crown banner
    root.add(m(GEO.box1, MAT.tunicWhite, 0.78, 0.46, 0.68, 0, 0.58, -0.62));
    root.add(m(GEO.cone6, MAT.crimson, 0.76, 0.34, 0.76, 0, 0.98, -0.62));
    root.add(m(GEO.box1, MAT.stone, 0.32, 0.28, 0.32, -0.22, 0.48, 0.65));
    root.add(m(GEO.box1, MAT.wood, 0.32, 0.28, 0.32, 0.22, 0.48, 0.65));
    root.add(m(GEO.box1, MAT.gold, 0.08, 0.28, 0.6, 0, 0.3 + mastH + 0.06, -0.1));
  }

  return { root, animKind: "ship" };
}

function buildMinotaur() {
  const root = new THREE.Group();
  const leftLeg = m(GEO.box1, MAT.minotaurFur, 0.24, 0.62, 0.24, -0.18, 0.31, 0);
  const rightLeg = m(GEO.box1, MAT.minotaurFur, 0.24, 0.62, 0.24, 0.18, 0.31, 0);
  const torso = m(GEO.box1, MAT.minotaurFur, 0.74, 0.76, 0.48, 0, 0.96, 0);
  root.add(m(GEO.cyl8, MAT.bronze, 0.68, 0.2, 0.52, 0, 0.62, 0)); // bronze belt
  // Bull head & curved horns
  root.add(m(GEO.box1, MAT.minotaurFur, 0.38, 0.36, 0.46, 0, 1.5, 0.1));
  root.add(m(GEO.cone6, MAT.horn, 0.14, 0.44, 0.14, -0.28, 1.72, 0.14, 0, 0, 0.75));
  root.add(m(GEO.cone6, MAT.horn, 0.14, 0.44, 0.14, 0.28, 1.72, 0.14, 0, 0, -0.75));
  const leftArmPivot = new THREE.Group();
  leftArmPivot.position.set(-0.46, 1.24, 0);
  leftArmPivot.add(m(GEO.box1, MAT.minotaurFur, 0.22, 0.62, 0.22, 0, -0.26, 0));
  const rightArmPivot = new THREE.Group();
  rightArmPivot.position.set(0.46, 1.24, 0);
  rightArmPivot.add(m(GEO.box1, MAT.minotaurFur, 0.22, 0.62, 0.22, 0, -0.26, 0));
  // Giant double-headed labrys axe
  rightArmPivot.add(m(GEO.cyl6, MAT.woodDark, 0.08, 1.65, 0.08, 0.05, -0.1, 0.18));
  rightArmPivot.add(m(GEO.box1, MAT.iron, 0.58, 0.36, 0.09, 0.05, 0.58, 0.18));
  root.add(leftLeg, rightLeg, torso, leftArmPivot, rightArmPivot);
  return { root, leftLeg, rightLeg, leftArmPivot, rightArmPivot, animKind: "biped" };
}

function buildHydra() {
  const root = new THREE.Group();
  // Coiled serpentine body
  root.add(m(GEO.cyl8, MAT.hydraScale, 1.05, 0.42, 1.05, 0, 0.24, -0.1));
  root.add(m(GEO.sphere8, MAT.hydraBelly, 0.85, 0.56, 0.85, 0, 0.42, -0.05));
  root.add(m(GEO.cone6, MAT.hydraScale, 0.36, 0.95, 0.36, 0, 0.24, -0.9, -Math.PI / 2, 0, 0));
  // Five dragon necks & snapping heads
  const heads = [];
  const angles = [-0.62, -0.3, 0, 0.3, 0.62];
  for (let i = 0; i < angles.length; i++) {
    const a = angles[i];
    const neck = new THREE.Group();
    neck.position.set(Math.sin(a) * 0.36, 0.52, 0.24);
    neck.rotation.set(0.25, a * 0.8, -a * 0.55);
    const h = i === 2 ? 1.05 : i === 1 || i === 3 ? 0.92 : 0.78;
    neck.add(m(GEO.cyl6, MAT.hydraScale, 0.16, h, 0.16, 0, h * 0.5, 0));
    neck.add(m(GEO.box1, MAT.hydraScale, 0.22, 0.18, 0.34, 0, h + 0.04, 0.1));
    neck.add(m(GEO.cone6, MAT.crimson, 0.1, 0.18, 0.1, 0, h + 0.18, -0.02));
    neck.add(m(GEO.sphere8, MAT.ember, 0.07, 0.07, 0.07, -0.08, h + 0.08, 0.18));
    neck.add(m(GEO.sphere8, MAT.ember, 0.07, 0.07, 0.07, 0.08, h + 0.08, 0.18));
    root.add(neck);
    heads.push(neck);
  }
  return { root, heads, animKind: "hydra" };
}

function buildHarpy() {
  const root = new THREE.Group();
  const body = new THREE.Group();
  body.position.y = 0.65;
  body.add(m(GEO.cyl8, MAT.harpyFeather, 0.36, 0.52, 0.32, 0, 0.26, 0));
  body.add(m(GEO.sphere8, MAT.skin, 0.32, 0.32, 0.32, 0, 0.66, 0.04));
  body.add(m(GEO.cone6, MAT.crimson, 0.16, 0.24, 0.24, 0, 0.84, -0.04)); // plumed crest
  body.add(m(GEO.cone6, MAT.gold, 0.12, 0.22, 0.12, -0.12, -0.14, 0.05, Math.PI, 0, 0)); // talons
  body.add(m(GEO.cone6, MAT.gold, 0.12, 0.22, 0.12, 0.12, -0.14, 0.05, Math.PI, 0, 0));
  const wL = new THREE.Group();
  wL.position.set(-0.2, 0.44, -0.05);
  wL.add(m(GEO.box1, MAT.harpyWing, 0.92, 0.07, 0.46, -0.46, 0.08, 0, 0, 0, 0.18));
  const wR = new THREE.Group();
  wR.position.set(0.2, 0.44, -0.05);
  wR.add(m(GEO.box1, MAT.harpyWing, 0.92, 0.07, 0.46, 0.46, 0.08, 0, 0, 0, -0.18));
  body.add(wL, wR);
  root.add(body);
  return { root, wings: [wL, wR], body, animKind: "flyer" };
}

function buildPegasus() {
  const root = new THREE.Group();
  const horse = buildHorse(MAT.horseWhite, MAT.gold, 1.05);
  root.add(horse.group);
  const wL = new THREE.Group();
  wL.position.set(-0.24, 0.96, 0.08);
  wL.add(m(GEO.box1, MAT.horseWhite, 1.08, 0.07, 0.56, -0.54, 0.16, -0.05, 0, 0.18, 0.28));
  wL.add(m(GEO.box1, MAT.gold, 0.86, 0.08, 0.1, -0.44, 0.2, 0.2, 0, 0.18, 0.28));
  const wR = new THREE.Group();
  wR.position.set(0.24, 0.96, 0.08);
  wR.add(m(GEO.box1, MAT.horseWhite, 1.08, 0.07, 0.56, 0.54, 0.16, -0.05, 0, -0.18, -0.28));
  wR.add(m(GEO.box1, MAT.gold, 0.86, 0.08, 0.1, 0.44, 0.2, 0.2, 0, -0.18, -0.28));
  root.add(wL, wR);
  return { root, wings: [wL, wR], legs: horse.legs, leftLeg: horse.legs[0], rightLeg: horse.legs[1], animKind: "pegasus" };
}

function buildCerberus() {
  const root = new THREE.Group();
  // Muscular obsidian hound body
  root.add(m(GEO.box1, MAT.obsidian, 0.62, 0.52, 1.08, 0, 0.64, 0));
  root.add(m(GEO.cyl8, MAT.bronze, 0.58, 0.14, 0.58, 0, 0.72, 0.45, Math.PI / 2, 0, 0)); // bronze collar
  root.add(m(GEO.box1, MAT.obsidian, 0.1, 0.1, 0.58, 0, 0.72, -0.72, 0.45, 0, 0)); // tail
  const legs = [];
  for (const [lx, lz] of [[-0.22, 0.36], [0.22, 0.36], [-0.22, -0.36], [0.22, -0.36]]) {
    const leg = m(GEO.box1, MAT.obsidian, 0.16, 0.48, 0.16, lx, 0.24, lz);
    root.add(leg);
    legs.push(leg);
  }
  // Three fierce snarling heads with ember eyes
  for (const [hx, hy, ry] of [[-0.26, 0.96, -0.28], [0, 1.06, 0], [0.26, 0.96, 0.28]]) {
    const hg = new THREE.Group();
    hg.position.set(hx, hy, 0.58);
    hg.rotation.y = ry;
    hg.add(m(GEO.box1, MAT.obsidian, 0.26, 0.24, 0.36, 0, 0, 0.1));
    hg.add(m(GEO.cone6, MAT.obsidian, 0.08, 0.16, 0.08, -0.09, 0.18, 0.02));
    hg.add(m(GEO.cone6, MAT.obsidian, 0.08, 0.16, 0.08, 0.09, 0.18, 0.02));
    hg.add(m(GEO.sphere8, MAT.ember, 0.07, 0.07, 0.07, -0.07, 0.04, 0.25));
    hg.add(m(GEO.sphere8, MAT.ember, 0.07, 0.07, 0.07, 0.07, 0.04, 0.25));
    root.add(hg);
  }
  return { root, legs, leftLeg: legs[0], rightLeg: legs[1], animKind: "quadruped" };
}

export function createUnitModel(unitId) {
  switch (unitId) {
    case "swordsman": return buildSwordsman();
    case "slinger": return buildSlinger();
    case "archer": return buildArcher();
    case "hoplite": return buildHoplite();
    case "horseman": return buildHorseman();
    case "chariot": return buildChariot();
    case "catapult": return buildCatapult();
    case "transport":
    case "bireme":
    case "light_ship":
    case "fire_ship":
    case "trireme":
    case "colony_ship":
      return buildShip(unitId);
    case "minotaur": return buildMinotaur();
    case "hydra": return buildHydra();
    case "harpy": return buildHarpy();
    case "pegasus": return buildPegasus();
    case "cerberus": return buildCerberus();
    default: return buildHoplite();
  }
}

export function animateUnitModel(rig, phase, moving = true) {
  if (!rig) return;
  const k = rig.animKind;
  if (k === "biped") {
    const s = moving ? Math.sin(phase) * 0.52 : 0;
    if (rig.leftLeg) rig.leftLeg.rotation.x = s;
    if (rig.rightLeg) rig.rightLeg.rotation.x = -s;
    if (rig.rightArmPivot) rig.rightArmPivot.rotation.x = s * 0.32;
  } else if (k === "quadruped" || k === "pegasus") {
    const s = moving ? Math.sin(phase * 1.15) * 0.45 : 0;
    if (rig.legs) {
      for (let i = 0; i < rig.legs.length; i++) {
        rig.legs[i].rotation.x = i % 2 === 0 ? s : -s;
      }
    }
    if (rig.wings) {
      const flap = Math.sin(phase * 0.9) * 0.38;
      rig.wings[0].rotation.z = flap;
      rig.wings[1].rotation.z = -flap;
    }
  } else if (k === "flyer") {
    const flap = Math.sin(phase * 1.4) * 0.48;
    if (rig.wings) {
      rig.wings[0].rotation.z = flap;
      rig.wings[1].rotation.z = -flap;
    }
    if (rig.body) rig.body.position.y = 0.65 + Math.sin(phase * 0.7) * 0.14;
  } else if (k === "hydra" && rig.heads) {
    for (let i = 0; i < rig.heads.length; i++) {
      rig.heads[i].rotation.x = 0.25 + Math.sin(phase * 0.8 + i * 1.1) * 0.18;
    }
  }
}

let cachedThumbnails = null;

/**
 * Pre-renders crisp 96x96 PNG thumbnails of all 18 3D unit models once via a temporary offscreen WebGLRenderer.
 */
export function getUnitThumbnails() {
  if (cachedThumbnails) return cachedThumbnails;
  cachedThumbnails = {};
  if (typeof document === "undefined") return cachedThumbnails;
  try {
    const size = 96;
    const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true });
    renderer.setSize(size, size);
    renderer.setClearColor(0x000000, 0);

    const scene = new THREE.Scene();
    const amb = new THREE.AmbientLight(0xffffff, 0.95);
    const key = new THREE.DirectionalLight(0xfff4df, 1.35);
    key.position.set(3, 5, 4);
    const rim = new THREE.DirectionalLight(0x88bbff, 0.45);
    rim.position.set(-4, 2, -3);
    scene.add(amb, key, rim);

    const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 40);
    const box = new THREE.Box3();
    const center = new THREE.Vector3();
    const dim = new THREE.Vector3();

    for (const id of ALL_UNIT_MODEL_IDS) {
      const rig = createUnitModel(id);
      rig.root.rotation.y = 0.58;
      scene.add(rig.root);
      box.setFromObject(rig.root);
      box.getCenter(center);
      box.getSize(dim);
      const maxDim = Math.max(dim.x, dim.y, dim.z, 1);
      const dist = maxDim * 2.15;
      camera.position.set(center.x + dist * 0.45, center.y + dist * 0.48, center.z + dist * 0.95);
      camera.lookAt(center);
      renderer.render(scene, camera);
      cachedThumbnails[id] = renderer.domElement.toDataURL("image/png");
      scene.remove(rig.root);
    }

    renderer.dispose();
  } catch (err) {
    console.warn("Unit thumbnail render skipped:", err?.message || err);
  }
  return cachedThumbnails;
}

export function getUnitThumbnail(unitId) {
  return getUnitThumbnails()[unitId] || null;
}

/**
 * Picks the most prominent unit ID from a movement's units map.
 */
export function pickDominantUnit(units = {}, isSea = false) {
  const priority = isSea
    ? ["colony_ship", "trireme", "hydra", "light_ship", "fire_ship", "bireme", "transport"]
    : ["catapult", "minotaur", "cerberus", "pegasus", "harpy", "chariot", "horseman", "hoplite", "archer", "slinger", "swordsman"];
  for (const id of priority) {
    if ((units[id] || 0) > 0) return id;
  }
  for (const [id, c] of Object.entries(units || {})) {
    if (c > 0) return id;
  }
  return isSea ? "bireme" : "hoplite";
}
