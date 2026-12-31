import * as THREE from "three";
import { BUILDING_LOCATIONS, getIslandHeight } from "./island.js";
import { getActiveCity } from "../game/state.js";
import { roofAnchor } from "./roof-icons.js";

const MAT = {
  wall: new THREE.MeshStandardMaterial({ color: 0xf1e6cf, roughness: 0.88 }),
  roof: new THREE.MeshStandardMaterial({ color: 0xb8502e, roughness: 0.82 }),
  roofGreen: new THREE.MeshStandardMaterial({ color: 0x3f8f4f, roughness: 0.82 }),
  wood: new THREE.MeshStandardMaterial({ color: 0x7c5432, roughness: 0.92 }),
  wheat: new THREE.MeshStandardMaterial({ color: 0xe2bc52, roughness: 0.88 }),
  skin: new THREE.MeshStandardMaterial({ color: 0xe6b892, roughness: 0.85 }),
  tunic: new THREE.MeshStandardMaterial({ color: 0x528046, roughness: 0.9 }),
  bronze: new THREE.MeshStandardMaterial({ color: 0xc9963e, roughness: 0.38, metalness: 0.6 }),
  crest: new THREE.MeshStandardMaterial({ color: 0xc22727, roughness: 0.75 }),
  gold: new THREE.MeshStandardMaterial({ color: 0xf5c84c, roughness: 0.3, metalness: 0.6, emissive: 0x5a410a }),
};

// Scenic home-island positions for up to 4 farming villages (clear of all 13 city buildings)
const HOME_VILLAGE_SPOTS = [
  { x: -19.2, z: 6.5 },
  { x: 19.2, z: -5.5 },
  { x: -16.8, z: 17.5 },
  { x: 17.2, z: 16.2 },
];

function createVillageSignSprite(name, mood) {
  const canvas = document.createElement("canvas");
  canvas.width = 336;
  canvas.height = 76;
  const ctx = canvas.getContext("2d");

  ctx.fillStyle = "rgba(16, 38, 56, 0.92)";
  ctx.strokeStyle = "#4cc26b";
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.roundRect(6, 6, 324, 64, 16);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = "#f8f2e4";
  ctx.font = "bold 22px -apple-system, BlinkMacSystemFont, Segoe UI, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(`🏘️ ${name.slice(0, 16)}`, 168, 27);

  ctx.fillStyle = mood >= 50 ? "#8ee6a3" : "#f2a365";
  ctx.font = "700 18px -apple-system, BlinkMacSystemFont, Segoe UI, sans-serif";
  ctx.fillText(`Mood ${Math.round(mood)}% · Tap to Raid/Demand`, 168, 53);

  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(5.1, 1.16, 1);
  return sprite;
}

function buildHomeVillageMesh(village) {
  const g = new THREE.Group();

  // Golden wheat patch
  const field = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.16, 2.2), MAT.wheat);
  field.position.set(1.2, 0.1, 1.1);
  field.receiveShadow = true;
  g.add(field);

  // Wooden fence along two sides
  for (let i = 0; i < 4; i++) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 0.65, 5), MAT.wood);
    post.position.set(-0.2 + i * 0.95, 0.34, 2.25);
    g.add(post);
  }
  const rail = new THREE.Mesh(new THREE.BoxGeometry(3.0, 0.07, 0.06), MAT.wood);
  rail.position.set(1.2, 0.5, 2.25);
  g.add(rail);

  // 3 cozy mini huts
  const huts = [
    [-1.1, -0.7, 1.0, MAT.roof],
    [0.6, -1.0, 0.88, MAT.roofGreen],
    [-0.9, 0.95, 0.82, MAT.roof],
  ];
  for (const [hx, hz, sc, rMat] of huts) {
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.62 * sc, 0.72 * sc, 0.95 * sc, 7), MAT.wall);
    body.position.set(hx, 0.48 * sc, hz);
    body.castShadow = true;
    body.receiveShadow = true;
    const roof = new THREE.Mesh(new THREE.ConeGeometry(0.88 * sc, 0.75 * sc, 7), rMat);
    roof.position.set(hx, 1.28 * sc, hz);
    roof.castShadow = true;
    g.add(body, roof);
  }

  // Animated villager tending the hamlet
  const villager = new THREE.Group();
  villager.name = "villager";
  const vBody = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.19, 0.48, 6), MAT.tunic);
  vBody.position.y = 0.44;
  const vHead = new THREE.Mesh(new THREE.SphereGeometry(0.13, 7, 7), MAT.skin);
  vHead.position.y = 0.78;
  villager.add(vBody, vHead);
  villager.position.set(0.5, 0, 0.8);
  g.add(villager);

  // Name & mood sign
  const sign = createVillageSignSprite(village.name, village.mood);
  sign.name = "villageSign";
  sign.position.set(0, 2.85, 0);
  g.add(sign);

  // Generous mobile tap hitbox
  const hit = new THREE.Mesh(
    new THREE.BoxGeometry(5.6, 3.8, 5.2),
    new THREE.MeshBasicMaterial({ visible: false })
  );
  hit.position.y = 1.6;
  hit.userData.villageId = village.id;
  g.add(hit);

  return { group: g, hit, villager, sign };
}

