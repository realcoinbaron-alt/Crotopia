import * as THREE from "three";

const MAT = {
  ocean: new THREE.MeshStandardMaterial({ color: 0x115887, roughness: 0.45, metalness: 0.1 }),
  sand: new THREE.MeshStandardMaterial({ color: 0xe3cc9c, roughness: 0.92 }),
  grass: new THREE.MeshStandardMaterial({ color: 0x629648, roughness: 0.9 }),
  peak: new THREE.MeshStandardMaterial({ color: 0x8e867a, roughness: 0.94, flatShading: true }),
  player: new THREE.MeshStandardMaterial({ color: 0xe6b843, roughness: 0.4, metalness: 0.45 }),
  ai: new THREE.MeshStandardMaterial({ color: 0xc2382c, roughness: 0.5 }),
  rivalPlayer: new THREE.MeshStandardMaterial({ color: 0x9b4dca, roughness: 0.45, metalness: 0.35 }),
  village: new THREE.MeshStandardMaterial({ color: 0x3ba55c, roughness: 0.6 }),
  spot: new THREE.MeshStandardMaterial({ color: 0x52c4d9, roughness: 0.5 }),
  foam: new THREE.MeshBasicMaterial({ color: 0xdff4ff, transparent: true, opacity: 0.55 }),
};

/**
 * Separate 3D Aegean Archipelago World Map scene sharing the same WebGLRenderer & touch camera.
 */
export function createWorldMapScene() {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x165e8c);
  scene.fog = new THREE.FogExp2(0x1c6998, 0.0042);

  const hemi = new THREE.HemisphereLight(0xbbe0ff, 0x204d6e, 0.9);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xfff1d2, 1.3);
  sun.position.set(40, 60, 30);
  scene.add(sun);

  const ocean = new THREE.Mesh(new THREE.PlaneGeometry(360, 360), MAT.ocean);
  ocean.rotation.x = -Math.PI / 2;
  scene.add(ocean);

  const islandsGroup = new THREE.Group();
  const markersGroup = new THREE.Group();
  scene.add(islandsGroup, markersGroup);

  const interactiveMeshes = [];
  let builtIslands = false;
  let lastMarkerSig = "";

  function buildIslands(world) {
    if (builtIslands) return;
    builtIslands = true;
    for (const isl of world.islands) {
      const g = new THREE.Group();
      g.position.set(isl.x, 0, isl.z);

      const foam = new THREE.Mesh(new THREE.RingGeometry(isl.radius * 0.96, isl.radius * 1.09, 24), MAT.foam);
      foam.rotation.x = -Math.PI / 2;
      foam.position.y = 0.05;

      const beach = new THREE.Mesh(new THREE.CylinderGeometry(isl.radius * 0.9, isl.radius * 1.02, 0.55, 16), MAT.sand);
      beach.position.y = 0.25;

      const land = new THREE.Mesh(new THREE.CylinderGeometry(isl.radius * 0.72, isl.radius * 0.88, 0.75, 14), MAT.grass);
      land.position.y = 0.75;

      const peak = new THREE.Mesh(new THREE.ConeGeometry(isl.radius * 0.34, 2.5, 6), MAT.peak);
      peak.position.set(-isl.radius * 0.18, 2.1, -isl.radius * 0.15);

      g.add(foam, beach, land, peak);
      islandsGroup.add(g);
    }
  }

  function addMarker(kind, id, x, z, material, scale = 1) {
    const g = new THREE.Group();
    g.position.set(x, 1.25, z);

    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.9 * scale, 1.05 * scale, 0.65 * scale, 8), material);
    base.position.y = 0.35 * scale;
    const roof = new THREE.Mesh(new THREE.ConeGeometry(1.0 * scale, 1.05 * scale, 6), material);
    roof.position.y = 1.15 * scale;

    // Generous mobile tap hitbox
    const hit = new THREE.Mesh(
      new THREE.BoxGeometry(3.4, 3.4, 3.4),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    hit.position.y = 1.0;
    hit.userData = { mapKind: kind, mapId: id };
    interactiveMeshes.push(hit);

    g.add(base, roof, hit);
    markersGroup.add(g);
  }

  function sync(state) {
    const world = state.world;
    if (!world) return;
    buildIslands(world);

    const sig =
      Object.keys(state.cities).join(",") +
      "|" +
      Object.keys(world.aiCities).join(",") + "|" + Object.keys(world.playerCities || {}).join(",") +
      "|" +
      world.colonySpots.map((s) => s.claimedBy || "").join(",");
    if (sig === lastMarkerSig) return;
    lastMarkerSig = sig;

    while (markersGroup.children.length > 0) markersGroup.remove(markersGroup.children[0]);
    interactiveMeshes.length = 0;

    // Player cities (gold)
    for (const city of Object.values(state.cities)) {
      addMarker("playerCity", city.id, city.x ?? -1.5, city.z ?? 1.2, MAT.player, 1.25);
    }

    // Real rival player cities on multiplayer server (royal purple)
    for (const rp of Object.values(world.playerCities || {})) {
      addMarker("rivalPlayer", rp.id, rp.x, rp.z, MAT.rivalPlayer, 1.2);
    }

    // AI rival cities (crimson)
    for (const ai of Object.values(world.aiCities)) {
      addMarker("aiCity", ai.id, ai.x, ai.z, MAT.ai, 1.1);
    }

    // Farming villages (green)
    for (const v of world.villages) {
      addMarker("village", v.id, v.x, v.z, MAT.village, 0.85);
    }

    // Unclaimed colony spots (cyan)
    for (const spot of world.colonySpots) {
      if (!spot.claimedBy) {
        addMarker("colonySpot", spot.id, spot.x, spot.z, MAT.spot, 0.9);
      }
    }
  }

  function update(elapsedSec) {
    for (let i = 0; i < markersGroup.children.length; i++) {
      const m = markersGroup.children[i];
      m.position.y = 1.25 + Math.sin(elapsedSec * 2.2 + i) * 0.08;
    }
  }

  return {
    scene,
    sync,
    update,
    getInteractiveMeshes: () => interactiveMeshes,
  };
}
