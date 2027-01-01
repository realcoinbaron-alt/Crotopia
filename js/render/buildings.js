import * as THREE from "three";
import { createUnitModel } from "./units.js";
import { buildBuildingAtLevel } from "./building-levels.js";
import { getBuildingEra } from "../game/data/buildings.js";
import { BUILDING_LOCATIONS, getIslandHeight } from "./island.js";
import { getActiveCity } from "../game/state.js";
import { roofAnchor } from "./roof-icons.js";

// Shared Greek architectural materials
const MAT = {
  marble: new THREE.MeshStandardMaterial({ color: 0xf4eee0, roughness: 0.78 }),
  marbleShade: new THREE.MeshStandardMaterial({ color: 0xe3d8c3, roughness: 0.84 }),
  stone: new THREE.MeshStandardMaterial({ color: 0xb7aa95, roughness: 0.92 }),
  terracotta: new THREE.MeshStandardMaterial({ color: 0xc25433, roughness: 0.82 }),
  terracottaDark: new THREE.MeshStandardMaterial({ color: 0x9c3f24, roughness: 0.86 }),
  wood: new THREE.MeshStandardMaterial({ color: 0x7c5433, roughness: 0.9 }),
  woodLight: new THREE.MeshStandardMaterial({ color: 0xa47449, roughness: 0.88 }),
  gold: new THREE.MeshStandardMaterial({ color: 0xe2b64d, roughness: 0.35, metalness: 0.65 }),
  crimson: new THREE.MeshStandardMaterial({ color: 0xa82626, roughness: 0.8 }),
  canvas: new THREE.MeshStandardMaterial({ color: 0xece3ce, roughness: 0.92 }),
  bronze: new THREE.MeshStandardMaterial({ color: 0xb5863c, roughness: 0.45, metalness: 0.55 }),
  scaffold: new THREE.MeshStandardMaterial({ color: 0x8e643a, roughness: 0.92 }),
};

function createPediment(width, height, depth, material = MAT.marble) {
  const shape = new THREE.Shape();
  shape.moveTo(-width / 2, 0);
  shape.lineTo(width / 2, 0);
  shape.lineTo(0, height);
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false });
  geo.translate(0, 0, -depth / 2);
  const mesh = new THREE.Mesh(geo, material);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

function createGableRoof(width, height, length, material = MAT.terracotta) {
  const shape = new THREE.Shape();
  shape.moveTo(-width / 2, 0);
  shape.lineTo(width / 2, 0);
  shape.lineTo(0, height);
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, { depth: length, bevelEnabled: false });
  geo.translate(0, 0, -length / 2);
  const mesh = new THREE.Mesh(geo, material);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

function addColumn(parent, x, y, z, height = 2.0, radius = 0.14) {
  const col = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.9, radius, height, 8), MAT.marble);
  col.position.set(x, y + height / 2, z);
  col.castShadow = true;
  col.receiveShadow = true;
  const cap = new THREE.Mesh(new THREE.BoxGeometry(radius * 2.5, 0.14, radius * 2.5), MAT.marbleShade);
  cap.position.set(x, y + height + 0.05, z);
  parent.add(col, cap);
}

function buildSenate(level) {
  const g = new THREE.Group();
  const scaleBonus = 1 + Math.min(level - 1, 8) * 0.035;

  // Stepped marble stylobate
  const step1 = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.35, 4.4), MAT.marbleShade);
  step1.position.y = 0.175;
  step1.receiveShadow = true;
  step1.castShadow = true;
  const step2 = new THREE.Mesh(new THREE.BoxGeometry(5.0, 0.3, 3.8), MAT.marble);
  step2.position.y = 0.5;
  step2.receiveShadow = true;
  g.add(step1, step2);

  // Main marble hall
  const hall = new THREE.Mesh(new THREE.BoxGeometry(3.8, 2.2, 2.6), MAT.marble);
  hall.position.set(0, 1.75, -0.2);
  hall.castShadow = true;
  hall.receiveShadow = true;
  g.add(hall);

  // Six Doric front columns
  for (let i = 0; i < 6; i++) {
    const cx = -2.1 + (i / 5) * 4.2;
    addColumn(g, cx, 0.65, 1.55, 2.15, 0.14);
  }

  // Entablature + terracotta gable roof + marble pediment
  const beam = new THREE.Mesh(new THREE.BoxGeometry(4.8, 0.28, 3.6), MAT.marbleShade);
  beam.position.set(0, 2.95, 0);
  beam.castShadow = true;
  g.add(beam);

  const roof = createGableRoof(5.1, 1.35, 3.9, MAT.terracotta);
  roof.position.set(0, 3.08, 0);
  g.add(roof);

  const ped = createPediment(4.7, 1.15, 0.16, MAT.marble);
  ped.position.set(0, 3.08, 1.92);
  g.add(ped);

  // Gilded Senate crest
  const emblem = new THREE.Mesh(new THREE.OctahedronGeometry(0.26, 0), MAT.gold);
  emblem.position.set(0, 3.6, 2.04);
  g.add(emblem);

  // Flanking bronze braziers
  for (const sx of [-2.4, 2.4]) {
    const stand = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.22, 0.7, 6), MAT.bronze);
    stand.position.set(sx, 0.65, 2.0);
    g.add(stand);
  }

  g.scale.setScalar(scaleBonus);
  return g;
}

