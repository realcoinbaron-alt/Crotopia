import * as THREE from "three";
import { WONDER_DEFS, WONDER_CONFIG } from "../game/data/wonders.js";
import { REEF_DEFS } from "../game/world.js";
import { getRoofIconAtlas, roofIconTile } from "./roof-icons.js";

const MAT = {
  marble: new THREE.MeshStandardMaterial({ color: 0xf4eee0, roughness: 0.78 }),
  terracotta: new THREE.MeshStandardMaterial({ color: 0xc55231, roughness: 0.8 }),
  stone: new THREE.MeshStandardMaterial({ color: 0x9c9488, roughness: 0.92, flatShading: true }),
  wood: new THREE.MeshStandardMaterial({ color: 0x7c5332, roughness: 0.9 }),
  wheat: new THREE.MeshStandardMaterial({ color: 0xe2bc52, roughness: 0.88 }),
  cypress: new THREE.MeshStandardMaterial({ color: 0x2a5c32, roughness: 0.88, flatShading: true }),
  pine: new THREE.MeshStandardMaterial({ color: 0x437a3b, roughness: 0.86, flatShading: true }),
  sail: new THREE.MeshStandardMaterial({ color: 0xf7f1e1, roughness: 0.9 }),
  cloud: new THREE.MeshStandardMaterial({ color: 0xffffff, transparent: true, opacity: 0.72, roughness: 1 }),
  gull: new THREE.MeshBasicMaterial({ color: 0xffffff }),
  dolphin: new THREE.MeshStandardMaterial({ color: 0x4c6b82, roughness: 0.35, metalness: 0.2 }),
  player: new THREE.MeshStandardMaterial({ color: 0xe8b942, roughness: 0.35, metalness: 0.5 }),
  ally: new THREE.MeshStandardMaterial({ color: 0x3b8fd4, roughness: 0.45 }),
  rivalPlayer: new THREE.MeshStandardMaterial({ color: 0x9b4dca, roughness: 0.45, metalness: 0.35 }),
  ai: new THREE.MeshStandardMaterial({ color: 0xc9382c, roughness: 0.5 }),
  village: new THREE.MeshStandardMaterial({ color: 0x3ca35b, roughness: 0.6 }),
  spot: new THREE.MeshStandardMaterial({ color: 0x3bc2d6, roughness: 0.5 }),
};

function seededRand(seed) {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

/**
 * Deterministic organic elevation for an island at local offset (dx, dz).
 */
function sampleMiniIslandHeight(isl, dx, dz) {
  const seed = isl.seed || 17;
  const ang = Math.atan2(dz, dx);
  const lobe =
    1 +
    0.16 * Math.sin(ang * 2 + seed * 0.7) +
    0.11 * Math.cos(ang * 3 - seed * 1.1) +
    0.06 * Math.sin(ang * 5 + seed * 0.3);
  const r = Math.hypot(dx, dz) / (isl.radius * lobe);
  if (r >= 1.25) return -2.5;
  const peak = isl.peak || 3.0;
  let h = peak * Math.pow(Math.max(0, 1 - r * r * 0.92), 1.35);
  // Secondary hill offset
  const hx = Math.cos(seed) * isl.radius * 0.28;
  const hz = Math.sin(seed * 1.3) * isl.radius * 0.28;
  const hd = Math.hypot(dx - hx, dz - hz) / (isl.radius * 0.52);
  h += peak * 0.45 * Math.exp(-hd * hd);
  if (r > 0.78) {
    h -= ((r - 0.78) / 0.47) * 2.4;
  }
  return h;
}

function createSkyDome() {
  const geo = new THREE.SphereGeometry(260, 20, 12);
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      uTop: { value: new THREE.Color(0x2164ad) },
      uHor: { value: new THREE.Color(0xcde5f5) },
    },
    vertexShader: `
      varying vec3 vWp;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWp = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform vec3 uTop;
      uniform vec3 uHor;
      varying vec3 vWp;
      void main() {
        float h = clamp(normalize(vWp).y, 0.0, 1.0);
        gl_FragColor = vec4(mix(uHor, uTop, smoothstep(0.0, 0.65, h)), 1.0);
      }
    `,
  });
  return new THREE.Mesh(geo, mat);
}

/**
 * Bakes a 192x192 height/depth texture across [-70..70] for all 18 islands & reefs
 * so the ocean shader renders exact turquoise shallows & animated foam rings around every island.
 */
function createArchipelagoDepthTexture(islands, mapSize = 140, res = 192) {
  const data = new Uint8Array(res * res * 4);
  for (let iz = 0; iz < res; iz++) {
    const wz = (iz / (res - 1) - 0.5) * mapSize;
    for (let ix = 0; ix < res; ix++) {
      const wx = (ix / (res - 1) - 0.5) * mapSize;
      let maxH = -4.0;
      for (const isl of islands) {
        const dx = wx - isl.x;
        const dz = wz - isl.z;
        if (dx * dx + dz * dz < (isl.radius * 1.65) ** 2) {
          const h = sampleMiniIslandHeight(isl, dx, dz);
          if (h > maxH) maxH = h;
        }
      }
      for (const rf of REEF_DEFS) {
        const d = Math.hypot(wx - rf.x, wz - rf.z);
        if (d < rf.scale * 2.5) {
          const rh = 0.8 - d / (rf.scale * 1.5);
          if (rh > maxH) maxH = rh;
        }
      }
      const enc = Math.max(0, Math.min(255, Math.round(((maxH + 4) / 9) * 255)));
      const idx = (iz * res + ix) * 4;
      data[idx] = enc;
      data[idx + 1] = enc;
      data[idx + 2] = enc;
      data[idx + 3] = 255;
    }
  }
  const tex = new THREE.DataTexture(data, res, res, THREE.RGBAFormat);
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearFilter;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.needsUpdate = true;
  return tex;
}

