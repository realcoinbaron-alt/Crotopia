import * as THREE from "three";
import { BUILDING_LOCATIONS, getIslandHeight } from "./island.js";
import { getTotalArmyCount } from "../game/production.js";
import { createUnitModel, animateUnitModel } from "./units.js";
import { getActiveCity } from "../game/state.js";

const MAT = {
  skin: new THREE.MeshStandardMaterial({ color: 0xe6b892, roughness: 0.85 }),
  tunicWhite: new THREE.MeshStandardMaterial({ color: 0xefe9da, roughness: 0.9 }),
  tunicBlue: new THREE.MeshStandardMaterial({ color: 0x3b6e9c, roughness: 0.9 }),
  tunicBrown: new THREE.MeshStandardMaterial({ color: 0x875f3b, roughness: 0.9 }),
  tunicGreen: new THREE.MeshStandardMaterial({ color: 0x4b7744, roughness: 0.9 }),
  bronze: new THREE.MeshStandardMaterial({ color: 0xc9963e, roughness: 0.38, metalness: 0.65 }),
  crestRed: new THREE.MeshStandardMaterial({ color: 0xb82222, roughness: 0.75 }),
  wood: new THREE.MeshStandardMaterial({ color: 0x6f4b2c, roughness: 0.9 }),
  iron: new THREE.MeshStandardMaterial({ color: 0x848b94, roughness: 0.45, metalness: 0.65 }),
  straw: new THREE.MeshStandardMaterial({ color: 0xe0be62, roughness: 0.95 }),
};

function createBasePerson(tunicMat) {
  const root = new THREE.Group();

  const leftLeg = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.45, 0.14), MAT.skin);
  leftLeg.position.set(-0.1, 0.225, 0);
  const rightLeg = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.45, 0.14), MAT.skin);
  rightLeg.position.set(0.1, 0.225, 0);

  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.24, 0.56, 7), tunicMat);
  torso.position.y = 0.68;
  torso.castShadow = true;

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 8), MAT.skin);
  head.position.y = 1.1;
  head.castShadow = true;

  const leftArmPivot = new THREE.Group();
  leftArmPivot.position.set(-0.24, 0.88, 0);
  const leftArm = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.4, 0.11), MAT.skin);
  leftArm.position.y = -0.18;
  leftArmPivot.add(leftArm);

  const rightArmPivot = new THREE.Group();
  rightArmPivot.position.set(0.24, 0.88, 0);
  const rightArm = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.4, 0.11), MAT.skin);
  rightArm.position.y = -0.18;
  rightArmPivot.add(rightArm);

  root.add(leftLeg, rightLeg, torso, head, leftArmPivot, rightArmPivot);
  return { root, leftLeg, rightLeg, leftArmPivot, rightArmPivot, head };
}

/**
 * Hoplite soldier with bronze Corinthian helmet + crimson crest, round shield, and spear.
 */
function createSoldierMesh() {
  const p = createBasePerson(MAT.tunicWhite);

  // Bronze breastplate band
  const cuirass = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.21, 0.34, 7), MAT.bronze);
  cuirass.position.y = 0.76;
  p.root.add(cuirass);

  // Corinthian Greek helmet
  const helm = new THREE.Mesh(new THREE.SphereGeometry(0.185, 8, 8), MAT.bronze);
  helm.position.y = 1.13;
  p.root.add(helm);

  // Iconic crimson helmet crest
  const crest = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.22, 0.42), MAT.crestRed);
  crest.position.set(0, 1.32, -0.02);
  p.root.add(crest);

  // Round bronze Hoplite shield on left arm
  const shield = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.06, 12), MAT.bronze);
  shield.rotation.z = Math.PI / 2;
  shield.position.set(-0.08, -0.18, 0.06);
  p.leftArmPivot.add(shield);

  // Long Greek spear in right hand
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 1.65, 5), MAT.wood);
  shaft.position.set(0.02, 0.18, 0.1);
  const tip = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.2, 5), MAT.iron);
  tip.position.set(0.02, 1.05, 0.1);
  p.rightArmPivot.add(shaft, tip);

  return p;
}

function createFarmerMesh() {
  const p = createBasePerson(MAT.tunicGreen);
  // Wide straw sun hat
  const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.34, 0.05, 10), MAT.straw);
  brim.position.y = 1.24;
  const crown = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.18, 8), MAT.straw);
  crown.position.y = 1.34;
  p.root.add(brim, crown);

  // Wooden hoe
  const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 1.15, 5), MAT.wood);
  handle.position.set(0, -0.2, 0.22);
  handle.rotation.x = 0.6;
  const blade = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.08, 0.12), MAT.iron);
  blade.position.set(0, -0.62, 0.56);
  p.rightArmPivot.add(handle, blade);
  return p;
}