function buildTemple(level) {
  const g = new THREE.Group();
  const scaleBonus = 1 + Math.min(level - 1, 8) * 0.03;

  const base1 = new THREE.Mesh(new THREE.BoxGeometry(4.6, 0.35, 5.4), MAT.marbleShade);
  base1.position.y = 0.175;
  base1.receiveShadow = true;
  const base2 = new THREE.Mesh(new THREE.BoxGeometry(4.0, 0.3, 4.8), MAT.marble);
  base2.position.y = 0.5;
  base2.receiveShadow = true;
  g.add(base1, base2);

  // Inner cella
  const cella = new THREE.Mesh(new THREE.BoxGeometry(2.3, 2.25, 3.1), MAT.marbleShade);
  cella.position.set(0, 1.78, 0);
  cella.castShadow = true;
  g.add(cella);

  // Perimeter colonnade (Parthenon-style)
  for (let i = 0; i < 4; i++) {
    const cx = -1.55 + (i / 3) * 3.1;
    addColumn(g, cx, 0.65, 2.0, 2.25, 0.13);
    addColumn(g, cx, 0.65, -2.0, 2.25, 0.13);
  }
  for (const cz of [-0.7, 0.7]) {
    addColumn(g, -1.55, 0.65, cz, 2.25, 0.13);
    addColumn(g, 1.55, 0.65, cz, 2.25, 0.13);
  }

  const roof = createGableRoof(4.3, 1.25, 4.9, MAT.terracotta);
  roof.position.set(0, 3.05, 0);
  g.add(roof);

  const ped = createPediment(3.9, 1.05, 0.18, MAT.marble);
  ped.position.set(0, 3.05, 2.42);
  g.add(ped);

  // Golden Olympian flame/statue accent
  const statue = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.85, 6), MAT.gold);
  statue.position.set(0, 1.2, 2.55);
  g.add(statue);

  g.scale.setScalar(scaleBonus);
  return g;
}

function buildTimberCamp(level) {
  const g = new THREE.Group();

  // Wooden lodge
  const lodge = new THREE.Mesh(new THREE.BoxGeometry(3.2, 1.65, 2.4), MAT.wood);
  lodge.position.set(-0.3, 0.825, -0.3);
  lodge.castShadow = true;
  lodge.receiveShadow = true;
  g.add(lodge);

  const roof = createGableRoof(3.7, 1.05, 2.8, MAT.terracottaDark);
  roof.position.set(-0.3, 1.65, -0.3);
  g.add(roof);

  // Stacked log piles
  const logGeo = new THREE.CylinderGeometry(0.16, 0.16, 2.1, 7);
  logGeo.rotateZ(Math.PI / 2);
  const pileOffsets = [
    [1.6, 0.18, 0.7], [1.6, 0.18, 1.05], [1.6, 0.18, 1.4],
    [1.6, 0.45, 0.88], [1.6, 0.45, 1.22],
    [1.6, 0.72, 1.05],
  ];
  for (const [lx, ly, lz] of pileOffsets) {
    const log = new THREE.Mesh(logGeo, MAT.woodLight);
    log.position.set(lx, ly, lz);
    log.castShadow = true;
    g.add(log);
  }

  // Chopping stump
  const stump = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.38, 0.55, 8), MAT.woodLight);
  stump.position.set(-1.7, 0.275, 1.3);
  stump.castShadow = true;
  g.add(stump);

  g.scale.setScalar(1 + Math.min(Math.max(0, level - 1), 8) * 0.035);
  if (level >= 2) {
    const awning = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.12, 1.4), MAT.terracotta);
    awning.position.set(1.5, 1.35, -0.4);
    awning.rotation.z = -0.2;
    g.add(awning);
  }

  return g;
}

function buildQuarry(level) {
  const g = new THREE.Group();

  // Carved terraced stone steps
  const tier1 = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.7, 3.4), MAT.stone);
  tier1.position.set(0, 0.35, -0.3);
  tier1.castShadow = true;
  tier1.receiveShadow = true;
  const tier2 = new THREE.Mesh(new THREE.BoxGeometry(3.4, 1.1, 2.0), MAT.marbleShade);
  tier2.position.set(-0.3, 1.2, -1.0);
  tier2.castShadow = true;
  g.add(tier1, tier2);

  // Wooden quarry crane
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.15, 3.4, 6), MAT.wood);
  mast.position.set(1.3, 1.7, 0.3);
  mast.castShadow = true;
  const boom = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.14, 0.14), MAT.woodLight);
  boom.position.set(0.45, 3.1, 0.3);
  boom.rotation.z = 0.25;
  boom.castShadow = true;
  const hangingBlock = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.65, 0.65), MAT.marble);
  hangingBlock.position.set(-0.45, 2.2, 0.3);
  hangingBlock.castShadow = true;
  g.add(mast, boom, hangingBlock);

  g.scale.setScalar(1 + Math.min(Math.max(0, level - 1), 8) * 0.03);
  // Cut marble slabs
  for (let i = 0; i < 2 + Math.min(level, 3); i++) {
    const slab = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.48, 0.65), MAT.marble);
    slab.position.set(-1.4 + i * 0.65, 0.24 + (i % 2) * 0.42, 1.55);
    slab.castShadow = true;
    g.add(slab);
  }

  return g;
}