function createWorldOcean(islands) {
  const geo = new THREE.PlaneGeometry(340, 340, 100, 100);
  geo.rotateX(-Math.PI / 2);
  const depthTex = createArchipelagoDepthTexture(islands, 140, 192);

  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uDepthMap: { value: depthTex },
      uMapSize: { value: 140.0 },
      uDeep: { value: new THREE.Color(0x0a3d6b) },
      uMid: { value: new THREE.Color(0x136c99) },
      uShallow: { value: new THREE.Color(0x3ec4cc) },
      uFoam: { value: new THREE.Color(0xf4fbff) },
      uFog: { value: new THREE.Color(0xcde5f5) },
      uSun: { value: new THREE.Vector3(0.55, 0.72, 0.42).normalize() },
    },
    vertexShader: `
      uniform float uTime;
      varying vec3 vWp;
      varying float vWave;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        float w1 = sin(dot(wp.xz, vec2(0.18, 0.12)) + uTime * 1.55) * 0.22;
        float w2 = sin(dot(wp.xz, vec2(-0.13, 0.24)) + uTime * 1.95) * 0.14;
        float w3 = cos(dot(wp.xz, vec2(0.32, -0.18)) + uTime * 2.5) * 0.07;
        wp.y += w1 + w2 + w3;
        vWave = w1 + w2 + w3;
        vWp = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform sampler2D uDepthMap;
      uniform float uMapSize;
      uniform vec3 uDeep;
      uniform vec3 uMid;
      uniform vec3 uShallow;
      uniform vec3 uFoam;
      uniform vec3 uFog;
      uniform vec3 uSun;
      varying vec3 vWp;
      varying float vWave;

      void main() {
        vec2 uv = (vWp.xz / uMapSize) + 0.5;
        float h = -4.0;
        if (uv.x >= 0.0 && uv.x <= 1.0 && uv.y >= 0.0 && uv.y <= 1.0) {
          h = texture2D(uDepthMap, uv).r * 9.0 - 4.0;
        }
        float depth = max(0.0, -h);

        // Subtle nautical chart grid shimmer + depth gradient
        vec3 col = mix(uShallow, uMid, smoothstep(0.1, 1.6, depth));
        col = mix(col, uDeep, smoothstep(1.4, 3.6, depth));

        // Animated wave specular & sun glints
        float nx = cos(dot(vWp.xz, vec2(0.18, 0.12)) + uTime * 1.55) * 0.18
                 + cos(dot(vWp.xz, vec2(0.55, -0.32)) + uTime * 2.8) * 0.08;
        float nz = sin(dot(vWp.xz, vec2(-0.13, 0.24)) + uTime * 1.95) * 0.18;
        vec3 n = normalize(vec3(nx, 1.0, nz));
        vec3 v = normalize(cameraPosition - vWp);
        vec3 hv = normalize(uSun + v);
        float spec = pow(max(dot(n, hv), 0.0), 42.0);
        col += vec3(1.0, 0.96, 0.86) * spec * 0.65;
        col += vec3(0.08, 0.15, 0.2) * smoothstep(0.12, 0.36, vWave);

        // Animated shoreline foam rings washing around every island & reef
        float shore = 1.0 - smoothstep(0.0, 1.15, depth);
        float pulse = sin(depth * 10.0 - uTime * 3.0 + sin(vWp.x * 0.4 + vWp.z * 0.3) * 1.4) * 0.5 + 0.5;
        float foam = clamp(max(smoothstep(0.42, 0.78, shore * 0.85 + pulse * shore * 0.6), smoothstep(0.32, 0.04, depth)), 0.0, 1.0);
        col = mix(col, uFoam, foam * 0.92);

        float dist = length(cameraPosition - vWp);
        float fog = 1.0 - exp(-pow(dist * 0.0046, 2.0));
        col = mix(col, uFog, clamp(fog, 0.0, 1.0));
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.y = 0.0;
  return { mesh, material: mat };
}

function createMiniIslandMesh(isl) {
  const size = isl.radius * 2.55;
  const segs = 22;
  const geo = new THREE.PlaneGeometry(size, size, segs, segs);
  geo.rotateX(-Math.PI / 2);

  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const cSand = new THREE.Color(0xe6cf9e);
  const cGrass = new THREE.Color(0x619647);
  const cOlive = new THREE.Color(0x4a7b3b);
  const cRock = new THREE.Color(0x8e867a);
  const cPeak = new THREE.Color(0xc4baa9);
  const tmp = new THREE.Color();

  for (let i = 0; i < pos.count; i++) {
    const lx = pos.getX(i);
    const lz = pos.getZ(i);
    const y = sampleMiniIslandHeight(isl, lx, lz);
    pos.setY(i, y);

    if (y < 0.45) tmp.copy(cSand);
    else if (y < 1.15) tmp.copy(cSand).lerp(cGrass, (y - 0.45) / 0.7);
    else if (y < 2.2) tmp.copy(cGrass).lerp(cOlive, (y - 1.15) / 1.05);
    else tmp.copy(cRock).lerp(cPeak, Math.min(1, (y - 2.2) / 2.2));

    colors[i * 3] = tmp.r;
    colors[i * 3 + 1] = tmp.g;
    colors[i * 3 + 2] = tmp.b;
  }
  geo.computeVertexNormals();
  geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));

  const mat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.9,
    flatShading: true,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set(isl.x, 0, isl.z);
  mesh.userData = { mapKind: "island", mapId: isl.id };
  return mesh;
}

function createMapLabelSprite(text, subtext, dotColor = "#e8b942", isIsland = false) {
  const canvas = document.createElement("canvas");
  canvas.width = isIsland ? 256 : 320;
  canvas.height = isIsland ? 54 : 76;
  const ctx = canvas.getContext("2d");

  if (isIsland) {
    ctx.fillStyle = "rgba(12, 30, 50, 0.56)";
    ctx.beginPath();
    ctx.roundRect(18, 6, 220, 40, 12);
    ctx.fill();
    ctx.fillStyle = "#e8dec8";
    ctx.font = "600 22px -apple-system, BlinkMacSystemFont, Segoe UI, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(text, 128, 27);
  } else {
    ctx.fillStyle = "rgba(13, 30, 50, 0.88)";
    ctx.strokeStyle = dotColor;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.roundRect(8, 6, 304, 64, 16);
    ctx.fill();
    ctx.stroke();

    // Owner color dot
    ctx.fillStyle = dotColor;
    ctx.beginPath();
    ctx.arc(34, 38, 10, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "#f8f2e4";
    ctx.font = "bold 23px -apple-system, BlinkMacSystemFont, Segoe UI, sans-serif";
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.fillText(text.slice(0, 16), 54, 28);

    ctx.fillStyle = "#d9c79c";
    ctx.font = "600 17px -apple-system, BlinkMacSystemFont, Segoe UI, sans-serif";
    ctx.fillText(subtext, 54, 52);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false });
  const sprite = new THREE.Sprite(mat);
  sprite.userData.baseScale = isIsland ? [5.0, 1.05] : [6.2, 1.48];
  sprite.scale.set(sprite.userData.baseScale[0], sprite.userData.baseScale[1], 1);
  return sprite;
}

/**
 * Tiny procedural Greek Polis model scaled by city points.
 */
function createMiniCityModel(bannerMat, points = 400, wallLevel = 0) {
  const g = new THREE.Group();
  const tier = Math.min(1.45, 0.82 + (points / 1500) * 0.65);

  // Acropolis marble temple
  const base = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.35, 0.85), MAT.marble);
  base.position.y = 0.25;
  const roof = new THREE.Mesh(new THREE.ConeGeometry(0.82, 0.48, 4), MAT.terracotta);
  roof.rotation.y = Math.PI / 4;
  roof.position.y = 0.65;
  g.add(base, roof);

  // Tiny clustered houses
  const houses = [[-0.85, 0.45], [0.85, 0.4], [-0.55, -0.75], [0.65, -0.68]];
  const hCount = points > 800 ? 4 : points > 500 ? 3 : 2;
  for (let i = 0; i < hCount; i++) {
    const [hx, hz] = houses[i];
    const hb = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.32, 0.4), MAT.marble);
    hb.position.set(hx, 0.18, hz);
    const hr = new THREE.Mesh(new THREE.ConeGeometry(0.36, 0.25, 4), MAT.terracotta);
    hr.rotation.y = Math.PI / 4;
    hr.position.set(hx, 0.45, hz);
    g.add(hb, hr);
  }

  // City Wall ring for fortified cities
  if (wallLevel >= 1) {
    const wall = new THREE.Mesh(
      new THREE.TorusGeometry(1.25, 0.12, 5, 10),
      MAT.stone
    );
    wall.rotation.x = Math.PI / 2;
    wall.position.y = 0.16;
    g.add(wall);
  }

  // Color-coded owner flag
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 1.5, 5), MAT.wood);
  pole.position.set(0.75, 0.85, 0.75);
  const flag = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.42, 0.05), bannerMat);
  flag.position.set(1.1, 1.38, 0.75);
  g.add(pole, flag);

  g.scale.setScalar(tier);
  return g;
}

function createMiniVillageModel(level = 1) {
  const g = new THREE.Group();
  const lvl = Math.max(1, Math.min(6, Math.floor(level || 1)));
  const field = new THREE.Mesh(new THREE.BoxGeometry(1.6 + lvl * 0.12, 0.08, 1.2 + lvl * 0.08), MAT.wheat);
  field.position.set(0.35, 0.08, 0.35);
  g.add(field);
  const spots = [[-0.55, -0.3], [0.15, -0.55], [-0.35, 0.45], [0.55, 0.25], [-0.05, 0.7], [0.7, -0.35]];
  const hutCount = Math.min(spots.length, 2 + lvl);
  for (let i = 0; i < hutCount; i++) {
    const [hx, hz] = spots[i];
    const scale = 1 + (lvl - 1) * 0.06;
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.24 * scale, 0.28 * scale, 0.32 * scale, 6), MAT.marble);
    body.position.set(hx, 0.18 * scale, hz);
    const roof = new THREE.Mesh(new THREE.ConeGeometry(0.34 * scale, 0.28 * scale, 6), lvl >= 4 ? MAT.terracotta : MAT.village);
    roof.position.set(hx, 0.46 * scale, hz);
    g.add(body, roof);
  }
  if (lvl >= 5) {
    const hall = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.42, 0.55), MAT.marble);
    hall.position.set(0.05, 0.24, 0.05);
    const roof = new THREE.Mesh(new THREE.ConeGeometry(0.52, 0.34, 4), MAT.terracotta);
    roof.position.set(0.05, 0.62, 0.05);
    roof.rotation.y = Math.PI / 4;
    g.add(hall, roof);
  }
  return g;
}

function createVillageMedallion() {
  const atlas = getRoofIconAtlas();
  const tile = roofIconTile("village");
  const tex = atlas.clone();
  tex.needsUpdate = true;
  tex.repeat.set(1 / tile.grid, 1 / tile.grid);
  tex.offset.set(tile.col / tile.grid, 1 - (tile.row + 1) / tile.grid);
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(1.15, 1.15, 1);
  sprite.renderOrder = 8;
  return sprite;
}

function createMiniShip(bannerMat = MAT.sail) {
  const g = new THREE.Group();
  const hull = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.2, 1.1), MAT.wood);
  hull.position.y = 0.1;
  const sail = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.48, 0.05), bannerMat);
  sail.position.set(0, 0.52, 0.05);
  g.add(hull, sail);
  return g;
}

function createSeagull() {
  const g = new THREE.Group();
  const wL = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.04, 0.14), MAT.gull);
  wL.position.x = -0.22;
  const wR = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.04, 0.14), MAT.gull);
  wR.position.x = 0.22;
  g.add(wL, wR);
  return { root: g, wL, wR };
}

/**
 * Rich, stylized 3D Aegean Sea Chart World Map scene.
 */

function createWonderModel(wonderId, stage) {
  const g = new THREE.Group();
  const s = Math.max(0, Math.min(5, stage || 0));
  const scale = 0.55 + s * 0.16;
  const matMarble = new THREE.MeshStandardMaterial({ color: 0xf4ecd8, roughness: 0.65 });
  const matSand = new THREE.MeshStandardMaterial({ color: 0xd9b36c, roughness: 0.8 });
  const matGold = new THREE.MeshStandardMaterial({
    color: 0xf7cf52,
    roughness: 0.25,
    metalness: 0.72,
    emissive: s >= 3 ? 0x6b4b0a : 0x1a1102,
  });
  const matBronze = new THREE.MeshStandardMaterial({ color: 0xb87333, roughness: 0.35, metalness: 0.75 });
  const matLeaf = new THREE.MeshStandardMaterial({ color: 0x3b8c42, roughness: 0.85 });

  // Base marble plinth
  const plinth = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.35, 0.35, 8), matMarble);
  plinth.position.y = 0.18;
  g.add(plinth);

  if (wonderId === "pyramid") {
    const levels = Math.max(1, s + 1);
    for (let i = 0; i < levels; i++) {
      const sz = 2.0 - i * 0.28;
      const tier = new THREE.Mesh(new THREE.BoxGeometry(sz, 0.38, sz), i === levels - 1 && s >= 4 ? matGold : matSand);
      tier.position.y = 0.45 + i * 0.36;
      g.add(tier);
    }
  } else if (wonderId === "gardens") {
    const levels = Math.max(1, Math.min(4, s + 1));
    for (let i = 0; i < levels; i++) {
      const w = 2.0 - i * 0.35;
      const box = new THREE.Mesh(new THREE.BoxGeometry(w, 0.35, w), matSand);
      box.position.y = 0.45 + i * 0.38;
      const shrub = new THREE.Mesh(new THREE.BoxGeometry(w + 0.18, 0.14, w + 0.18), matLeaf);
      shrub.position.y = 0.65 + i * 0.38;
      g.add(box, shrub);
    }
  } else if (wonderId === "zeus") {
    const throne = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.9 * scale, 0.9), matMarble);
    throne.position.y = 0.35 + 0.45 * scale;
    const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.42, 1.2 * scale, 7), matGold);
    torso.position.y = 0.75 + 0.6 * scale;
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.28, 8, 8), matGold);
    head.position.y = 0.75 + 1.32 * scale;
    g.add(throne, torso, head);
  } else if (wonderId === "artemis") {
    const cols = Math.max(4, 4 + s * 2);
    for (let i = 0; i < cols; i++) {
      const ang = (i / cols) * Math.PI * 2;
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 1.15 * scale, 6), matMarble);
      col.position.set(Math.cos(ang) * 0.85, 0.35 + 0.58 * scale, Math.sin(ang) * 0.85);
      g.add(col);
    }
    if (s >= 2) {
      const roof = new THREE.Mesh(new THREE.ConeGeometry(1.25, 0.65, 4), matGold);
      roof.rotation.y = Math.PI / 4;
      roof.position.y = 0.4 + 1.32 * scale;
      g.add(roof);
    }
  } else if (wonderId === "mausoleum") {
    const tomb = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.9 * scale, 1.3), matMarble);
    tomb.position.y = 0.35 + 0.45 * scale;
    const spire = new THREE.Mesh(new THREE.ConeGeometry(0.95, 1.15 * scale, 4), matSand);
    spire.rotation.y = Math.PI / 4;
    spire.position.y = 0.35 + 1.35 * scale;
    g.add(tomb, spire);
    if (s >= 3) {
      const crown = new THREE.Mesh(new THREE.OctahedronGeometry(0.28), matGold);
      crown.position.y = 0.45 + 2.0 * scale;
      g.add(crown);
    }
  } else if (wonderId === "colossus") {
    const legL = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, 1.1 * scale, 6), matBronze);
    legL.position.set(-0.36, 0.35 + 0.52 * scale, 0);
    const legR = legL.clone();
    legR.position.x = 0.36;
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.28, 0.95 * scale, 7), matBronze);
    body.position.y = 0.35 + 1.35 * scale;
    const torch = new THREE.Mesh(new THREE.SphereGeometry(0.24, 8, 8), matGold);
    torch.position.set(0.45, 0.55 + 2.05 * scale, 0);
    g.add(legL, legR, body, torch);
  } else {
    // Lighthouse of Alexandria
    const t1 = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.9 * scale, 1.1), matMarble);
    t1.position.y = 0.35 + 0.45 * scale;
    const t2 = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.52, 0.85 * scale, 8), matMarble);
    t2.position.y = 0.35 + 1.25 * scale;
    const beacon = new THREE.Mesh(new THREE.OctahedronGeometry(0.32), matGold);
    beacon.position.y = 0.45 + 1.95 * scale;
    g.add(t1, t2, beacon);
  }

  return g;
}

export function createWorldMapScene() {
  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(0xcde5f5, 0.0038);

  scene.add(createSkyDome());

  const hemi = new THREE.HemisphereLight(0xbbe0ff, 0x3b6e8c, 0.92);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xfff1d2, 1.45);
  sun.position.set(45, 65, 35);
  scene.add(sun);

  const islandsGroup = new THREE.Group();
  const markersGroup = new THREE.Group();
  const labelsGroup = new THREE.Group();
  const movementsGroup = new THREE.Group();
  const ambientGroup = new THREE.Group();
  scene.add(islandsGroup, markersGroup, labelsGroup, movementsGroup, ambientGroup);

  const guideGroup = new THREE.Group();
  guideGroup.name = "worldVillageGuide";
  guideGroup.visible = false;
  const gold = new THREE.MeshStandardMaterial({ color: 0xf5c84c, roughness: 0.3, metalness: 0.6, emissive: 0x5a410a });
  const arrowCone = new THREE.Mesh(new THREE.ConeGeometry(0.55, 1.2, 6), gold);
  arrowCone.rotation.x = Math.PI;
  arrowCone.position.y = 3.4;
  const arrowStem = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.9, 6), gold);
  arrowStem.position.y = 4.3;
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(1.5, 2.05, 28),
    new THREE.MeshBasicMaterial({ color: 0xf7cf52, transparent: true, opacity: 0.9, side: THREE.DoubleSide })
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.2;
  guideGroup.add(arrowCone, arrowStem, ring);
  scene.add(guideGroup);
  let guideVillageId = null;

  const interactiveMeshes = [];
  const labelSprites = [];
  let ocean = null;
  let builtIslands = false;
  let lastMarkerSig = "";
  let lastMoveSig = "";

  // Ambient animated entities
  const ambientShips = [];
  const seagulls = [];
  const clouds = [];
  const dolphins = [];

  function buildStaticArchipelago(world) {
    if (builtIslands) return;
    builtIslands = true;

    ocean = createWorldOcean(world.islands);
    scene.add(ocean.mesh);

    // 1. Sculpted low-poly islands + island labels + instanced trees & rocks
    const treeMatrices = [];
    const pineMatrices = [];
    const rockMatrices = [];
    const dummy = new THREE.Object3D();

    for (const isl of world.islands) {
      const islMesh = createMiniIslandMesh(isl);
      islandsGroup.add(islMesh);
      interactiveMeshes.push(islMesh);

      const islLabel = createMapLabelSprite(isl.name, "", "#e8dec8", true);
      islLabel.position.set(isl.x, (isl.peak || 3) + 2.0, isl.z - isl.radius * 0.65);
      labelsGroup.add(islLabel);
      labelSprites.push(islLabel);

      const rand = seededRand((isl.seed || 17) * 13);
      for (let t = 0; t < 11; t++) {
        const ang = rand() * Math.PI * 2;
        const rad = (0.25 + rand() * 0.55) * isl.radius;
        const lx = Math.cos(ang) * rad;
        const lz = Math.sin(ang) * rad;
        const h = sampleMiniIslandHeight(isl, lx, lz);
        if (h < 0.6 || h > 2.6) continue;
        dummy.position.set(isl.x + lx, h + 0.45, isl.z + lz);
        dummy.rotation.set(0, rand() * Math.PI, 0);
        const sc = 0.7 + rand() * 0.55;
        dummy.scale.set(sc, sc, sc);
        dummy.updateMatrix();
        if (rand() > 0.45) treeMatrices.push(dummy.matrix.clone());
        else pineMatrices.push(dummy.matrix.clone());
      }
      for (let r = 0; r < 5; r++) {
        const ang = rand() * Math.PI * 2;
        const rad = (0.65 + rand() * 0.32) * isl.radius;
        const lx = Math.cos(ang) * rad;
        const lz = Math.sin(ang) * rad;
        const h = sampleMiniIslandHeight(isl, lx, lz);
        if (h < -0.15) continue;
        dummy.position.set(isl.x + lx, Math.max(0.15, h + 0.15), isl.z + lz);
        dummy.rotation.set(rand(), rand(), rand());
        const sc = 0.45 + rand() * 0.6;
        dummy.scale.set(sc * 1.2, sc * 0.75, sc);
        dummy.updateMatrix();
        rockMatrices.push(dummy.matrix.clone());
      }
    }

    // Add decorative sea reefs/rocks
    for (const rf of REEF_DEFS) {
      dummy.position.set(rf.x, 0.22, rf.z);
      dummy.rotation.set(0.2, rf.x, 0.1);
      dummy.scale.set(rf.scale * 1.3, rf.scale * 0.65, rf.scale);
      dummy.updateMatrix();
      rockMatrices.push(dummy.matrix.clone());
    }

    if (treeMatrices.length > 0) {
      const im = new THREE.InstancedMesh(new THREE.ConeGeometry(0.32, 1.25, 6), MAT.cypress, treeMatrices.length);
      treeMatrices.forEach((m, i) => im.setMatrixAt(i, m));
      islandsGroup.add(im);
    }
    if (pineMatrices.length > 0) {
      const im = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(0.45, 0), MAT.pine, pineMatrices.length);
      pineMatrices.forEach((m, i) => im.setMatrixAt(i, m));
      islandsGroup.add(im);
    }
    if (rockMatrices.length > 0) {
      const im = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(0.55, 0), MAT.stone, rockMatrices.length);
      rockMatrices.forEach((m, i) => im.setMatrixAt(i, m));
      islandsGroup.add(im);
    }

    // 2. Ambient sailing merchant ships between islands
    for (let i = 0; i < 8; i++) {
      const a = world.islands[i % world.islands.length];
      const b = world.islands[(i + 3) % world.islands.length];
      const ship = createMiniShip(MAT.sail);
      ambientGroup.add(ship);
      ambientShips.push({ mesh: ship, a, b, phase: i * 0.14, speed: 0.025 + (i % 3) * 0.008 });
    }

    // 3. Flapping seagulls circling over islands
    for (let i = 0; i < 14; i++) {
      const isl = world.islands[i % world.islands.length];
      const gull = createSeagull();
      ambientGroup.add(gull.root);
      seagulls.push({
        ...gull,
        cx: isl.x,
        cz: isl.z,
        radius: isl.radius * (0.7 + (i % 3) * 0.3),
        height: 5.5 + (i % 4) * 1.4,
        speed: 0.45 + (i % 3) * 0.18,
        phase: i * 1.3,
      });
    }

    // 4. Drifting low-poly Mediterranean clouds
    for (let i = 0; i < 10; i++) {
      const cg = new THREE.Group();
      const puff1 = new THREE.Mesh(new THREE.DodecahedronGeometry(2.6, 0), MAT.cloud);
      puff1.scale.set(1.6, 0.45, 1.0);
      const puff2 = new THREE.Mesh(new THREE.DodecahedronGeometry(1.9, 0), MAT.cloud);
      puff2.position.set(2.0, 0.2, 0.4);
      puff2.scale.set(1.3, 0.42, 0.9);
      cg.add(puff1, puff2);
      cg.position.set(-55 + i * 12, 16 + (i % 3) * 3.5, -45 + ((i * 23) % 90));
      ambientGroup.add(cg);
      clouds.push({ mesh: cg, speed: 0.65 + (i % 3) * 0.25 });
    }

    // 5. Playful Aegean dolphins arching periodically out of open water
    const dolphinSpots = [[11, 16], [-12, -5], [26, -7]];
    for (let i = 0; i < dolphinSpots.length; i++) {
      const d = new THREE.Mesh(new THREE.CapsuleGeometry(0.24, 1.05, 4, 8), MAT.dolphin);
      d.rotation.x = Math.PI / 2;
      ambientGroup.add(d);
      dolphins.push({ mesh: d, cx: dolphinSpots[i][0], cz: dolphinSpots[i][1], phase: i * 2.2 });
    }
  }

  function getIslandElevationAt(world, x, z) {
    let best = 0.6;
    for (const isl of world.islands) {
      const dx = x - isl.x;
      const dz = z - isl.z;
      if (dx * dx + dz * dz < (isl.radius * 1.2) ** 2) {
        best = Math.max(best, sampleMiniIslandHeight(isl, dx, dz));
      }
    }
    return Math.max(0.5, best);
  }

  function addCityMarker(world, kind, id, x, z, model, labelText, subText, dotColor) {
    const y = getIslandElevationAt(world, x, z);
    model.position.set(x, y + 0.05, z);
    markersGroup.add(model);

    const hit = new THREE.Mesh(
      new THREE.BoxGeometry(3.6, 3.6, 3.6),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    hit.position.set(x, y + 1.2, z);
    hit.userData = { mapKind: kind, mapId: id };
    markersGroup.add(hit);
    interactiveMeshes.push(hit);

    if (labelText) {
      const lbl = createMapLabelSprite(labelText, subText, dotColor, false);
      lbl.position.set(x, y + 2.75, z);
      markersGroup.add(lbl);
      labelSprites.push(lbl);
    }
  }

  function movementEndpoints(state, mv) {
    const origin = state.cities[mv.fromCityId] || state.world.aiCities?.[mv.fromAiId] || { x: 0, z: 0 };
    const villages = state.world.villages || [];
    const target =
      (mv.villageId && villages.find((v) => v.id === mv.villageId)) ||
      state.world.aiCities?.[mv.targetId] ||
      state.world.playerCities?.[mv.targetId] ||
      state.cities[mv.toCityId] ||
      (state.world.colonySpots || []).find((s) => s.id === mv.spotId) ||
      (mv.targetId && state.cities[mv.targetId]) ||
      null;
    return { origin, target: target || origin };
  }

  function movementColor(mv, returning) {
    if (returning) return 0xf3d7a1;
    if (mv.kind === "support") return 0x3b8fd4;
    if (mv.kind === "villageTrade" || mv.kind === "villageSupply" || mv.kind === "foundCity" || mv.kind === "villageClaim") return 0xe8b942;
    return 0xe0463a;
  }

  function movementTitle(mv) {
    if (mv.returning) return "Return";
    if (mv.kind === "support") return "Support";
    if (mv.kind === "villageTrade" || mv.kind === "villageSupply") return "Trade";
    if (mv.kind === "foundCity") return "Colony";
    if (mv.kind === "villageClaim") return "Claim";
    if (mv.kind === "villageRaid") return "Raid";
    if (mv.kind === "conquest") return "Conquest";
    return "Attack";
  }

  function makeMoveLabel(text) {
    const canvas = document.createElement("canvas");
    canvas.width = 320;
    canvas.height = 72;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "rgba(12, 24, 40, 0.82)";
    ctx.beginPath();
    ctx.roundRect(8, 8, 304, 56, 16);
    ctx.fill();
    ctx.fillStyle = "#fff6d8";
    ctx.font = "bold 28px sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(text, 160, 38);
    const tex = new THREE.CanvasTexture(canvas);
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false, transparent: true }));
    sp.renderOrder = 20;
    sp.scale.set(3.4, 0.78, 1);
    sp.userData.isMoveLabel = true;
    return sp;
  }

  function createArmyIcon(color) {
    const g = new THREE.Group();
    const mat = new THREE.MeshStandardMaterial({ color, roughness: 0.5 });
    for (const dx of [-0.28, 0.22]) {
      const body = new THREE.Mesh(new THREE.SphereGeometry(0.38, 8, 6), mat);
      body.position.set(dx, 0.28, 0);
      g.add(body);
    }
    const banner = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.7, 0.08), MAT.wood);
    banner.position.set(0, 0.55, 0.1);
    const flag = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.24, 0.04), mat);
    flag.position.set(0.22, 0.78, 0.1);
    g.add(banner, flag);
    return g;
  }

  const clashEffects = [];
  const seenMoves = new Map();

  function spawnClash(x, z) {
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.3, 0.55, 20),
      new THREE.MeshBasicMaterial({ color: 0xffe08a, transparent: true, opacity: 0.95, side: THREE.DoubleSide })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(x, 1.3, z);
    ring.userData.born = performance.now();
    movementsGroup.add(ring);
    clashEffects.push(ring);
  }

  function syncMovements(state, now = Date.now()) {
    const mvs = state.movements || [];
    const sig = mvs.map((m) => `${m.id}:${m.returning ? 1 : 0}`).join("|");

    const live = new Map();
    for (const mv of mvs) live.set(mv.id, mv);
    for (const [id, prev] of seenMoves) {
      const cur = live.get(id);
      if (!cur || (cur.returning && !prev.returning)) {
        const { target } = movementEndpoints(state, prev);
        if (!prev.visualOnly || prev.kind === "villageClaim" || prev.kind === "villageSupply") spawnClash(target.x, target.z);
        else spawnClash(target.x, target.z);
      }
    }
    seenMoves.clear();
    for (const mv of mvs) seenMoves.set(mv.id, { ...mv });

    if (sig !== lastMoveSig) {
      lastMoveSig = sig;
      for (let i = movementsGroup.children.length - 1; i >= 0; i--) {
        const ch = movementsGroup.children[i];
        if (!clashEffects.includes(ch)) movementsGroup.remove(ch);
      }
      for (const mv of mvs) {
        const { origin, target } = movementEndpoints(state, mv);
        const returning = Boolean(mv.returning);
        const color = movementColor(mv, returning);
        const pts = [
          new THREE.Vector3(origin.x, 1.15, origin.z),
          new THREE.Vector3((origin.x + target.x) * 0.5, 2.6, (origin.z + target.z) * 0.5),
          new THREE.Vector3(target.x, 1.15, target.z),
        ];
        const curve = new THREE.QuadraticBezierCurve3(pts[0], pts[1], pts[2]);
        const line = new THREE.Group();
        const dashMat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: returning ? 0.72 : 1, depthTest: false });
        const samples = curve.getPoints(36);
        for (let i = 0; i < samples.length - 1; i += 2) {
          const a = samples[i];
          const b = samples[i + 1];
          const len = Math.max(0.18, a.distanceTo(b) * 0.92);
          const dash = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.08, len), dashMat);
          dash.position.copy(a).lerp(b, 0.5);
          dash.lookAt(b);
          dash.renderOrder = 4;
          line.add(dash);
        }
        const icon = mv.isSea ? createMiniShip(new THREE.MeshStandardMaterial({ color })) : createArmyIcon(color);
        const label = makeMoveLabel(movementTitle(mv));
        icon.userData = { mv, curve, label };
        movementsGroup.add(line, icon, label);
      }
    }

    for (const obj of movementsGroup.children) {
      if (!obj.userData?.mv) continue;
      const { mv, curve, label } = obj.userData;
      const start = mv.returning ? mv.arrivesAt : mv.departedAt;
      const end = mv.returning ? mv.returnsAt : mv.arrivesAt;
      let t = (now - start) / Math.max(1000, end - start);
      t = THREE.MathUtils.clamp(t, 0, 1);
      const pos = curve.getPoint(mv.returning ? 1 - t : t);
      obj.position.set(pos.x, mv.isSea ? 0.45 : 1.15, pos.z);
      obj.scale.setScalar(1.6);
      if (label) {
        const left = Math.max(0, Math.ceil(((end || now) - now) / 1000));
        const loot = mv.returning && mv.loot ? ` · loot ${Math.round((mv.loot.wood || 0) + (mv.loot.stone || 0) + (mv.loot.silver || 0))}` : "";
        const text = `${movementTitle(mv)} ${left}s${loot}`;
        if (label.userData.text !== text) {
          label.userData.text = text;
          const fresh = makeMoveLabel(text);
          label.material.map = fresh.material.map;
          label.material.needsUpdate = true;
        }
        label.position.set(pos.x, 3.4, pos.z);
      }
    }

    const tnow = performance.now();
    for (let i = clashEffects.length - 1; i >= 0; i--) {
      const fx = clashEffects[i];
      const age = (tnow - fx.userData.born) / 900;
      if (age >= 1) {
        movementsGroup.remove(fx);
        clashEffects.splice(i, 1);
      } else {
        fx.scale.setScalar(1 + age * 2.4);
        fx.material.opacity = 0.95 * (1 - age);
      }
    }
  }

  function sync(state) {
    const world = state.world;
    if (!world) return;
    buildStaticArchipelago(world);

    const sig =
      Object.keys(state.cities).join(",") +
      "|" +
      Object.keys(world.aiCities || {}).join(",") +
      "|" +
      Object.keys(world.playerCities || {}).join(",") +
      "|" +
      (state.social?.playerAllianceId || "") +
      "|" +
      world.colonySpots.map((s) => s.claimedBy || "").join(",") +
      "|" +
      (world.villages || []).map((v) => `${v.id}:${v.level}:${Math.round(v.mood)}:${v.upgrade ? 1 : 0}:${v.owner || ""}`).join(",") +
      "|" +
      (world.villageSpots || []).map((sp) => `${sp.id}:${sp.claimedBy || ""}`).join(",") +
      "|" +
      (state.wonders?.unlocked ? "U" : "L") +
      "|" +
      Object.values(state.wonders?.sites || {}).map((w) => `${w.stage}:${w.ownerAllianceId || ""}`).join(",");
    if (sig === lastMarkerSig) return;
    lastMarkerSig = sig;

    while (markersGroup.children.length > 0) markersGroup.remove(markersGroup.children[0]);
    // Keep only island meshes in interactiveMeshes & island labels in labelSprites
    interactiveMeshes.length = 0;
    for (const child of islandsGroup.children) {
      if (child.userData?.mapKind === "island") interactiveMeshes.push(child);
    }
    labelSprites.length = 0;
    for (const child of labelsGroup.children) labelSprites.push(child);

    // Player-owned cities (Gold)
    for (const city of Object.values(state.cities)) {
      const pts = Object.values(city.buildings || {}).reduce((s, b) => s + (b.level || 0) * 60, 0);
      const model = createMiniCityModel(MAT.player, pts, city.buildings?.wall?.level ?? 0);
      addCityMarker(world, "playerCity", city.id, city.x ?? -1.5, city.z ?? 1.2, model, city.name, `You · ${pts} pts`, "#e8b942");
    }

    // Rival human player cities (Royal Purple or Ally Blue)
    for (const rp of Object.values(world.playerCities || {})) {
      const isAlly = state.social?.playerAllianceId && rp.allianceId === state.social.playerAllianceId;
      const model = createMiniCityModel(isAlly ? MAT.ally : MAT.rivalPlayer, rp.points || 400, rp.wallLevel || 0);
      addCityMarker(world, "rivalPlayer", rp.id, rp.x, rp.z, model, rp.name, `${rp.owner} · ${rp.points} pts`, isAlly ? "#3b8fd4" : "#9b4dca");
    }

    // AI rival cities (Crimson or Ally Blue)
    for (const ai of Object.values(world.aiCities || {})) {
      const isAlly = state.social?.playerAllianceId && ai.allianceId === state.social.playerAllianceId;
      const model = createMiniCityModel(isAlly ? MAT.ally : MAT.ai, ai.points || 500, ai.wallLevel || 0);
      addCityMarker(world, "aiCity", ai.id, ai.x, ai.z, model, ai.name, `${ai.owner} · ${ai.points} pts`, isAlly ? "#3b8fd4" : "#d94538");
    }

    // Farming villages (Green hut clusters + wheat fields)
    for (const v of world.villages || []) {
      const model = createMiniVillageModel(v.level);
      const badge = createVillageMedallion();
      badge.position.set(0, 1.55, 0);
      model.add(badge);
      addCityMarker(
        world,
        "village",
        v.id,
        v.x,
        v.z,
        model,
        v.name,
        `Lv.${v.level} · ${v.owner === "self" ? "Yours" : v.owner ? "Held" : "Unowned"} · Mood ${Math.round(v.mood)}%`,
        "#3ca35b"
      );
    }

    for (const spot of world.villageSpots || []) {
      if (spot.claimedBy) continue;
      const g = new THREE.Group();
      const ring = new THREE.Mesh(new THREE.RingGeometry(0.55, 0.78, 18), new THREE.MeshBasicMaterial({ color: 0xf0d27a, side: THREE.DoubleSide }));
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.08;
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 0.7, 6), MAT.wood);
      post.position.y = 0.35;
      g.add(ring, post);
      addCityMarker(world, "villageSpot", spot.id, spot.x, spot.z, g, spot.name, "Empty village spot", "#e8b942");
    }

    // Unclaimed colony spots (Cyan pier beacon)
    for (const spot of world.colonySpots || []) {
      if (!spot.claimedBy) {
        const g = new THREE.Group();
        const dock = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.16, 1.3), MAT.wood);
        dock.position.y = 0.12;
        const beacon = new THREE.Mesh(new THREE.OctahedronGeometry(0.45, 0), MAT.spot);
        beacon.position.y = 0.95;
        g.add(dock, beacon);
        addCityMarker(world, "colonySpot", spot.id, spot.x, spot.z, g, spot.name, "Colony Site", "#3bc2d6");
      }
    }

    if (state.wonders?.unlocked) {
      for (const def of WONDER_DEFS) {
        const site = state.wonders.sites?.[def.id];
        const isl = world.islands.find((i) => i.id === def.islandId);
        if (!site || !isl) continue;
        const model = createWonderModel(def.id, site.stage);
        model.name = "wonder:" + def.id;
        const owner = site.ownerAllianceName || "Unclaimed";
        addCityMarker(world, "wonder", def.id, isl.x + 2.4, isl.z - 2.2, model,
          def.name, "Stage " + site.stage + "/" + WONDER_CONFIG.maxStage + " · " + owner, "#f7cf52");
      }
    }
  }

  function update(elapsedSec, camera, state) {
    if (guideGroup.visible) {
      const bounce = Math.sin(elapsedSec * 5.2) * 0.35;
      arrowCone.position.y = 3.4 + bounce;
      arrowStem.position.y = 4.3 + bounce;
      arrowCone.rotation.y = elapsedSec * 1.8;
      const rs = 1 + Math.sin(elapsedSec * 4.5) * 0.14;
      ring.scale.set(rs, rs, 1);
    }
    if (ocean) ocean.material.uniforms.uTime.value = elapsedSec;
    if (state) syncMovements(state, Date.now());

    // Scale labels smoothly with camera zoom so they stay crisp without cluttering
    if (camera) {
      for (const sp of labelSprites) {
        const d = camera.position.distanceTo(sp.position);
        const factor = THREE.MathUtils.clamp(d / 46, 0.65, 1.45);
        const [bw, bh] = sp.userData.baseScale || [5, 1.2];
        sp.scale.set(bw * factor, bh * factor, 1);
      }
    }

    // Ambient cruising ships
    for (const s of ambientShips) {
      const t = (elapsedSec * s.speed + s.phase) % 2;
      const u = t <= 1 ? t : 2 - t;
      const x = THREE.MathUtils.lerp(s.a.x, s.b.x, u);
      const z = THREE.MathUtils.lerp(s.a.z, s.b.z, u);
      s.mesh.position.set(x, 0.18 + Math.sin(elapsedSec * 2.5 + s.phase * 10) * 0.08, z);
      s.mesh.rotation.y = Math.atan2(s.b.x - s.a.x, s.b.z - s.a.z) + (t > 1 ? Math.PI : 0);
    }

    // Circling flapping seagulls
    for (const g of seagulls) {
      const a = elapsedSec * g.speed + g.phase;
      g.root.position.set(
        g.cx + Math.cos(a) * g.radius,
        g.height + Math.sin(elapsedSec * 1.4 + g.phase) * 0.4,
        g.cz + Math.sin(a) * g.radius
      );
      g.root.rotation.y = -a;
      const flap = Math.sin(elapsedSec * 7.5 + g.phase) * 0.45;
      g.wL.rotation.z = flap;
      g.wR.rotation.z = -flap;
    }

    // Drifting clouds
    for (const c of clouds) {
      c.mesh.position.x += c.speed * 0.016;
      if (c.mesh.position.x > 68) c.mesh.position.x = -68;
    }

    // Playful leaping dolphins
    for (const d of dolphins) {
      const cyc = (elapsedSec * 0.42 + d.phase) % 4.0;
      if (cyc < 1.2) {
        const p = cyc / 1.2; // 0..1 arc
        d.mesh.visible = true;
        d.mesh.position.set(d.cx + (p - 0.5) * 3.8, Math.sin(p * Math.PI) * 1.15 - 0.25, d.cz);
        d.mesh.rotation.z = (0.5 - p) * 1.3;
      } else {
        d.mesh.visible = false;
      }
    }
  }

  return {
    scene,
    sync,
    update,
    getInteractiveMeshes: () => interactiveMeshes,
    getMovementFocus: (state, movementId) => {
      const mv = (state.movements || []).find((m) => m.id === movementId);
      if (!mv) return null;
      const { origin, target } = movementEndpoints(state, mv);
      return { x: (origin.x + target.x) / 2, z: (origin.z + target.z) / 2 };
    },
    setGuideVillage: (state, villageId) => {
      guideVillageId = villageId || null;
      if (!guideVillageId) {
        guideGroup.visible = false;
        return null;
      }
      const v = state.world?.villages?.find((x) => x.id === guideVillageId);
      if (!v) {
        guideGroup.visible = false;
        return null;
      }
      const y = getIslandElevationAt(state.world, v.x, v.z);
      guideGroup.position.set(v.x, y + 0.05, v.z);
      guideGroup.visible = true;
      return { x: v.x, z: v.z };
    },
    getVillagePosition: (state, villageId) => {
      const v = state.world?.villages?.find((x) => x.id === villageId);
      return v ? { x: v.x, z: v.z } : null;
    },
  };
}
