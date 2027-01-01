import * as THREE from "three";
import { LANDMARK_DEFS } from "../game/data/landmarks.js";

function makeLandmarkBadge(lms) {
  const c = document.createElement("canvas");
  c.width = 128 * lms.length; c.height = 128;
  const ctx = c.getContext("2d");
  lms.forEach((l, i) => {
    ctx.beginPath();
    ctx.arc(64 + i * 128, 64, 56, 0, Math.PI * 2);
    ctx.fillStyle = "#f4e3b2";
    ctx.fill();
    ctx.lineWidth = 8;
    ctx.strokeStyle = "#b8862f";
    ctx.stroke();
    ctx.font = "64px serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(LANDMARK_DEFS[l.id]?.icon || "🏛️", 64 + i * 128, 70);
  });
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false }));
  sp.scale.set(1.6 * lms.length, 1.6, 1);
  sp.renderOrder = 20;
  return sp;
}
import { createUnitModel, pickDominantUnit } from "./units.js";
import { WONDER_DEFS, WONDER_CONFIG } from "../game/data/wonders.js";
import { REEF_DEFS, sampleIslandHeight, getIslandCoastRadius, getIslandWater, islandLocalOffset } from "../game/world.js";
import { ISLAND_ARCHETYPES, formatIslandEffects } from "../game/data/islands.js";
import { getVillageTradeRatio } from "../game/data/villages.js";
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
  return sampleIslandHeight(isl, dx, dz);
}