function buildFarm(level) {
  const g = new THREE.Group();

  // Greek stone farmhouse
  const house = new THREE.Mesh(new THREE.BoxGeometry(3.3, 1.85, 2.5), MAT.marbleShade);
  house.position.set(-0.6, 0.925, -0.3);
  house.castShadow = true;
  house.receiveShadow = true;
  const roof = createGableRoof(3.7, 1.0, 2.8, MAT.terracotta);
  roof.position.set(-0.6, 1.85, -0.3);
  g.add(house, roof);

  // Cylindrical grain silo
  const silo = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 0.92, 2.4, 10), MAT.stone);
  silo.position.set(1.75, 1.2, -0.4);
  silo.castShadow = true;
  const siloCap = new THREE.Mesh(new THREE.ConeGeometry(0.98, 0.85, 10), MAT.terracottaDark);
  siloCap.position.set(1.75, 2.8, -0.4);
  siloCap.castShadow = true;
  g.add(silo, siloCap);

  // Haystacks
  const matHay = new THREE.MeshStandardMaterial({ color: 0xdfb751, roughness: 0.95 });
  for (const [hx, hz] of [[-1.6, 1.5], [-0.5, 1.75]]) {
    const hay = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.55, 0.75, 8), matHay);
    hay.position.set(hx, 0.375, hz);
    hay.castShadow = true;
    g.add(hay);
  }

  g.scale.setScalar(1 + Math.min(Math.max(0, level - 1), 8) * 0.035);
  if (level >= 2) {
    // Stone water well
    const well = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.48, 0.6, 8), MAT.stone);
    well.position.set(1.2, 0.3, 1.35);
    g.add(well);
  }

  return g;
}

function buildBarracks(level) {
  const g = new THREE.Group();

  // Stone foundation platform (always visible even at level 0)
  const pad = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.28, 3.8), MAT.stone);
  pad.position.y = 0.14;
  pad.receiveShadow = true;
  g.add(pad);

  if (level === 0) {
    // Level 0: Military encampment / construction site ready to be built
    const tent = new THREE.Mesh(new THREE.ConeGeometry(1.15, 1.65, 4), MAT.canvas);
    tent.rotation.y = Math.PI / 4;
    tent.position.set(-0.7, 1.05, -0.3);
    tent.castShadow = true;
    g.add(tent);

    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 2.3, 6), MAT.wood);
    pole.position.set(1.3, 1.15, 0.5);
    const flag = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.48, 0.05), MAT.crimson);
    flag.position.set(1.72, 1.95, 0.5);
    g.add(pole, flag);

    // Shield rack
    for (let i = 0; i < 3; i++) {
      const shield = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.07, 10), MAT.bronze);
      shield.rotation.x = Math.PI / 2;
      shield.position.set(-1.3 + i * 0.6, 0.55, 1.35);
      g.add(shield);
    }
    return g;
  }

  // Level 1+: Fortified Greek Barracks
  const hall = new THREE.Mesh(new THREE.BoxGeometry(3.6, 1.9, 2.2), MAT.marbleShade);
  hall.position.set(0, 1.2, -0.5);
  hall.castShadow = true;
  hall.receiveShadow = true;
  const roof = createGableRoof(4.0, 1.0, 2.5, MAT.terracotta);
  roof.position.set(0, 2.15, -0.5);
  g.add(hall, roof);

  // Courtyard parapet walls & corner towers
  for (const sx of [-1.85, 1.85]) {
    const tower = new THREE.Mesh(new THREE.BoxGeometry(0.85, 2.5, 0.85), MAT.stone);
    tower.position.set(sx, 1.35, 1.3);
    tower.castShadow = true;
    const banner = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.9, 0.06), MAT.crimson);
    banner.position.set(sx, 1.8, 1.76);
    g.add(tower, banner);
  }

  g.scale.setScalar(1 + Math.min(Math.max(0, level - 1), 8) * 0.035);
  // Bronze hoplite shields mounted on facade
  for (const sx of [-0.9, 0, 0.9]) {
    const shield = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.08, 12), MAT.bronze);
    shield.rotation.x = Math.PI / 2;
    shield.position.set(sx, 1.45, 0.65);
    g.add(shield);
  }

  return g;
}