function createWoodchopperMesh() {
  const p = createBasePerson(MAT.tunicBrown);
  // Axe
  const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.9, 5), MAT.wood);
  handle.position.set(0, -0.15, 0.22);
  handle.rotation.x = 0.7;
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.24, 0.22), MAT.iron);
  head.position.set(0, -0.38, 0.55);
  p.rightArmPivot.add(handle, head);
  return p;
}

function createMinerMesh() {
  const p = createBasePerson(MAT.tunicBlue);
  // Pickaxe
  const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.95, 5), MAT.wood);
  handle.position.set(0, -0.15, 0.24);
  handle.rotation.x = 0.65;
  const pick = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.07, 0.08), MAT.iron);
  pick.position.set(0, -0.4, 0.56);
  p.rightArmPivot.add(handle, pick);
  return p;
}

/**
 * Manages patrolling soldiers and working island NPCs (farmer, woodchopper, miner).
 */
export function createNPCsManager(scene) {
  const root = new THREE.Group();
  root.name = "npcs";
  scene.add(root);

  const soldiers = [];
  const workers = [];

  function pickPatrolTarget() {
    // Keep patrols on dry, gentle town terrain
    for (let tries = 0; tries < 15; tries++) {
      const x = (Math.random() - 0.5) * 26;
      const z = (Math.random() - 0.5) * 24 + 1;
      const y = getIslandHeight(x, z);
      if (y > 1.3 && y < 4.5) return { x, z };
    }
    return { x: 0, z: 2 };
  }

  let lastPatrolSig = "";
  const PATROL_ORDER = ["hoplite", "swordsman", "archer", "slinger", "horseman", "chariot", "catapult", "minotaur", "pegasus", "harpy", "cerberus"];

  function spawnSoldier(startX, startZ, unitId = "hoplite") {
    const rig = createUnitModel(unitId);
    const y = getIslandHeight(startX, startZ);
    rig.root.position.set(startX, y, startZ);
    if (unitId === "catapult" || unitId === "chariot") rig.root.scale.setScalar(0.88);
    root.add(rig.root);
    soldiers.push({
      unitId,
      rig,
      x: startX,
      z: startZ,
      target: pickPatrolTarget(),
      speed: (unitId === "horseman" || unitId === "chariot" || unitId === "pegasus") ? 2.4 : unitId === "catapult" ? 0.9 : (1.45 + Math.random() * 0.5),
      waitTimer: Math.random() * 1.5,
      phase: Math.random() * Math.PI * 2,
    });
  }

  // Spawn initial town guard soldiers
  spawnSoldier(-2.5, 2.5, "hoplite");
  spawnSoldier(3.5, 1.5, "hoplite");
  spawnSoldier(-4.2, 6.2, "hoplite");
  // Farmer near the large wheat fields
  const farmerLoc = { x: BUILDING_LOCATIONS.farm.x + 2.8, z: BUILDING_LOCATIONS.farm.z + 2.6 };
  const farmerRig = createFarmerMesh();
  farmerRig.root.position.set(farmerLoc.x, getIslandHeight(farmerLoc.x, farmerLoc.z), farmerLoc.z);
  root.add(farmerRig.root);
  workers.push({
    kind: "farmer",
    rig: farmerRig,
    homeX: farmerLoc.x,
    homeZ: farmerLoc.z,
    phase: 0,
  });

  // Woodchopper near the Timber Camp & forest
  const chopLoc = { x: BUILDING_LOCATIONS.timber.x - 1.5, z: BUILDING_LOCATIONS.timber.z + 2.0 };
  const chopRig = createWoodchopperMesh();
  chopRig.root.position.set(chopLoc.x, getIslandHeight(chopLoc.x, chopLoc.z), chopLoc.z);
  chopRig.root.rotation.y = 0.6;
  root.add(chopRig.root);
  workers.push({
    kind: "woodchopper",
    rig: chopRig,
    homeX: chopLoc.x,
    homeZ: chopLoc.z,
    phase: 1.2,
  });

  // Miner near the Quarry & mountainside
  const mineLoc = { x: BUILDING_LOCATIONS.quarry.x - 1.6, z: BUILDING_LOCATIONS.quarry.z - 1.5 };
  const mineRig = createMinerMesh();
  mineRig.root.position.set(mineLoc.x, getIslandHeight(mineLoc.x, mineLoc.z), mineLoc.z);
  mineRig.root.rotation.y = -2.4;
  root.add(mineRig.root);
  workers.push({
    kind: "miner",
    rig: mineRig,
    homeX: mineLoc.x,
    homeZ: mineLoc.z,
    phase: 2.5,
  });

  function buildPatrolRoster(city) {
    const units = city.units || {};
    const entries = PATROL_ORDER.map((id) => ({ id, count: units[id] || 0 })).filter((e) => e.count > 0);
    const total = entries.reduce((sum, e) => sum + e.count, 0);
    if (total <= 0) return [];
    const desired = Math.min(12, Math.max(1, total <= 6 ? total : 6 + Math.floor((total - 6) / 3)));
    const out = [];
    // Guarantee at least one of each owned unit type up to desired cap
    for (const e of entries) {
      if (out.length < desired) out.push(e.id);
    }
    // Fill remaining slots proportionally to army composition
    while (out.length < desired) {
      let best = entries[0];
      let bestScore = -1;
      for (const e of entries) {
        const cur = out.filter((x) => x === e.id).length;
        const score = e.count / (cur + 1);
        if (score > bestScore) { bestScore = score; best = e; }
      }
      out.push(best.id);
    }
    return out;
  }

  function sync(state) {
    const city = getActiveCity(state);
    const roster = buildPatrolRoster(city);
    const sig = roster.join(",");
    if (sig === lastPatrolSig) return;
    lastPatrolSig = sig;
    while (soldiers.length > 0) {
      const removed = soldiers.pop();
      root.remove(removed.rig.root);
    }
    for (let i = 0; i < roster.length; i++) {
      const angle = (i / Math.max(1, roster.length)) * Math.PI * 2;
      const bx = BUILDING_LOCATIONS.barracks.x + Math.cos(angle) * 2.4;
      const bz = BUILDING_LOCATIONS.barracks.z + 2.2 + Math.sin(angle) * 1.8;
      spawnSoldier(bx, bz, roster[i]);
    }
  }
  function update(dt) {
    // Update random-walking Hoplite soldiers
    for (const s of soldiers) {
      if (s.waitTimer > 0) {
        s.waitTimer -= dt;
        s.phase += dt * 3.0;
        animateUnitModel(s.rig, s.phase, false);
        continue;
      }

      const dx = s.target.x - s.x;
      const dz = s.target.z - s.z;
      const dist = Math.hypot(dx, dz);

      if (dist < 0.4) {
        s.waitTimer = 1.2 + Math.random() * 2.4;
        s.target = pickPatrolTarget();
        continue;
      }

      const step = Math.min(dist, s.speed * dt);
      s.x += (dx / dist) * step;
      s.z += (dz / dist) * step;
      const y = getIslandHeight(s.x, s.z);
      s.rig.root.position.set(s.x, y, s.z);

      const desiredAngle = Math.atan2(dx, dz);
      let diff = desiredAngle - s.rig.root.rotation.y;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      s.rig.root.rotation.y += diff * Math.min(1, dt * 7);

      s.phase += dt * 7.5;
      animateUnitModel(s.rig, s.phase, true);
    }

    // Update working NPCs
    for (const w of workers) {
      w.phase += dt * 3.4;
      if (w.kind === "farmer") {
        // Slowly paces along wheat field row while hoeing
        const offset = Math.sin(w.phase * 0.25) * 1.8;
        const nx = w.homeX + offset;
        const nz = w.homeZ + Math.cos(w.phase * 0.25) * 0.6;
        w.rig.root.position.set(nx, getIslandHeight(nx, nz), nz);
        w.rig.root.rotation.y = Math.cos(w.phase * 0.25) > 0 ? Math.PI / 2 : -Math.PI / 2;
        w.rig.rightArmPivot.rotation.x = -0.35 + Math.sin(w.phase * 1.5) * 0.55;
        w.rig.leftLeg.rotation.x = Math.sin(w.phase * 0.9) * 0.28;
        w.rig.rightLeg.rotation.x = -Math.sin(w.phase * 0.9) * 0.28;
      } else if (w.kind === "woodchopper") {
        // Rhythmic axe chopping motion
        const chop = Math.pow(Math.max(0, Math.sin(w.phase * 1.25)), 2);
        w.rig.rightArmPivot.rotation.x = -1.25 + chop * 1.55;
        w.rig.leftArmPivot.rotation.x = -0.5 + chop * 0.5;
      } else if (w.kind === "miner") {
        // Rhythmic pickaxe strike at quarry rock
        const strike = Math.pow(Math.max(0, Math.sin(w.phase * 1.4)), 2);
        w.rig.rightArmPivot.rotation.x = -1.35 + strike * 1.65;
        w.rig.leftArmPivot.rotation.x = -0.6 + strike * 0.65;
      }
    }
  }

  return { sync, update };
}