function createSkyDome() {
  const geo = new THREE.SphereGeometry(800, 20, 12);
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
  const geo = new THREE.PlaneGeometry(1400, 1400, 160, 160);
  geo.rotateX(-Math.PI / 2);
  const depthTex = createArchipelagoDepthTexture(islands, 280, 224);

  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uDepthMap: { value: depthTex },
      uMapSize: { value: 280.0 },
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
        float fogDensity = 0.0026 * min(1.0, pow(80.0 / max(cameraPosition.y, 1.0), 1.6));
        float fog = 1.0 - exp(-pow(dist * fogDensity, 2.0));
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
  let geo;
  const tr = isl.terrain;
  if (tr) {
    // Polar grid follows the exact shared coastline, even around bays and sandbars.
    const angular = 96;
    const rings = [0.04, 0.09, 0.15, 0.21, 0.27, 0.33, 0.39, 0.45, 0.50, 0.55, 0.60, 0.65, 0.70, 0.75, 0.80, 0.84, 0.88, 0.91, 0.94, 0.965, 0.985, 1, 1.04, 1.09, 1.14, 1.18];
    const positions = [0, sampleMiniIslandHeight(isl, 0, 0), 0];
    const indices = [];
    for (let j = 0; j < rings.length; j++) {
      for (let i = 0; i < angular; i++) {
        const a = (i / angular) * Math.PI * 2;
        const r = getIslandCoastRadius(isl, a) * rings[j];
        const x = Math.cos(a) * r, z = Math.sin(a) * r;
        positions.push(x, sampleMiniIslandHeight(isl, x, z), z);
      }
    }
    for (let i = 0; i < angular; i++) {
      indices.push(0, 1 + ((i + 1) % angular), 1 + i);
    }
    for (let j = 0; j < rings.length - 1; j++) {
      for (let i = 0; i < angular; i++) {
        const a = 1 + j * angular + i;
        const b = 1 + j * angular + ((i + 1) % angular);
        const c = a + angular;
        const d = b + angular;
        indices.push(a, b, c, b, d, c);
      }
    }
    geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    geo.setIndex(indices);
  } else {
    const size = isl.radius * 2.65;
    geo = new THREE.PlaneGeometry(size, size, 30, 30);
    geo.rotateX(-Math.PI / 2);
  }

  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const look = ISLAND_ARCHETYPES[isl.archetype]?.look;
  const cSand = new THREE.Color(look ? look.sand : 0xe6cf9e);
  const cGrass = new THREE.Color(look ? look.low : 0x619647);
  const cOlive = new THREE.Color(look ? look.high : 0x4a7b3b);
  const cRock = new THREE.Color(look ? look.rock : 0x8e867a);
  const cPeak = new THREE.Color(look ? look.peak : 0xc4baa9);
  const tmp = new THREE.Color();

  for (let i = 0; i < pos.count; i++) {
    const lx = pos.getX(i);
    const lz = pos.getZ(i);
    const y = tr ? pos.getY(i) : sampleMiniIslandHeight(isl, lx, lz);
    pos.setY(i, y);

    if (look) {
      const t = Math.hypot(lx, lz) / getIslandCoastRadius(isl, Math.atan2(lz, lx));
      if (getIslandWater(isl, lx, lz) > 0.35 && t < 1) {
        tmp.set(0x3f9fb5);
      } else if (isl.archetype === "windswept" && t > 0.91) {
        tmp.copy(cRock).lerp(cGrass, Math.max(0, Math.min(1, (0.96 - t) / 0.05)));
      } else if (t > 0.93 || y < 0.43) {
        tmp.copy(cSand);
      } else if (t > 0.88) {
        tmp.copy(cSand).lerp(cGrass, (0.93 - t) / 0.05);
      } else if (isl.archetype === "forest") {
        tmp.copy(cGrass).lerp(cOlive, THREE.MathUtils.clamp((y - 1) / 2.2, 0, 1));
      } else if (isl.archetype === "plains") {
        const rot = tr.rotation;
        const u = lx * Math.cos(rot) + lz * Math.sin(rot);
        const v = -lx * Math.sin(rot) + lz * Math.cos(rot);
        const fx = Math.floor(u / 3.4), fz = Math.floor(v / 4.2);
        const patch = Math.abs((fx * 7 + fz * 3) % 4);
        tmp.copy(cGrass).lerp(cOlive, patch / 5);
        if (patch === 3) tmp.lerp(new THREE.Color(0x8fa64b), 0.45);
      } else if (isl.archetype === "volcanic") {
        if (y < 2.0) tmp.copy(cGrass).lerp(cOlive, THREE.MathUtils.clamp(y - 0.6, 0, 1));
        else tmp.copy(cRock).lerp(cPeak, THREE.MathUtils.clamp((y - 2) / 4, 0, 1));
      } else if (isl.archetype === "windswept") {
        tmp.copy(cGrass).lerp(cOlive, THREE.MathUtils.clamp((y - 1.4) / 3, 0, 1));
      } else if (isl.archetype === "sacred") {
        tmp.copy(cGrass).lerp(cOlive, THREE.MathUtils.clamp((y - 1) / 3, 0, 1));
      } else if (y < 2.5) {
        tmp.copy(cGrass).lerp(cOlive, THREE.MathUtils.clamp((y - 0.6) / 1.9, 0, 1));
      } else if (y < 3.1) {
        tmp.copy(cOlive).lerp(cRock, (y - 2.5) / 0.6);
      } else {
        tmp.copy(cRock).lerp(cPeak, Math.min(1, (y - 3.1) / 2.6));
      }
    } else if (y < 0.48) tmp.copy(cSand);
    else if (y < 1.35) tmp.copy(cSand).lerp(cGrass, (y - 0.48) / 0.87);
    else if (y < 3.1) tmp.copy(cGrass).lerp(cOlive, (y - 1.35) / 1.75);
    else tmp.copy(cRock).lerp(cPeak, Math.min(1, (y - 3.1) / 2.6));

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

const islandSmoke = [];

function addIslandLandmarks(isl, group, world) {
  const tr = isl.terrain;
  if (!tr) return;
  const root = new THREE.Group();
  root.position.set(isl.x, 0, isl.z);
  group.add(root);
  const mesh = (geo, mat, x, y, z) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    root.add(m);
    return m;
  };

  // Rivers and lakes follow the shared terrain depression.
  if (tr.water) {
    const terrain = group.children.find((c) => c.userData?.mapKind === "island" && c.userData.mapId === isl.id);
    if (terrain) {
      const p = terrain.geometry.attributes.position;
      const idx = terrain.geometry.index.array;
      const verts = [];
      for (let k = 0; k < idx.length; k += 3) {
        const ids = [idx[k], idx[k + 1], idx[k + 2]];
        const cx = ids.reduce((s, i) => s + p.getX(i), 0) / 3;
        const cz = ids.reduce((s, i) => s + p.getZ(i), 0) / 3;
        if (getIslandWater(isl, cx, cz) > 0.18 && Math.hypot(cx, cz) < getIslandCoastRadius(isl, Math.atan2(cz, cx))) {
          for (const i of ids) verts.push(p.getX(i), p.getY(i) + 0.16, p.getZ(i));
        }
      }
      if (verts.length) {
        const g = new THREE.BufferGeometry();
        g.setAttribute("position", new THREE.Float32BufferAttribute(verts, 3));
        g.computeVertexNormals();
        mesh(g, new THREE.MeshStandardMaterial({ color: 0x3b9fbc, roughness: 0.3, metalness: 0.1, side: THREE.DoubleSide }), 0, 0, 0);
      }
    }
  }

  if (isl.archetype === "volcanic") {
    const f = tr.features.find((x) => x.type === "volcano");
    if (f) {
      const o = islandLocalOffset(isl, f.u, f.v);
      const h = sampleIslandHeight(isl, o.x, o.z);
      const lava = mesh(new THREE.CylinderGeometry(isl.radius * f.length * 0.15, isl.radius * f.length * 0.12, 0.18, 12),
        new THREE.MeshBasicMaterial({ color: 0xff7a24 }), o.x, h + 0.10, o.z);
      lava.scale.z = 0.9;
      for (let i = 0; i < 7; i++) {
        const puff = mesh(new THREE.DodecahedronGeometry(1, 1),
          new THREE.MeshStandardMaterial({ color: 0x777471, transparent: true, opacity: 0.55, depthWrite: false, roughness: 1 }),
          o.x, h + 1, o.z);
        islandSmoke.push({ puff, phase: i / 7, x: o.x, y: h + 0.5, z: o.z });
      }
    }
  }

  if (isl.archetype === "sacred") {
    const f = tr.features[0];
    const candidates = [islandLocalOffset(isl, f.u, f.v)];
    // Choose the clearest point on top of the temple hill.
    candidates.sort((a, b) => {
      const clearance = (p) => Math.min(99, ...world.villages.filter((v) => v.islandId === isl.id).map((v) => Math.hypot(v.x - isl.x - p.x, v.z - isl.z - p.z)));
      return clearance(b) - clearance(a);
    });
    for (let i = 0; i < 12; i++) {
      const a = i * Math.PI / 6;
      const p = islandLocalOffset(isl, f.u + Math.cos(a) * 0.10, f.v + Math.sin(a) * 0.10);
      candidates.push(p);
    }
    let best = candidates[0], score = -Infinity;
    for (const p of candidates) {
      const clear = Math.min(4, ...world.villages.filter((v) => v.islandId === isl.id).map((v) => Math.hypot(v.x - isl.x - p.x, v.z - isl.z - p.z)));
      const sc = clear * 2 + sampleIslandHeight(isl, p.x, p.z) * 0.35;
      if (sc > score) { score = sc; best = p; }
    }
    const temple = new THREE.Group();
    temple.position.set(best.x, sampleIslandHeight(isl, best.x, best.z) - 0.1, best.z);
    temple.rotation.y = -tr.rotation;
    root.add(temple);
    const add = (geo, mat, x, y, z) => {
      const m = new THREE.Mesh(geo, mat);
      m.position.set(x, y, z);
      temple.add(m);
      return m;
    };
    add(new THREE.BoxGeometry(3.4, 0.35, 2.5), MAT.marble, 0, 0.1, 0);
    add(new THREE.BoxGeometry(3.0, 0.2, 2.1), MAT.marble, 0, 0.35, 0);
    for (let x = -1; x <= 1; x++) {
      for (const z of [-0.75, 0.75]) add(new THREE.CylinderGeometry(0.13, 0.16, 1.35, 8), MAT.marble, x * 1.15, 1.1, z);
    }
    const roof = add(new THREE.CylinderGeometry(0.01, 2.05, 0.85, 4), MAT.player, 0, 2.15, 0);
    roof.rotation.y = Math.PI / 4;
    roof.scale.set(1.15, 1, 0.82);
    add(new THREE.BoxGeometry(3.05, 0.2, 2.15), MAT.marble, 0, 1.8, 0);
  }

  if (isl.archetype === "silver" || isl.archetype === "marble") {
    const rand = seededRand(tr.noiseSeed);
    const count = isl.archetype === "silver" ? 4 : 2;
    let placed = 0;
    for (let i = 0; i < 80 && placed < count; i++) {
      const a = rand() * Math.PI * 2;
      const t = 0.55 + rand() * 0.25;
      const r = getIslandCoastRadius(isl, a) * t;
      const x = Math.cos(a) * r, z = Math.sin(a) * r;
      if (getIslandWater(isl, x, z) > 0.05) continue;
      if ([...world.villages, ...world.colonySpots].some((p) => p.islandId === isl.id && Math.hypot(p.x - isl.x - x, p.z - isl.z - z) < 1.8)) continue;
      const mine = new THREE.Group();
      mine.position.set(x, sampleIslandHeight(isl, x, z) - 0.15, z);
      mine.rotation.y = Math.PI / 2 - a;
      root.add(mine);
      const rockMat = isl.archetype === "silver" ? SILVER_ROCK : MARBLE_ROCK;
      const mound = new THREE.Mesh(new THREE.DodecahedronGeometry(1.25, 0), rockMat);
      mound.scale.set(1.3, 0.95, 0.8);
      mound.position.y = 0.45;
      mine.add(mound);
      if (isl.archetype === "silver") {
        const entrance = new THREE.Mesh(new THREE.BoxGeometry(0.9, 1.05, 0.15), MINE_DARK);
        entrance.position.set(0, 0.45, 1.0);
        mine.add(entrance);
        for (const sx of [-0.55, 0.55]) {
          const post = new THREE.Mesh(new THREE.BoxGeometry(0.16, 1.25, 0.2), MAT.wood);
          post.position.set(sx, 0.5, 1.1);
          mine.add(post);
        }
        const beam = new THREE.Mesh(new THREE.BoxGeometry(1.35, 0.18, 0.22), MAT.wood);
        beam.position.set(0, 1.12, 1.1);
        mine.add(beam);
        for (let c = 0; c < 3; c++) {
          const crystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.35, 0), SILVER_ORE);
          crystal.position.set(-0.8 + c * 0.8, 1.05 + (c % 2) * 0.25, 0.35);
          crystal.scale.y = 1.6;
          mine.add(crystal);
        }
      } else {
        for (let c = 0; c < 3; c++) {
          const block = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.45, 0.5), MAT.marble);
          block.position.set(-0.8 + c * 0.8, 0.2, 1.1);
          block.rotation.y = c * 0.4;
          mine.add(block);
        }
      }
      placed++;
    }
  }

  // Rectangular golden fields make the fertile plains readable from above.
  if (isl.archetype === "plains") {
    const rand = seededRand(tr.noiseSeed + 3);
    const mats = [
      new THREE.MeshStandardMaterial({ color: 0xe8c65b, roughness: 1, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }),
      new THREE.MeshStandardMaterial({ color: 0xc9a33c, roughness: 1, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }),
      new THREE.MeshStandardMaterial({ color: 0xa9ae4d, roughness: 1, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }),
    ];
    for (let f = 0; f < 22; f++) {
      const a = rand() * Math.PI * 2;
      const r = getIslandCoastRadius(isl, a) * Math.sqrt(rand()) * 0.76;
      const cx = Math.cos(a) * r, cz = Math.sin(a) * r;
      if (getIslandWater(isl, cx, cz) > 0.05) continue;
      const verts = [];
      const w = 2.6 + rand() * 1.6, d = 2.0 + rand() * 1.3;
      const point = (u, v) => {
        const x = cx + u * Math.cos(tr.rotation) - v * Math.sin(tr.rotation);
        const z = cz + u * Math.sin(tr.rotation) + v * Math.cos(tr.rotation);
        return [x, sampleIslandHeight(isl, x, z) + 0.06, z];
      };
      for (let row = 0; row < 4; row++) {
        const v0 = -d / 2 + (row / 4) * d;
        const v1 = v0 + d / 4 * 0.78;
        for (let col = 0; col < 3; col++) {
          const u0 = -w / 2 + col / 3 * w, u1 = -w / 2 + (col + 1) / 3 * w;
          const pts = [point(u0, v0), point(u1, v0), point(u0, v1), point(u1, v1)];
          if (pts.some((p) => Math.hypot(p[0], p[2]) > getIslandCoastRadius(isl, Math.atan2(p[2], p[0])) * 0.88 || getIslandWater(isl, p[0], p[2]) > 0.05)) continue;
          verts.push(...pts[0], ...pts[2], ...pts[1], ...pts[1], ...pts[2], ...pts[3]);
        }
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.Float32BufferAttribute(verts, 3));
      g.computeVertexNormals();
      mesh(g, mats[f % mats.length], 0, 0, 0);
    }
  }
}