function buildHarbor(level) {
  const g = new THREE.Group();

  // Stone quay extending out into the cove
  const quay = new THREE.Mesh(new THREE.BoxGeometry(5.2, 0.75, 2.4), MAT.stone);
  quay.position.set(0, 0.35, 0);
  quay.castShadow = true;
  quay.receiveShadow = true;
  g.add(quay);

  // Wooden pier extending further over the water
  const pier = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.24, 4.4), MAT.woodLight);
  pier.position.set(-1.1, 0.58, 3.0);
  pier.castShadow = true;
  pier.receiveShadow = true;
  g.add(pier);

  for (const pz of [1.8, 3.3, 4.8]) {
    for (const px of [-1.9, -0.3]) {
      const piling = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.12, 1.3, 6), MAT.wood);
      piling.position.set(px, 0.0, pz);
      g.add(piling);
    }
  }

  // Harbor boathouse / trade warehouse
  const warehouse = new THREE.Mesh(new THREE.BoxGeometry(2.8, 1.55, 1.8), MAT.marbleShade);
  warehouse.position.set(1.0, 1.45, -0.2);
  warehouse.castShadow = true;
  const roof = createGableRoof(3.2, 0.85, 2.1, MAT.terracotta);
  roof.position.set(1.0, 2.22, -0.2);
  g.add(warehouse, roof);

  // Moored Greek galley / merchant boat (gently animated in update)
  const boat = new THREE.Group();
  boat.name = "harborBoat";
  const hull = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.45, 2.9), MAT.wood);
  hull.position.y = 0.2;
  hull.castShadow = true;
  const prow = new THREE.Mesh(new THREE.ConeGeometry(0.55, 1.0, 4), MAT.wood);
  prow.rotation.x = Math.PI / 2;
  prow.position.set(0, 0.28, 1.85);
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 2.1, 6), MAT.woodLight);
  mast.position.set(0, 1.25, 0.1);
  const sail = new THREE.Mesh(new THREE.BoxGeometry(1.45, 1.05, 0.06), MAT.canvas);
  sail.position.set(0, 1.45, 0.18);
  const stripe = new THREE.Mesh(new THREE.BoxGeometry(1.46, 0.22, 0.08), MAT.crimson);
  stripe.position.set(0, 1.45, 0.18);
  boat.add(hull, prow, mast, sail, stripe);
  boat.position.set(1.35, 0.05, 3.2);
  boat.rotation.y = 0.25;
  g.add(boat);

  g.scale.setScalar(1 + Math.min(Math.max(0, level - 1), 8) * 0.03);
  if (level >= 2) {
    // Small marble lighthouse beacon on pier tip
    const beacon = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.36, 1.4, 8), MAT.marble);
    beacon.position.set(-1.1, 1.35, 4.9);
    const flame = new THREE.Mesh(new THREE.OctahedronGeometry(0.22, 0), MAT.gold);
    flame.position.set(-1.1, 2.2, 4.9);
    g.add(beacon, flame);
  }

  return g;
}



function createPlotSignSprite(label) {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 72;
  const ctx = canvas.getContext("2d");
  // Navy & gold Greek plaque
  ctx.fillStyle = "rgba(16, 35, 58, 0.9)";
  ctx.strokeStyle = "#d4a64a";
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.roundRect(6, 6, 244, 60, 16);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = "#f8f2e4";
  ctx.font = "bold 24px -apple-system, BlinkMacSystemFont, Segoe UI, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(label, 128, 37);

  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(3.4, 0.95, 1);
  return sprite;
}

function buildFoundation(w = 3.6, d = 3.0, label = "Build Site") {
  const g = new THREE.Group();
  // Surveyed stone curb & inner gravel plot
  const curb = new THREE.Mesh(new THREE.BoxGeometry(w, 0.16, d), MAT.marbleShade);
  curb.position.y = 0.08;
  curb.receiveShadow = true;
  const inner = new THREE.Mesh(new THREE.BoxGeometry(w - 0.36, 0.19, d - 0.36), MAT.stone);
  inner.position.y = 0.095;
  inner.receiveShadow = true;
  g.add(curb, inner);

  // Corner surveyor posts + rope rails
  const corners = [
    [-w * 0.44, -d * 0.44],
    [w * 0.44, -d * 0.44],
    [w * 0.44, d * 0.44],
    [-w * 0.44, d * 0.44],
  ];
  for (const [sx, sz] of corners) {
    const stake = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 0.85, 6), MAT.wood);
    stake.position.set(sx, 0.45, sz);
    stake.castShadow = true;
    g.add(stake);
  }
  const railW = new THREE.Mesh(new THREE.BoxGeometry(w * 0.88, 0.05, 0.05), MAT.gold);
  railW.position.set(0, 0.68, d * 0.44);
  const railBack = railW.clone();
  railBack.position.z = -d * 0.44;
  g.add(railW, railBack);

  // Wooden signpost + readable plaque showing what can be built here
  const signPost = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 1.4, 6), MAT.wood);
  signPost.position.set(0, 0.72, 0);
  g.add(signPost);

  const sprite = createPlotSignSprite(label);
  sprite.position.set(0, 1.95, 0);
  g.add(sprite);

  return g;
}