function createMarchingSquad() {
  const squad = new THREE.Group();
  for (const [ox, oz] of [[0, 0], [-0.55, -0.45], [0.55, -0.45]]) {
    const s = new THREE.Group();
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.2, 0.55, 6), MAT.bronze);
    body.position.y = 0.45;
    const helm = new THREE.Mesh(new THREE.SphereGeometry(0.15, 7, 7), MAT.bronze);
    helm.position.y = 0.86;
    const crest = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.18, 0.34), MAT.crest);
    crest.position.y = 1.02;
    s.add(body, helm, crest);
    s.position.set(ox, 0, oz);
    squad.add(s);
  }
  return squad;
}

/**
 * Renders home-island Farming Villages, visible marching village-raid troops,
 * and the 3D Guided Learning bouncing arrow + pulsing ring!
 */
export function createHomeVillagesManager(scene, buildingGuideEntries = []) {
  const root = new THREE.Group();
  root.name = "homeVillages";
  const marchGroup = new THREE.Group();
  marchGroup.name = "villageMarches";
  scene.add(root, marchGroup);

  const slots = new Map(); // villageId -> { group, hit, villager, sign, pos, lastMood }
  const villageRoofIcons = [];
  const interactiveMeshes = [];
  const marchMeshes = new Map(); // mv.id -> { squad, startPos, endPos, mv }
  let lastCityIsland = "";

  // 3D Guided Learning Indicator: bouncing golden arrow + pulsing ring
  const guideGroup = new THREE.Group();
  guideGroup.visible = false;
  const arrowCone = new THREE.Mesh(new THREE.ConeGeometry(0.65, 1.45, 6), MAT.gold);
  arrowCone.rotation.x = Math.PI;
  arrowCone.position.y = 4.9;
  const arrowStem = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 1.1, 6), MAT.gold);
  arrowStem.position.y = 6.0;
  const ringGeo = new THREE.RingGeometry(2.6, 3.35, 32);
  ringGeo.rotateX(-Math.PI / 2);
  const ringMat = new THREE.MeshBasicMaterial({ color: 0xf7cf52, transparent: true, opacity: 0.9, side: THREE.DoubleSide });
  const guideRing = new THREE.Mesh(ringGeo, ringMat);
  guideRing.position.y = 0.25;
  guideGroup.add(arrowCone, arrowStem, guideRing);
  scene.add(guideGroup);

  function sync(state) {
    const city = getActiveCity(state);
    const islandVillages = (state.world?.villages || []).filter((v) => v.islandId === city.islandId).slice(0, 4);

    if (lastCityIsland !== city.islandId) {
      lastCityIsland = city.islandId;
      while (root.children.length > 0) root.remove(root.children[0]);
      slots.clear();
      villageRoofIcons.length = 0;
      interactiveMeshes.length = 0;
    }

    islandVillages.forEach((v, idx) => {
      const spot = HOME_VILLAGE_SPOTS[idx % HOME_VILLAGE_SPOTS.length];
      let slot = slots.get(v.id);
      if (!slot) {
        const y = getIslandHeight(spot.x, spot.z) - 0.06;
        const built = buildHomeVillageMesh(v);
        built.group.position.set(spot.x, y, spot.z);
        root.add(built.group);
        interactiveMeshes.push(built.hit);
        slot = { ...built, pos: new THREE.Vector3(spot.x, y, spot.z), lastMood: Math.round(v.mood) };
        slots.set(v.id, slot);
        villageRoofIcons.push({
          id: v.id,
          icon: "village",
          kind: "village",
          container: built.group,
          position: roofAnchor(built.group, [built.group]),
          empty: false,
        });
      } else if (Math.abs(slot.lastMood - Math.round(v.mood)) >= 2) {
        slot.group.remove(slot.sign);
        const newSign = createVillageSignSprite(v.name, v.mood);
        newSign.position.set(0, 2.85, 0);
        slot.group.add(newSign);
        slot.sign = newSign;
        slot.lastMood = Math.round(v.mood);
      }
    });

    // Sync active home-island villageRaid marching squads
    const activeRaids = (state.movements || []).filter((m) => m.kind === "villageRaid" && m.fromCityId === city.id);
    const activeIds = new Set(activeRaids.map((m) => m.id));
    for (const [id, entry] of marchMeshes.entries()) {
      if (!activeIds.has(id)) {
        marchGroup.remove(entry.squad);
        marchMeshes.delete(id);
      }
    }
    const barracksPos = new THREE.Vector3(BUILDING_LOCATIONS.barracks.x, 0, BUILDING_LOCATIONS.barracks.z);
    for (const mv of activeRaids) {
      const vSlot = slots.get(mv.villageId);
      if (!vSlot) continue;
      if (!marchMeshes.has(mv.id)) {
        const squad = createMarchingSquad();
        marchGroup.add(squad);
        marchMeshes.set(mv.id, { squad, startPos: barracksPos.clone(), endPos: vSlot.pos.clone(), mv });
      } else {
        marchMeshes.get(mv.id).mv = mv;
      }
    }
  }

  function setGuidePosition(pos) {
    if (!pos) {
      guideGroup.visible = false;
      return;
    }
    guideGroup.position.set(pos.x, pos.y, pos.z);
    guideGroup.visible = true;
  }

  function update(elapsedSec, now = Date.now()) {
    // Animate village villagers gently walking near their huts
    let idx = 0;
    for (const slot of slots.values()) {
      idx++;
      slot.villager.position.x = 0.5 + Math.sin(elapsedSec * 1.1 + idx) * 0.7;
      slot.villager.position.z = 0.8 + Math.cos(elapsedSec * 0.9 + idx) * 0.4;
    }

    // Animate marching raid squads along terrain
    for (const entry of marchMeshes.values()) {
      const { squad, startPos, endPos, mv } = entry;
      const tStart = mv.returning ? mv.arrivesAt : mv.departedAt;
      const tEnd = mv.returning ? mv.returnsAt : mv.arrivesAt;
      const t = THREE.MathUtils.clamp((now - tStart) / Math.max(1000, tEnd - tStart), 0, 1);
      const u = mv.returning ? 1 - t : t;
      const x = THREE.MathUtils.lerp(startPos.x, endPos.x, u);
      const z = THREE.MathUtils.lerp(startPos.z, endPos.z, u);
      const y = getIslandHeight(x, z);
      squad.position.set(x, y + Math.abs(Math.sin(elapsedSec * 9)) * 0.12, z);
      const dx = (mv.returning ? startPos.x - endPos.x : endPos.x - startPos.x);
      const dz = (mv.returning ? startPos.z - endPos.z : endPos.z - startPos.z);
      squad.rotation.y = Math.atan2(dx, dz);
    }

    // Keep the quest arrow above the recognizable building emblem.
    let guideOffset = 0;
    if (guideGroup.visible) {
      for (let listIndex = 0; listIndex < 2; listIndex++) {
        const list = listIndex === 0 ? buildingGuideEntries : villageRoofIcons;
        for (const entry of list) {
          if (entry.center && entry.iconHeight &&
              Math.hypot(entry.container.position.x - guideGroup.position.x,
                         entry.container.position.z - guideGroup.position.z) < 0.5) {
            guideOffset = Math.max(guideOffset, entry.center.y + entry.iconHeight * 0.5 - guideGroup.position.y - 3.4);
          }
        }
      }
    }
    // Animate bouncing 3D guide arrow + pulsing gold ring
    if (guideGroup.visible) {
      const bounce = Math.sin(elapsedSec * 5.2) * 0.55;
      arrowCone.position.y = 4.9 + bounce + guideOffset;
      arrowStem.position.y = 6.0 + bounce + guideOffset;
      arrowCone.rotation.y = elapsedSec * 1.8;
      const rs = 1 + Math.sin(elapsedSec * 4.5) * 0.14;
      guideRing.scale.set(rs, rs, 1);
    }
  }

  return {
    sync,
    update,
    setGuidePosition,
    getInteractiveMeshes: () => interactiveMeshes,
    getRoofIcons: () => villageRoofIcons,
    getVillagePosition: (id) => slots.get(id)?.pos ?? null,
  };
}