const SILVER_ROCK = new THREE.MeshStandardMaterial({ color: 0x77838b, roughness: 0.9, flatShading: true });
const MARBLE_ROCK = new THREE.MeshStandardMaterial({ color: 0xe5dfd0, roughness: 0.8, flatShading: true });
const MINE_DARK = new THREE.MeshBasicMaterial({ color: 0x211e1c });
const SILVER_ORE = new THREE.MeshStandardMaterial({ color: 0xe4edf2, roughness: 0.3, metalness: 0.65, flatShading: true });

function drawLabelCanvas(text, subtext, dotColor, mode) {
  const canvas = document.createElement("canvas");
  if (mode === "island") {
    canvas.width = 256; canvas.height = 50;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "rgba(12, 30, 50, 0.56)";
    ctx.beginPath(); ctx.roundRect(18, 5, 220, 40, 12); ctx.fill();
    ctx.fillStyle = "#e8dec8";
    ctx.font = "600 21px -apple-system, BlinkMacSystemFont, Segoe UI, sans-serif";
    ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.fillText(text, 128, 26);
  } else if (mode === "islandTrait") {
    canvas.width = 320; canvas.height = 94;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "rgba(12, 30, 50, 0.90)";
    ctx.strokeStyle = dotColor; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.roundRect(4, 4, 312, 86, 16); ctx.fill(); ctx.stroke();
    ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.fillStyle = "#fff5dc";
    ctx.font = "bold 27px -apple-system, BlinkMacSystemFont, Segoe UI, sans-serif";
    ctx.fillText(text, 160, 30, 296);
    const parts = String(subtext).split(" · ");
    ctx.fillStyle = dotColor;
    if (parts.length > 2) {
      ctx.font = "bold 25px -apple-system, BlinkMacSystemFont, Segoe UI, sans-serif";
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      canvas.height = 122;
      ctx.fillStyle = "rgba(12, 30, 50, 0.90)";
      ctx.strokeStyle = dotColor; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.roundRect(4, 4, 312, 114, 16); ctx.fill(); ctx.stroke();
      ctx.textAlign = "center"; ctx.textBaseline = "middle";
      ctx.fillStyle = "#fff5dc";
      ctx.font = "bold 27px -apple-system, BlinkMacSystemFont, Segoe UI, sans-serif";
      ctx.fillText(text, 160, 28, 296);
      ctx.fillStyle = dotColor;
      ctx.font = "600 23px -apple-system, BlinkMacSystemFont, Segoe UI, sans-serif";
      ctx.fillText(parts.slice(0, 2).join(" · "), 160, 61, 296);
      ctx.fillText(parts.slice(2).join(" · "), 160, 91, 296);
    } else {
      ctx.font = "600 24px -apple-system, BlinkMacSystemFont, Segoe UI, sans-serif";
      ctx.fillText(subtext, 160, 64, 296);
    }
  } else if (mode === "compact") {
    canvas.width = 224; canvas.height = 48;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "rgba(13, 30, 50, 0.9)";
    ctx.strokeStyle = dotColor; ctx.lineWidth = 3.5;
    ctx.beginPath(); ctx.roundRect(6, 5, 212, 38, 12); ctx.fill(); ctx.stroke();
    ctx.fillStyle = dotColor;
    ctx.beginPath(); ctx.arc(26, 24, 7, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#f8f2e4";
    ctx.font = "bold 20px -apple-system, BlinkMacSystemFont, Segoe UI, sans-serif";
    ctx.textAlign = "left"; ctx.textBaseline = "middle";
    ctx.fillText(String(text).slice(0, 18), 40, 25);
  } else {
    canvas.width = 320; canvas.height = 74;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "rgba(13, 30, 50, 0.92)";
    ctx.strokeStyle = dotColor; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.roundRect(8, 6, 304, 62, 16); ctx.fill(); ctx.stroke();
    ctx.fillStyle = dotColor;
    ctx.beginPath(); ctx.arc(32, 37, 9, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#f8f2e4";
    ctx.font = "bold 22px -apple-system, BlinkMacSystemFont, Segoe UI, sans-serif";
    ctx.textAlign = "left"; ctx.textBaseline = "middle";
    ctx.fillText(String(text).slice(0, 17), 50, 27);
    ctx.fillStyle = "#d9c79c";
    ctx.font = "600 16px -apple-system, BlinkMacSystemFont, Segoe UI, sans-serif";
    ctx.fillText(String(subtext || "").slice(0, 28), 50, 50);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

function createMapLabelSprite(text, subtext, dotColor = "#e8b942", isIsland = false, priority = 50) {
  if (isIsland && subtext) {
    const tex = drawLabelCanvas(text, subtext, dotColor, "islandTrait");
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false }));
    sprite.renderOrder = 14;
    const scale = [8.4, 8.4 * 94 / 320];
    sprite.userData = { baseScale: scale, fullTex: tex, compactTex: tex, fullScale: scale, compactScale: scale, isIsland: true, islandTrait: true, priority: 80, mode: "full", text, subtext };
    sprite.scale.set(scale[0], scale[1], 1);
    return sprite;
  }
  const fullTex = drawLabelCanvas(text, subtext, dotColor, isIsland ? "island" : "full");
  const compactTex = isIsland ? fullTex : drawLabelCanvas(text, subtext, dotColor, "compact");
  const fullScale = isIsland ? [4.8, 0.94] : [5.5, 1.28];
  const compactScale = isIsland ? [4.8, 0.94] : [3.7, 0.8];
  const mat = new THREE.SpriteMaterial({ map: fullTex, transparent: true, depthTest: false });
  const sprite = new THREE.Sprite(mat);
  sprite.renderOrder = isIsland ? 5 : 12;
  sprite.userData = {
    baseScale: fullScale, fullTex, compactTex, fullScale, compactScale,
    isIsland, priority: isIsland ? 20 : priority, mode: "full",
  };
  sprite.scale.set(fullScale[0], fullScale[1], 1);
  return sprite;
}

function createMoveBadgeSprite(mv, returning) {
  const canvas = document.createElement("canvas");
  canvas.width = 112; canvas.height = 112;
  const ctx = canvas.getContext("2d");
  const ringColor = returning ? "#ffe3a3"
    : mv.kind === "support" ? "#4fb3ff"
    : (mv.kind === "villageTrade" || mv.kind === "villageDelivery" || mv.kind === "villageSupply" || mv.kind === "foundCity" || mv.kind === "villageClaim") ? "#ffd24c"
    : "#ff5a47";
  ctx.beginPath(); ctx.arc(56, 56, 48, 0, Math.PI * 2); ctx.fillStyle = "#ffffff"; ctx.fill();
  ctx.beginPath(); ctx.arc(56, 56, 43, 0, Math.PI * 2); ctx.fillStyle = "#0f2036"; ctx.fill();
  ctx.lineWidth = 6; ctx.strokeStyle = ringColor;
  ctx.beginPath(); ctx.arc(56, 56, 38, 0, Math.PI * 2); ctx.stroke();
  ctx.fillStyle = "#fff9ec"; ctx.strokeStyle = "#fff9ec"; ctx.lineCap = "round"; ctx.lineJoin = "round";
  if (mv.isSea) {
    ctx.beginPath(); ctx.moveTo(24, 66); ctx.lineTo(88, 66); ctx.lineTo(78, 78); ctx.lineTo(34, 78); ctx.closePath(); ctx.fill();
    ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(56, 30); ctx.lineTo(56, 66); ctx.stroke();
    ctx.fillStyle = ringColor; ctx.beginPath(); ctx.moveTo(56, 32); ctx.quadraticCurveTo(78, 46, 56, 60); ctx.closePath(); ctx.fill();
  } else if (returning) {
    ctx.beginPath(); ctx.arc(56, 62, 16, 0, Math.PI * 2); ctx.fill(); ctx.fillRect(48, 40, 16, 8);
    ctx.strokeStyle = ringColor; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.moveTo(36, 34); ctx.lineTo(70, 34); ctx.moveTo(46, 25); ctx.lineTo(36, 34); ctx.lineTo(46, 43); ctx.stroke();
  } else if (mv.kind === "support") {
    ctx.lineWidth = 5; ctx.beginPath(); ctx.arc(56, 56, 20, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = ringColor; ctx.beginPath(); ctx.moveTo(56, 41); ctx.lineTo(66, 66); ctx.lineTo(56, 60); ctx.lineTo(46, 66); ctx.closePath(); ctx.fill();
  } else if (mv.kind === "villageTrade" || mv.kind === "villageDelivery" || mv.kind === "villageSupply" || mv.kind === "villageClaim" || mv.kind === "foundCity") {
    ctx.fillStyle = ringColor; ctx.beginPath(); ctx.ellipse(56, 60, 16, 18, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillRect(48, 34, 16, 10); ctx.fillRect(44, 30, 24, 5);
  } else {
    ctx.lineWidth = 6; ctx.beginPath(); ctx.moveTo(34, 76); ctx.lineTo(76, 34); ctx.moveTo(78, 76); ctx.lineTo(36, 34); ctx.stroke();
    ctx.strokeStyle = ringColor; ctx.lineWidth = 5; ctx.beginPath(); ctx.moveTo(33, 64); ctx.lineTo(46, 77); ctx.moveTo(79, 64); ctx.lineTo(66, 77); ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false }));
  sp.renderOrder = 18;
  sp.scale.set(2.35, 2.35, 1);
  sp.userData.isMoveBadge = true;
  return sp;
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

  const skyDome = createSkyDome();
  scene.add(skyDome);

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

      const islLabel = createMapLabelSprite(
        isl.trait ? isl.name + " · " + isl.trait.name + " " + isl.trait.icon : isl.name,
        isl.trait ? formatIslandEffects(isl.trait) : "",
        isl.trait ? isl.trait.color : "#e8dec8", true);
      islLabel.position.set(isl.x, 2.0, isl.z);
      islLabel.userData.islandRadius = isl.radius;
      labelsGroup.add(islLabel);
      labelSprites.push(islLabel);

      const rand = seededRand((isl.seed || 17) * 13 + (isl.terrain?.noiseSeed || 0));
      const arch = ISLAND_ARCHETYPES[isl.archetype];
      const look = arch?.look;
      const settlements = [...(world.villages || []), ...(world.colonySpots || [])].filter((p) => p.islandId === isl.id);
      const nearSettlement = (lx, lz, margin) => settlements.some((p) => Math.hypot(p.x - isl.x - lx, p.z - isl.z - lz) < margin);
      const treeCount = look ? Math.round(look.forest * isl.terrain.forestDensity) : 11;
      for (let t = 0; t < treeCount; t++) {
        let lx, lz;
        if (look && rand() < (isl.archetype === "forest" ? 0.62 : 0.78)) {
          const clusters = isl.terrain.clusters;
          const c = clusters[Math.floor(rand() * clusters.length)];
          const a = rand() * Math.PI * 2;
          const d = Math.sqrt(rand()) * c.spread * (isl.archetype === "forest" ? 1.65 : 1.15);
          const o = islandLocalOffset(isl, c.u + Math.cos(a) * d, c.v + Math.sin(a) * d);
          lx = o.x; lz = o.z;
        } else {
          const ang = rand() * Math.PI * 2;
          const rad = Math.sqrt(rand()) * 0.86 * getIslandCoastRadius(isl, ang);
          lx = Math.cos(ang) * rad; lz = Math.sin(ang) * rad;
        }
        if (isl.archetype === "sacred") {
          const f = isl.terrain.features[0];
          const o = islandLocalOffset(isl, f.u, f.v);
          if (Math.hypot(lx - o.x, lz - o.z) < 3.5) continue;
        }
        const tCoast = Math.hypot(lx, lz) / getIslandCoastRadius(isl, Math.atan2(lz, lx));
        const h = sampleMiniIslandHeight(isl, lx, lz);
        if (tCoast > 0.88 || h < 0.5 || getIslandWater(isl, lx, lz) > 0.05) continue;
        if ((isl.archetype === "marble" || isl.archetype === "silver" || isl.archetype === "volcanic") && h > 3.0) continue;
        if (nearSettlement(lx, lz, 1.25)) continue;

        const sc = (look ? look.treeScale : 1) * (0.72 + rand() * 0.55);
        const isPine = isl.archetype === "sacred" ? false : isl.archetype === "plains" ? false : rand() > 0.38;
        dummy.position.set(isl.x + lx, h + (isPine ? 0.58 : 0.42) * sc, isl.z + lz);
        dummy.rotation.set(0, rand() * Math.PI, 0);
        dummy.scale.set(sc, sc, sc);
        dummy.updateMatrix();
        const color = new THREE.Color(look ? look.tree : 0x437a3b);
        color.offsetHSL((rand() - 0.5) * 0.025, 0, (rand() - 0.5) * 0.08);
        if (!isPine) color.offsetHSL(0, 0, 0.035);
        const entry = { matrix: dummy.matrix.clone(), color };
        if (isPine) treeMatrices.push(entry); else pineMatrices.push(entry);
      }

      const rockCount = look ? look.rocks : 5;
      for (let r = 0; r < rockCount; r++) {
        const ang = rand() * Math.PI * 2;
        const t = isl.archetype === "marble" && r % 2 === 0 ? 0.2 + rand() * 0.4 : 0.65 + rand() * 0.35;
        const rad = t * getIslandCoastRadius(isl, ang);
        const lx = Math.cos(ang) * rad;
        const lz = Math.sin(ang) * rad;
        const h = sampleMiniIslandHeight(isl, lx, lz);
        if (h < -0.6 || getIslandWater(isl, lx, lz) > 0.1 || nearSettlement(lx, lz, 1.1)) continue;
        dummy.position.set(isl.x + lx, Math.max(0.05, h + 0.15), isl.z + lz);
        dummy.rotation.set(rand(), rand(), rand());
        const sc = 0.45 + rand() * 0.85;
        dummy.scale.set(sc * 1.2, sc * 0.85, sc);
        dummy.updateMatrix();
        const color = new THREE.Color(look ? (isl.archetype === "volcanic" ? 0x393635 : look.peak) : 0x9c9488);
        rockMatrices.push({ matrix: dummy.matrix.clone(), color });
      }
      addIslandLandmarks(isl, islandsGroup, world);
    }

    // Add decorative sea reefs/rocks
    for (const rf of REEF_DEFS) {
      if (world.islands.some((isl) => Math.hypot(rf.x - isl.x, rf.z - isl.z) < getIslandCoastRadius(isl, Math.atan2(rf.z - isl.z, rf.x - isl.x)) * 1.08)) continue;
      dummy.position.set(rf.x, 0.22, rf.z);
      dummy.rotation.set(0.2, rf.x, 0.1);
      dummy.scale.set(rf.scale * 1.3, rf.scale * 0.65, rf.scale);
      dummy.updateMatrix();
      rockMatrices.push({ matrix: dummy.matrix.clone(), color: new THREE.Color(0x9c9488) });
    }

    const instanced = [
      [treeMatrices, new THREE.ConeGeometry(0.32, 1.25, 6), 0xffffff],
      [pineMatrices, new THREE.DodecahedronGeometry(0.45, 0), 0xffffff],
      [rockMatrices, new THREE.DodecahedronGeometry(0.55, 0), 0xffffff],
    ];
    for (const [entries, geometry, color] of instanced) {
      if (!entries.length) continue;
      const material = new THREE.MeshStandardMaterial({ color, roughness: 0.88, flatShading: true });
      const im = new THREE.InstancedMesh(geometry, material, entries.length);
      entries.forEach((e, i) => { im.setMatrixAt(i, e.matrix); im.setColorAt(i, e.color); });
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
      cg.position.set(-110 + i * 24, 22 + (i % 3) * 4.5, -90 + ((i * 43) % 180));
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
      if (dx * dx + dz * dz < (isl.radius * 1.3) ** 2) {
        best = Math.max(best, sampleMiniIslandHeight(isl, dx, dz));
      }
    }
    return Math.max(0.5, best);
  }

  const iconAnchors = [];
  const KIND_PRIORITY = { playerCity: 100, villageOwned: 76, village: 72, wonder: 66, villageSpot: 56, rivalPlayer: 52, aiCity: 50, colonySpot: 44 };

  function addCityMarker(world, kind, id, x, z, model, labelText, subText, dotColor, priorityOverride = null) {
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

    if (kind === "village") {
      iconAnchors.push({ x, y: y + 1.35, z, rPx: 21 });
    }

    if (labelText) {
      const prio = priorityOverride ?? KIND_PRIORITY[kind] ?? 50;
      const lbl = createMapLabelSprite(labelText, subText, dotColor, false, prio);
      const baseY = kind === "village" ? y + 3.45 : y + 3.05;
      lbl.position.set(x, baseY, z);
      lbl.userData.basePos = { x, y: baseY, z };
      lbl.userData.kind = kind;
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
    if (mv.kind === "villageTrade" || mv.kind === "villageDelivery" || mv.kind === "villageSupply" || mv.kind === "foundCity" || mv.kind === "villageClaim") return 0xe8b942;
    return 0xe0463a;
  }

  function movementTitle(mv) {
    if (mv.returning) return "Return";
    if (mv.kind === "support") return "Support";
    if (mv.kind === "villageTrade" || mv.kind === "villageDelivery" || mv.kind === "villageSupply") return "Trade";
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
        const domUnit = pickDominantUnit(mv.units, mv.isSea);
        const icon = createUnitModel(domUnit).root;
        const badge = createMoveBadgeSprite(mv, returning);
        const label = makeMoveLabel(movementTitle(mv));
        label.userData.priority = 92;
        label.userData.baseScale = [3.6, 0.82];
        label.userData.fullScale = [3.6, 0.82];
        label.userData.compactScale = [3.1, 0.72];
        icon.userData = { mv, curve, label, badge };
        movementsGroup.add(line, icon, badge, label);
      }
    }

    for (const obj of movementsGroup.children) {
      if (!obj.userData?.mv) continue;
      const { mv, curve, label, badge } = obj.userData;
      const start = mv.returning ? mv.arrivesAt : mv.departedAt;
      const end = mv.returning ? mv.returnsAt : mv.arrivesAt;
      let t = (now - start) / Math.max(1000, end - start);
      t = THREE.MathUtils.clamp(t, 0, 1);
      let u = mv.returning ? 1 - t : t;
      if (mv.kind === "villageDelivery") {
        u = mv.roundTrip ? (t < 0.5 ? t * 2 : 2 - t * 2) : 1 - t;
      }
      const pos = curve.getPoint(u);
      const ahead = curve.getPoint(THREE.MathUtils.clamp(u + (mv.returning ? -0.03 : 0.03), 0, 1));
      obj.position.set(pos.x, pos.y + 0.12, pos.z);
      obj.rotation.y = Math.atan2(ahead.x - pos.x, ahead.z - pos.z);
      obj.scale.setScalar(mv.isSea ? 0.65 : 0.85);
      if (badge) badge.position.set(pos.x, pos.y + 1.35, pos.z);
      if (label) {
        const left = Math.max(0, Math.ceil(((end || now) - now) / 1000));
        const loot = mv.returning && mv.loot ? " · loot " + Math.round((mv.loot.wood || 0) + (mv.loot.stone || 0) + (mv.loot.silver || 0)) : "";
        const text = movementTitle(mv) + " " + left + "s" + loot;
        if (label.userData.text !== text) {
          label.userData.text = text;
          const fresh = makeMoveLabel(text);
          label.material.map = fresh.material.map;
          label.material.needsUpdate = true;
        }
        label.position.set(pos.x, pos.y + 2.85, pos.z);
        label.userData.basePos = { x: pos.x, y: pos.y + 2.85, z: pos.z };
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
      Object.values(state.cities).map((c) => (c.landmarks || []).map((l) => (l ? l.id + l.level : "")).join("/")).join(",") +
      "|" +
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
    iconAnchors.length = 0;
    labelSprites.length = 0;
    for (const child of labelsGroup.children) {
      if (!child.userData.basePos) child.userData.basePos = { x: child.position.x, y: child.position.y, z: child.position.z };
      labelSprites.push(child);
    }

    // Player-owned cities (Gold)
    for (const city of Object.values(state.cities)) {
      const pts = Object.values(city.buildings || {}).reduce((s, b) => s + (b.level || 0) * 60, 0);
      const model = createMiniCityModel(MAT.player, pts, city.buildings?.wall?.level ?? 0);
      addCityMarker(world, "playerCity", city.id, city.x ?? -1.5, city.z ?? 1.2, model, city.name, `You · ${pts} pts`, "#e8b942");
      const lms = (city.landmarks || []).filter((l) => l && l.level >= 1);
      if (lms.length) {
        const badge = makeLandmarkBadge(lms);
        badge.position.set(city.x ?? -1.5, 4.2, (city.z ?? 1.2));
        markersGroup.add(badge);
      }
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

    // Farming villages (6 inland hut clusters + wheat fields + unique trade badge)
    const RES_EMOJI = { wood: "🪵", stone: "🪨", silver: "🪙" };
    for (const v of world.villages || []) {
      const model = createMiniVillageModel(v.level);
      model.scale.setScalar(1.25);
      const badge = createVillageMedallion();
      badge.position.set(0, 1.35, 0);
      model.add(badge);
      const unlocked = Boolean(state.unlockedVillages?.[v.id] || v.owner === "self");
      const tr = v.trade ? `${RES_EMOJI[v.trade.give] || "🪵"}→${RES_EMOJI[v.trade.receive] || "🪨"} 1:${getVillageTradeRatio(v).toFixed(2)}` : "";
      const ownerTag = unlocked ? "Unlocked" : "Locked";
      addCityMarker(
        world, "village", v.id, v.x, v.z, model,
        `${v.name.split(" ")[0]} ${v.trade ? (RES_EMOJI[v.trade.give] || "") + "→" + (RES_EMOJI[v.trade.receive] || "") : ""}`.trim(),
        `Lv.${v.level} · ${ownerTag}${tr ? " · " + tr : ""}`,
        unlocked ? "#3ca35b" : "#d9a238",
        unlocked ? 78 : 72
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

    // Unclaimed coastal city spots (12 shoreline coves per island with outward wooden pier + cyan beacon)
    const sharedDockGeo = new THREE.BoxGeometry(0.75, 0.18, 2.1);
    const sharedPostGeo = new THREE.CylinderGeometry(0.08, 0.08, 0.6, 5);
    const sharedRingGeo = new THREE.RingGeometry(0.55, 0.85, 16);
    const sharedRingMat = new THREE.MeshBasicMaterial({ color: 0x3bc2d6, side: THREE.DoubleSide, transparent: true, opacity: 0.75 });
    for (const spot of world.colonySpots || []) {
      if (!spot.claimedBy) {
        const g = new THREE.Group();
        const ang = typeof spot.coastAngle === "number" ? spot.coastAngle : 0;
        // Orient pier outward toward open water
        g.rotation.y = Math.PI / 2 - ang;
        const dock = new THREE.Mesh(sharedDockGeo, MAT.wood);
        dock.position.set(0, 0.1, 0.95);
        const postL = new THREE.Mesh(sharedPostGeo, MAT.wood);
        postL.position.set(-0.32, 0.25, 1.75);
        const postR = new THREE.Mesh(sharedPostGeo, MAT.wood);
        postR.position.set(0.32, 0.25, 1.75);
        const ring = new THREE.Mesh(sharedRingGeo, sharedRingMat);
        ring.rotation.x = -Math.PI / 2;
        ring.position.set(0, 0.08, -0.2);
        g.add(postL, postR, ring);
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
    for (const sm of islandSmoke) {
      const t = (elapsedSec * 0.12 + sm.phase) % 1;
      sm.puff.position.set(sm.x + t * 3.4, sm.y + t * 5.5, sm.z - t * 0.8);
      sm.puff.scale.setScalar(0.45 + t * 1.45);
      sm.puff.material.opacity = 0.52 * Math.sin(Math.PI * t);
    }
    if (guideGroup.visible) {
      const bounce = Math.sin(elapsedSec * 5.2) * 0.35;
      arrowCone.position.y = 3.4 + bounce;
      arrowStem.position.y = 4.3 + bounce;
      arrowCone.rotation.y = elapsedSec * 1.8;
      const rs = 1 + Math.sin(elapsedSec * 4.5) * 0.14;
      ring.scale.set(rs, rs, 1);
    }
    if (ocean) ocean.material.uniforms.uTime.value = elapsedSec;
    if (camera) {
      scene.fog.density = camera.position.y > 90 ? Math.max(0.00025, 0.0038 * Math.pow(90 / camera.position.y, 2)) : 0.0038;
      for (const c of clouds) c.mesh.visible = camera.position.y < 40;
      skyDome.position.set(camera.position.x, 0, camera.position.z);
    }
    if (state) syncMovements(state, Date.now());

    // Priority-ordered screen-space label collision avoidance, HUD clipping & zoom detail
    if (camera && typeof window !== "undefined") {
      const vw = window.innerWidth || 390;
      const vh = window.innerHeight || 844;
      const tanHalfFov = Math.tan(THREE.MathUtils.degToRad((camera.fov || 46) * 0.5));
      const tmpV = new THREE.Vector3();
      const nowPerf = performance.now();
      if (!update._hudRects || nowPerf - (update._hudAt || 0) > 180) {
        update._hudAt = nowPerf;
        const rects = [];
        for (const sel of ["#hud-bar", "#quest-widget", "#audio-fab", "#settings-fab", "#bottom-hud", "#movements-panel"]) {
          const el = document.querySelector(sel);
          if (!el) continue;
          const cs = getComputedStyle(el);
          if (cs.display === "none" || cs.visibility === "hidden") continue;
          const r = el.getBoundingClientRect();
          if (r.width > 0 && r.height > 0) rects.push({ left: r.left - 4, top: r.top - 4, right: r.right + 4, bottom: r.bottom + 4 });
        }
        update._hudRects = rects;
      }
      const placed = [...(update._hudRects || [])];
      const overlaps = (a, b) => a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
      // Island traits take precedence over village markers so the map remains readable when zoomed out.
      camera.updateMatrixWorld();
      const islandHud = [...(update._hudRects || [])];
      const chip = document.getElementById("island-picker-chip");
      if (chip && !chip.classList.contains("hidden")) {
        const cr = chip.getBoundingClientRect();
        islandHud.push({ left: cr.left - 4, top: cr.top - 4, right: cr.right + 4, bottom: cr.bottom + 4 });
      }
      const islandLabels = labelSprites.filter((sp) => sp.userData.islandTrait);
      islandLabels.sort((a, b) => camera.position.distanceTo(a.position) - camera.position.distanceTo(b.position));
      const occupiedIslands = [...islandHud];
      for (const sp of islandLabels) {
        const bp = sp.userData.basePos || sp.position;
        const worldPos = new THREE.Vector3(bp.x, bp.y, bp.z);
        const cameraDir = camera.getWorldDirection(new THREE.Vector3());
        const horizontal = Math.hypot(cameraDir.x, cameraDir.z) || 1;
        // Place the trait badge along the near edge so the island's central landmark remains visible.
        if (sp.userData.islandRadius) {
          worldPos.x -= cameraDir.x / horizontal * sp.userData.islandRadius * 0.72;
          worldPos.z -= cameraDir.z / horizontal * sp.userData.islandRadius * 0.72;
        }
        const dist = camera.position.distanceTo(worldPos);
        const projected = worldPos.clone().project(camera);
        sp.visible = false;
        if (projected.z > 1 || projected.z < -1 || Math.abs(projected.x) > 1.05 || Math.abs(projected.y) > 1.05) continue;
        const far = dist > 180;
        const w = vw < 600 ? (far ? 132 : 164) : 220;
        const aspect = sp.userData.fullTex.image.height / sp.userData.fullTex.image.width;
        const h = w * aspect;
        const sx = (projected.x * 0.5 + 0.5) * vw;
        const sy = (-projected.y * 0.5 + 0.5) * vh;
        const offsets = [[0, 0], [0, h * 0.85], [0, -h * 0.8], [0, -h * 1.8], [0, h * 1.8], [-w * 0.22, -h * 0.8], [w * 0.22, -h * 0.8], [0, h * 1.8], [0, -h * 2.7]];
        for (const [ox, oy] of offsets) {
          const x = THREE.MathUtils.clamp(sx + ox, w / 2 + 5, vw - w / 2 - 5);
          const y = sy + oy;
          const rect = { left: x - w / 2, right: x + w / 2, top: y - h / 2, bottom: y + h / 2 };
          if (rect.top < 4 || rect.bottom > vh - 4 || occupiedIslands.some((r) => overlaps(rect, r))) continue;
          const unprojected = new THREE.Vector3(x / vw * 2 - 1, -(y / vh) * 2 + 1, projected.z).unproject(camera);
          sp.position.copy(unprojected);
          const pxPerUnit = vh / Math.max(1, 2 * dist * tanHalfFov);
          sp.scale.set(w / pxPerUnit, h / pxPerUnit, 1);
          sp.visible = true;
          const saved = { left: rect.left - 3, right: rect.right + 3, top: rect.top - 3, bottom: rect.bottom + 3 };
          occupiedIslands.push(saved);
          placed.push(saved);
          break;
        }
      }

      for (const ic of iconAnchors) {
        tmpV.set(ic.x, ic.y, ic.z).project(camera);
        if (tmpV.z > 1) continue;
        const sx = (tmpV.x * 0.5 + 0.5) * vw;
        const sy = (-tmpV.y * 0.5 + 0.5) * vh;
        const r = ic.rPx || 20;
        placed.push({ left: sx - r, top: sy - r, right: sx + r, bottom: sy + r });
      }
      for (const obj of movementsGroup.children) {
        if (obj.userData?.isMoveBadge) {
          const d = camera.position.distanceTo(obj.position);
          const sBadge = THREE.MathUtils.clamp(d * 0.068, 1.5, 4.2);
          obj.scale.set(sBadge, sBadge, 1);
          tmpV.copy(obj.position).project(camera);
          if (tmpV.z <= 1) {
            const sx = (tmpV.x * 0.5 + 0.5) * vw;
            const sy = (-tmpV.y * 0.5 + 0.5) * vh;
            placed.push({ left: sx - 20, top: sy - 20, right: sx + 20, bottom: sy + 20 });
          }
        }
      }
      const allLabels = [...labelSprites];
      for (const obj of movementsGroup.children) { if (obj.userData?.isMoveLabel) allLabels.push(obj); }
      const camDist = camera.position.y * 1.35;
      const zoomedOut = camDist > 52;
      const veryFar = camDist > 86;
      const items = allLabels.map((sp) => {
        const bp = sp.userData.basePos || { x: sp.position.x, y: sp.position.y, z: sp.position.z };
        const dist = camera.position.distanceTo(tmpV.set(bp.x, bp.y, bp.z));
        return { sp, bp, dist, prio: sp.userData.priority ?? 50 };
      });
      items.sort((a, b) => b.prio - a.prio || a.dist - b.dist);
      for (const item of items) {
        const { sp, bp, dist } = item;
        const k = sp.userData.kind;
        if (sp.userData.islandTrait) continue;
        // Zoom-aware LOD decluttering: hide empty coastal spot labels unless zoomed in, hide village labels when very far out
        if (veryFar && k !== "playerCity" && !sp.userData.isIsland && !sp.userData.isMoveLabel) {
          sp.visible = false;
          continue;
        }
        if (zoomedOut && (k === "colonySpot" || k === "villageSpot")) {
          sp.visible = false;
          continue;
        }
        if (k === "colonySpot" && dist > 38) {
          sp.visible = false;
          continue;
        }
        const factor = THREE.MathUtils.clamp(dist / 48, 0.58, 1.32);
        const pxPerUnit = vh / Math.max(1, 2 * dist * tanHalfFov);
        const tryMode = (mode, yOff) => {
          const scaleArr = mode === "compact" ? (sp.userData.compactScale || sp.userData.baseScale) : (sp.userData.fullScale || sp.userData.baseScale);
          let sw = scaleArr[0] * factor;
          let sh = scaleArr[1] * factor;
          if (sp.userData.islandTrait) {
            // Readable, nearly constant-size trait labels on small mobile screens.
            const targetW = vw < 600 ? (veryFar ? 126 : 166) : 210;
            sw = targetW / pxPerUnit;
            sh = sw * 94 / 320;
          }
          tmpV.set(bp.x, bp.y + yOff, bp.z).project(camera);
          if (tmpV.z > 1 || tmpV.z < -1) return null;
          const sx = (tmpV.x * 0.5 + 0.5) * vw;
          const sy = (-tmpV.y * 0.5 + 0.5) * vh;
          const wPx = sw * pxPerUnit;
          const hPx = sh * pxPerUnit;
          const rect = { left: sx - wPx * 0.5, top: sy - hPx * 0.5, right: sx + wPx * 0.5, bottom: sy + hPx * 0.5 };
          if (rect.left < 4 || rect.right > vw - 4 || rect.top < 4 || rect.bottom > vh - 4) return null;
          for (const pRect of placed) { if (overlaps(rect, pRect)) return null; }
          return { mode, yOff, sw, sh, rect };
        };
        const preferCompact = zoomedOut && !sp.userData.isIsland && !sp.userData.isMoveLabel;
        const candidates = preferCompact ? [["compact", 0], ["compact", 0.9]]
          : (sp.userData.compactTex && !sp.userData.isIsland) ? [["full", 0], ["compact", 0], ["full", 0.9], ["compact", 0.9]]
          : sp.userData.islandTrait ? [["full", 0], ["full", 2.5], ["full", -2.5], ["full", 5], ["full", -5]]
          : [["full", 0], ["full", 0.9]];
        let chosen = null;
        for (const [m, yo] of candidates) { chosen = tryMode(m, yo); if (chosen) break; }
        if (!chosen) {
          sp.visible = false;
        } else {
          sp.visible = true;
          sp.position.set(bp.x, bp.y + chosen.yOff, bp.z);
          sp.scale.set(chosen.sw, chosen.sh, 1);
          if (sp.userData.fullTex && sp.userData.compactTex && sp.userData.mode !== chosen.mode) {
            sp.userData.mode = chosen.mode;
            sp.material.map = chosen.mode === "compact" ? sp.userData.compactTex : sp.userData.fullTex;
            sp.material.needsUpdate = true;
          }
          placed.push({ left: chosen.rect.left - 3, top: chosen.rect.top - 3, right: chosen.rect.right + 3, bottom: chosen.rect.bottom + 3 });
        }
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
      if (c.mesh.position.x > 135) c.mesh.position.x = -135;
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