function buildWarehouse(level) {
  if (level === 0) return buildFoundation(3.8, 3.0, "🏺 Warehouse");
  const g = new THREE.Group();
  const scale = 1 + Math.min(level - 1, 6) * 0.04;
  const body = new THREE.Mesh(new THREE.BoxGeometry(3.6, 1.85, 2.8), MAT.marbleShade);
  body.position.y = 0.925;
  body.castShadow = true;
  body.receiveShadow = true;
  const roof = createGableRoof(4.0, 0.95, 3.1, MAT.terracottaDark);
  roof.position.y = 1.85;
  g.add(body, roof);
  // Amphora jars outside
  for (let i = 0; i < Math.min(4, 1 + level); i++) {
    const jar = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.22, 0.55, 7), MAT.terracotta);
    jar.position.set(-1.3 + i * 0.55, 0.28, 1.65);
    g.add(jar);
  }
  g.scale.setScalar(scale);
  return g;
}

function buildAcademy(level) {
  if (level === 0) return buildFoundation(4.0, 3.4, "📜 Academy");
  const g = new THREE.Group();
  const scale = 1 + Math.min(level - 1, 6) * 0.035;
  const base = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.35, 3.6), MAT.marbleShade);
  base.position.y = 0.175;
  const rotunda = new THREE.Mesh(new THREE.CylinderGeometry(1.55, 1.65, 2.1, 12), MAT.marble);
  rotunda.position.y = 1.4;
  rotunda.castShadow = true;
  const dome = new THREE.Mesh(new THREE.SphereGeometry(1.6, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.5), MAT.terracotta);
  dome.position.y = 2.42;
  dome.castShadow = true;
  g.add(base, rotunda, dome);
  for (let i = 0; i < 6; i++) {
    const ang = (i / 6) * Math.PI * 2;
    addColumn(g, Math.cos(ang) * 1.75, 0.35, Math.sin(ang) * 1.75, 2.0, 0.1);
  }
  if (level >= 3) {
    const finial = new THREE.Mesh(new THREE.OctahedronGeometry(0.28, 0), MAT.gold);
    finial.position.y = 4.15;
    g.add(finial);
  }
  g.scale.setScalar(scale);
  return g;
}

function buildMarketplace(level) {
  if (level === 0) return buildFoundation(4.2, 3.4, "⚖️ Market");
  const g = new THREE.Group();
  const plaza = new THREE.Mesh(new THREE.BoxGeometry(4.6, 0.22, 3.8), MAT.marbleShade);
  plaza.position.y = 0.11;
  plaza.receiveShadow = true;
  g.add(plaza);
  const stallMats = [MAT.crimson, MAT.terracotta, MAT.canvas];
  const stalls = [[-1.3, -0.9], [1.3, -0.9], [-1.3, 0.9], [1.3, 0.9]];
  const count = Math.min(4, 1 + level);
  for (let i = 0; i < count; i++) {
    const [sx, sz] = stalls[i];
    const table = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.65, 0.9), MAT.woodLight);
    table.position.set(sx, 0.5, sz);
    table.castShadow = true;
    const canopy = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.12, 1.1), stallMats[i % stallMats.length]);
    canopy.position.set(sx, 1.38, sz);
    canopy.rotation.x = 0.12;
    canopy.castShadow = true;
    g.add(table, canopy);
  }
  return g;
}

function buildWall(level) {
  if (level === 0) return buildFoundation(5.2, 1.3, "🧱 City Wall");
  const g = new THREE.Group();
  const h = 1.45 + Math.min(level, 10) * 0.16;
  const wall = new THREE.Mesh(new THREE.BoxGeometry(6.8, h, 0.85), MAT.stone);
  wall.position.y = h / 2;
  wall.castShadow = true;
  wall.receiveShadow = true;
  g.add(wall);
  // Gatehouse arch & crenellations
  const gate = new THREE.Mesh(new THREE.BoxGeometry(1.5, Math.min(h * 0.72, 1.7), 0.95), MAT.wood);
  gate.position.y = Math.min(h * 0.36, 0.85);
  g.add(gate);
  for (let i = -3; i <= 3; i++) {
    const merlon = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.38, 0.9), MAT.marbleShade);
    merlon.position.set(i * 1.0, h + 0.18, 0);
    g.add(merlon);
  }
  return g;
}

function buildCave(level) {
  if (level === 0) return buildFoundation(3.0, 2.6, "🕳️ Cave");
  const g = new THREE.Group();
  const mound = new THREE.Mesh(new THREE.DodecahedronGeometry(1.85, 0), MAT.stone);
  mound.scale.set(1.25, 0.88, 1.05);
  mound.position.set(0, 1.0, -0.2);
  mound.castShadow = true;
  const entrance = new THREE.Mesh(
    new THREE.BoxGeometry(1.15, 1.35, 0.6),
    new THREE.MeshStandardMaterial({ color: 0x1e1a18, roughness: 1 })
  );
  entrance.position.set(0, 0.68, 1.25);
  const lintel = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.3, 0.75), MAT.marbleShade);
  lintel.position.set(0, 1.45, 1.3);
  g.add(mound, entrance, lintel);
  if (level >= 2) {
    const chest = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.38, 0.38), MAT.gold);
    chest.position.set(1.15, 0.22, 1.35);
    g.add(chest);
  }
  return g;
}

function buildTower(level) {
  if (level === 0) return buildFoundation(2.8, 2.8, "🗼 Tower");
  const g = new THREE.Group();
  const h = 3.2 + Math.min(level, 5) * 0.55;
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(1.05, 1.32, h, 8), MAT.stone);
  shaft.position.y = h / 2;
  shaft.castShadow = true;
  shaft.receiveShadow = true;
  const top = new THREE.Mesh(new THREE.CylinderGeometry(1.38, 1.15, 0.65, 8), MAT.marbleShade);
  top.position.y = h + 0.25;
  const roof = new THREE.Mesh(new THREE.ConeGeometry(1.42, 1.15, 8), MAT.terracotta);
  roof.position.y = h + 1.1;
  roof.castShadow = true;
  g.add(shaft, top, roof);
  return g;
}

const BUILDERS = {
  senate: buildSenate,
  temple: buildTemple,
  timber: buildTimberCamp,
  quarry: buildQuarry,
  farm: buildFarm,
  barracks: buildBarracks,
  harbor: buildHarbor,
  warehouse: buildWarehouse,
  academy: buildAcademy,
  marketplace: buildMarketplace,
  wall: buildWall,
  cave: buildCave,
  tower: buildTower,
};


function createFleetShipMesh(kind) {
  const ship = new THREE.Group();
  const isHeavy = kind === "trireme" || kind === "colony_ship";
  const hullLen = isHeavy ? 3.2 : 2.3;
  const hullW = isHeavy ? 1.05 : 0.8;
  const hull = new THREE.Mesh(new THREE.BoxGeometry(hullW, 0.38, hullLen), MAT.wood);
  hull.position.y = 0.16;
  hull.castShadow = true;
  const prow = new THREE.Mesh(new THREE.ConeGeometry(hullW * 0.5, 0.85, 4), kind === "fire_ship" ? MAT.terracotta : MAT.bronze);
  prow.rotation.x = Math.PI / 2;
  prow.position.set(0, 0.22, hullLen * 0.5 + 0.35);
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, isHeavy ? 2.2 : 1.7, 6), MAT.woodLight);
  mast.position.set(0, isHeavy ? 1.2 : 0.95, 0);
  const sailColor = kind === "colony_ship" ? MAT.gold : kind === "bireme" ? MAT.canvas : kind === "fire_ship" ? MAT.crimson : MAT.canvas;
  const sail = new THREE.Mesh(new THREE.BoxGeometry(isHeavy ? 1.55 : 1.15, isHeavy ? 1.05 : 0.8, 0.05), sailColor);
  sail.position.set(0, isHeavy ? 1.4 : 1.1, 0.1);
  ship.add(hull, prow, mast, sail);
  return ship;
}

function createScaffolding() {
  const g = new THREE.Group();
  const postGeo = new THREE.CylinderGeometry(0.06, 0.06, 3.2, 5);
  for (const [x, z] of [[-2.3, -1.9], [2.3, -1.9], [-2.3, 1.9], [2.3, 1.9]]) {
    const post = new THREE.Mesh(postGeo, MAT.scaffold);
    post.position.set(x, 1.6, z);
    g.add(post);
  }
  const plank = new THREE.Mesh(new THREE.BoxGeometry(4.8, 0.1, 0.45), MAT.woodLight);
  plank.position.set(0, 2.1, 1.9);
  g.add(plank);
  return g;
}

/**
 * Manages all 3D building meshes, raycast hit targets, selection ring, and level sync.
 */
export function createBuildingsManager(scene, { onEraChange } = {}) {
  const root = new THREE.Group();
  root.name = "buildings";
  scene.add(root);

  const slots = {};
  const buildingRoofIcons = [];
  const interactiveMeshes = [];
  const fleetGroup = new THREE.Group();
  fleetGroup.name = "harborFleet";
  scene.add(fleetGroup);
  let lastFleetSig = "";

  // Ground selection highlight ring
  const ringGeo = new THREE.RingGeometry(2.7, 3.25, 32);
  ringGeo.rotateX(-Math.PI / 2);
  const ringMat = new THREE.MeshBasicMaterial({
    color: 0xf4cb66,
    transparent: true,
    opacity: 0.85,
    side: THREE.DoubleSide,
  });
  const selectionRing = new THREE.Mesh(ringGeo, ringMat);
  selectionRing.visible = false;
  scene.add(selectionRing);

  // Upgrade dust puffs & era-change fanfare FX
  const fxGroup = new THREE.Group();
  scene.add(fxGroup);
  const activeFx = [];
  const dustGeo = new THREE.SphereGeometry(0.45, 7, 6);
  const sparkGeo = new THREE.OctahedronGeometry(0.22, 0);
  const beamGeo = new THREE.CylinderGeometry(1.3, 2.2, 8.5, 16, 1, true);
  const fanRingGeo = new THREE.RingGeometry(1.4, 2.1, 24);
  fanRingGeo.rotateX(-Math.PI / 2);

  function spawnUpgradeFx(pos, isEraChange) {
    const born = performance.now();
    for (let i = 0; i < 8; i++) {
      const ang = (i / 8) * Math.PI * 2 + Math.random() * 0.3;
      const mat = new THREE.MeshBasicMaterial({ color: isEraChange ? 0xffe494 : 0xe8dcc4, transparent: true, opacity: 0.85 });
      const p = new THREE.Mesh(dustGeo, mat);
      p.position.set(pos.x + Math.cos(ang) * 1.4, pos.y + 0.5, pos.z + Math.sin(ang) * 1.4);
      fxGroup.add(p);
      activeFx.push({ kind: "dust", mesh: p, born, dur: 900, vx: Math.cos(ang) * 2.1, vy: 1.4 + Math.random() * 0.9, vz: Math.sin(ang) * 2.1 });
    }
    if (isEraChange) {
      const ringMatF = new THREE.MeshBasicMaterial({ color: 0xffd54f, transparent: true, opacity: 0.95, side: THREE.DoubleSide });
      const rMesh = new THREE.Mesh(fanRingGeo, ringMatF);
      rMesh.position.set(pos.x, pos.y + 0.25, pos.z);
      fxGroup.add(rMesh);
      activeFx.push({ kind: "ring", mesh: rMesh, born, dur: 1650 });
      const beamMat = new THREE.MeshBasicMaterial({ color: 0xffe27a, transparent: true, opacity: 0.48, side: THREE.DoubleSide, depthWrite: false });
      const beam = new THREE.Mesh(beamGeo, beamMat);
      beam.position.set(pos.x, pos.y + 4.2, pos.z);
      fxGroup.add(beam);
      activeFx.push({ kind: "beam", mesh: beam, born, dur: 1650 });
      for (let i = 0; i < 10; i++) {
        const ang = (i / 10) * Math.PI * 2;
        const sm = new THREE.MeshBasicMaterial({ color: 0xfff08a, transparent: true, opacity: 1 });
        const sp = new THREE.Mesh(sparkGeo, sm);
        sp.position.set(pos.x + Math.cos(ang) * 1.6, pos.y + 1.0, pos.z + Math.sin(ang) * 1.6);
        fxGroup.add(sp);
        activeFx.push({ kind: "spark", mesh: sp, born, dur: 1500, vx: Math.cos(ang) * 1.4, vy: 3.2 + Math.random() * 1.5, vz: Math.sin(ang) * 1.4 });
      }
    }
  }

  function rebuildSlot(id, level, isUpgrading) {
    let slot = slots[id];
    const loc = BUILDING_LOCATIONS[id];
    const y = loc.waterLevel ? 0.05 : getIslandHeight(loc.x, loc.z) - 0.06;

    if (!slot) {
      const container = new THREE.Group();
      container.position.set(loc.x, y, loc.z);
      container.rotation.y = loc.rotY;
      container.userData.buildingId = id;
      root.add(container);

      // Generous invisible tap hitbox for mobile fingers
      const hitMesh = new THREE.Mesh(
        new THREE.BoxGeometry(5.8, 4.5, 5.4),
        new THREE.MeshBasicMaterial({ visible: false })
      );
      hitMesh.position.y = 2.0;
      hitMesh.userData.buildingId = id;
      container.add(hitMesh);
      interactiveMeshes.push(hitMesh);

      slot = { id, container, meshGroup: null, scaffold: null, level: -1, isUpgrading: false };
      slots[id] = slot;
    }

    if (slot.level !== level) {
      const prevLevel = slot.level;
      if (slot.meshGroup) slot.container.remove(slot.meshGroup);
      const built = level <= 0 ? BUILDERS[id](0) : buildBuildingAtLevel(id, level);
      built.traverse((obj) => {
        if (obj.isMesh) obj.userData.buildingId = id;
      });
      slot.container.add(built);
      slot.meshGroup = built;
      slot.level = level;
      if (prevLevel >= 0 && level > prevLevel) {
        const prevEra = getBuildingEra(prevLevel).era;
        const nextEra = getBuildingEra(level);
        const isEraChange = nextEra.era > prevEra;
        spawnUpgradeFx(slot.container.position, isEraChange);
        slot.popAt = performance.now();
        if (isEraChange) onEraChange?.({ id, level, era: nextEra });
      }
    }

    if (slot.isUpgrading !== isUpgrading) {
      if (slot.scaffold) {
        slot.container.remove(slot.scaffold);
        slot.scaffold = null;
      }
      if (isUpgrading) {
        slot.scaffold = createScaffolding();
        slot.scaffold.traverse((obj) => { obj.userData.roofScaffold = true; });
        slot.container.add(slot.scaffold);
      }
      slot.isUpgrading = isUpgrading;
    }

    if (!slot.roof || slot.roof.level !== level || slot.roof.upgrading !== isUpgrading) {
      if (!slot.roof) {
        slot.roof = { id, icon: id, kind: "building", container: slot.container, position: new THREE.Vector3() };
        buildingRoofIcons.push(slot.roof);
      }
      roofAnchor(slot.container, [slot.meshGroup, slot.scaffold], slot.roof.position);
      slot.roof.position.y += 0.2;
      slot.roof.empty = level === 0;
      slot.roof.level = level;
      slot.roof.upgrading = isUpgrading;
    }
  }

  function syncFleet(city) {
    const navalOrder = ["colony_ship", "trireme", "hydra", "light_ship", "fire_ship", "bireme", "transport"];
    const ships = [];
    for (const kind of navalOrder) {
      const c = city.units?.[kind] || 0;
      for (let i = 0; i < c && ships.length < 6; i++) ships.push(kind);
    }
    const sig = ships.join(",");
    if (sig === lastFleetSig) return;
    lastFleetSig = sig;
    while (fleetGroup.children.length > 0) fleetGroup.remove(fleetGroup.children[0]);
    const spots = [
      [-1.8, 25.0, 0.2], [5.8, 24.4, -0.35], [2.4, 26.8, 0.05],
      [-5.2, 23.8, 0.45], [8.5, 22.8, -0.5], [0.2, 28.2, -0.15],
    ];
    ships.forEach((kind, i) => {
      const rig = createUnitModel(kind);
      const mesh = rig.root;
      mesh.scale.setScalar(kind === "hydra" ? 1.55 : 1.35);
      const [sx, sz, rot] = spots[i];
      mesh.position.set(sx, 0.06, sz);
      mesh.rotation.y = rot;
      mesh.userData.phase = i * 1.1;
      fleetGroup.add(mesh);
    });
  }

  function sync(state) {
    const city = getActiveCity(state);
    const upgradingIds = new Set((city.buildQueue || []).map((q) => q.buildingId));
    for (const id of Object.keys(BUILDING_LOCATIONS)) {
      const lvl = city.buildings[id]?.level ?? 0;
      rebuildSlot(id, lvl, upgradingIds.has(id));
    }
    syncFleet(city);
  }

  function setSelected(buildingId) {
    if (!buildingId || !slots[buildingId]) {
      selectionRing.visible = false;
      return;
    }
    const pos = slots[buildingId].container.position;
    selectionRing.position.set(pos.x, pos.y + 0.14, pos.z);
    selectionRing.visible = true;
  }

  function update(elapsedSec) {
    // Gentle harbor boat bobbing
    const harbor = slots.harbor?.meshGroup;
    if (harbor) {
      const boat = harbor.getObjectByName("harborBoat");
      if (boat) {
        boat.position.y = 0.06 + Math.sin(elapsedSec * 1.18) * 0.14;
        boat.rotation.z = Math.sin(elapsedSec * 0.95) * 0.07;
        boat.rotation.x = Math.cos(elapsedSec * 1.1) * 0.04;
      }
    }
    for (const ship of fleetGroup.children) {
      const ph = ship.userData.phase || 0;
      ship.position.y = 0.06 + Math.sin(elapsedSec * 1.18 + ph) * 0.14;
      ship.rotation.z = Math.sin(elapsedSec * 0.95 + ph) * 0.07;
      ship.rotation.x = Math.cos(elapsedSec * 1.05 + ph) * 0.05;
    }
    const nowMs = performance.now();
    for (const slot of Object.values(slots)) {
      if (slot.popAt && slot.meshGroup) {
        const p = (nowMs - slot.popAt) / 420;
        if (p >= 1) { slot.meshGroup.scale.setScalar(1); slot.popAt = 0; }
        else { const sc = 0.88 + Math.sin(p * Math.PI) * 0.16 + p * 0.12; slot.meshGroup.scale.setScalar(Math.min(1.06, sc)); }
      }
    }
    for (let i = activeFx.length - 1; i >= 0; i--) {
      const fx = activeFx[i];
      const t = (nowMs - fx.born) / fx.dur;
      if (t >= 1) { fxGroup.remove(fx.mesh); fx.mesh.material.dispose(); activeFx.splice(i, 1); continue; }
      if (fx.kind === "dust") {
        fx.mesh.position.x += fx.vx * 0.016;
        fx.mesh.position.y += fx.vy * 0.016;
        fx.mesh.position.z += fx.vz * 0.016;
        fx.mesh.scale.setScalar(1 + t * 1.4);
        fx.mesh.material.opacity = 0.85 * (1 - t);
      } else if (fx.kind === "ring") {
        fx.mesh.scale.setScalar(1 + t * 2.8);
        fx.mesh.material.opacity = 0.95 * (1 - t);
      } else if (fx.kind === "beam") {
        fx.mesh.scale.set(1 + t * 0.5, 1, 1 + t * 0.5);
        fx.mesh.material.opacity = 0.48 * (1 - t);
      } else if (fx.kind === "spark") {
        fx.mesh.position.x += fx.vx * 0.016;
        fx.mesh.position.y += fx.vy * 0.016;
        fx.mesh.position.z += fx.vz * 0.016;
        fx.mesh.rotation.y += 0.15;
        fx.mesh.material.opacity = 1 - t;
      }
    }
    if (selectionRing.visible) {
      const s = 1 + Math.sin(elapsedSec * 4.0) * 0.045;
      selectionRing.scale.set(s, 1, s);
    }
  }

  return {
    sync,
    setSelected,
    update,
    getInteractiveMeshes: () => interactiveMeshes,
    getRoofIcons: () => buildingRoofIcons,
    getBuildingPosition: (id) => slots[id]?.container.position ?? null,
  };
}
