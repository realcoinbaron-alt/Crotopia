import * as THREE from "three";

/**
 * Deterministic 2D value noise for repeatable island topography.
 */
function hash2(ix, iz) {
  const s = Math.sin(ix * 127.1 + iz * 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

function smoothNoise(x, z) {
  const ix = Math.floor(x);
  const iz = Math.floor(z);
  const fx = x - ix;
  const fz = z - iz;
  const ux = fx * fx * (3 - 2 * fx);
  const uz = fz * fz * (3 - 2 * fz);
  const a = hash2(ix, iz);
  const b = hash2(ix + 1, iz);
  const c = hash2(ix, iz + 1);
  const d = hash2(ix + 1, iz + 1);
  return a + (b - a) * ux + (c - a) * uz + (a - b - c + d) * ux * uz;
}

function fbm(x, z) {
  let v = 0;
  let amp = 0.5;
  let freq = 1;
  for (let i = 0; i < 4; i++) {
    v += amp * smoothNoise(x * freq, z * freq);
    freq *= 2.02;
    amp *= 0.5;
  }
  return v;
}

function gauss(x, z, cx, cz, rx, rz, amp) {
  const dx = (x - cx) / rx;
  const dz = (z - cz) / rz;
  return amp * Math.exp(-(dx * dx + dz * dz));
}

/**
 * Canonical island elevation function (world units).
 * Sea level is y = 0.
 */
export function getIslandHeight(x, z) {
  // Base organic island silhouette (~29 unit radius)
  const angle = Math.atan2(z, x);
  const radiusNoise =
    28.5 +
    Math.sin(angle * 2.0 + 0.5) * 2.4 +
    Math.cos(angle * 3.0 - 0.8) * 1.9 +
    (fbm(x * 0.06 + 4.1, z * 0.06 - 2.3) - 0.5) * 5.2;

  const dist = Math.hypot(x, z);
  const norm = dist / radiusNoise;

  // Smooth island dome that drops into the sea
  let h = 3.2 * (1 - norm * norm * 1.15);
  if (norm > 0.72) {
    const t = Math.min(1, (norm - 0.72) / 0.45);
    h -= t * t * 3.8;
  }

  // Rolling Mediterranean terrain detail
  h += (fbm(x * 0.09 + 10, z * 0.09 + 10) - 0.5) * 1.8 * Math.max(0, 1 - norm * 0.9);

  // Rugged mountainside behind the Quarry (north-northwest)
  h += gauss(x, z, -12, -16.5, 9.5, 7.2, 9.8);
  h += gauss(x, z, -4.5, -18.5, 7.0, 5.5, 6.2);
  h += gauss(x, z, -18.5, -11.5, 6.0, 5.5, 4.6);

  // Elevated acropolis ridge for the Temple (northeast)
  h += gauss(x, z, 11.5, -9.5, 7.5, 6.5, 2.7);

  // Gentle western forest hills
  h += gauss(x, z, -18, 5, 7.5, 8.5, 1.5);

  // Carve a natural harbor cove on the south coast
  h -= gauss(x, z, 2.5, 22.5, 7.5, 6.0, 3.8);

  // Flatten building pads subtly so structures sit cleanly
  const pads = [
    { x: 0, z: -3.5, r: 5.0, target: 2.85 }, // Senate plaza
    { x: 11, z: -9, r: 4.2, target: 4.6 },   // Temple hill
    { x: -11, z: -9.5, r: 4.0, target: 3.1 }, // Quarry terrace
    { x: -14.5, z: 4.5, r: 4.0, target: 2.35 }, // Timber camp
    { x: 13.5, z: 5.5, r: 5.5, target: 2.1 },  // Farm & fields
    { x: -5.5, z: 9.5, r: 4.2, target: 2.3 },  // Barracks
  ];
  for (const p of pads) {
    const d = Math.hypot(x - p.x, z - p.z);
    if (d < p.r) {
      const blend = Math.cos((d / p.r) * Math.PI * 0.5);
      const w = blend * blend * 0.88;
      h = h * (1 - w) + p.target * w;
    }
  }

  return h;
}

/**
 * Shared world positions for the 7 Polis buildings.
 */
export const BUILDING_LOCATIONS = {
  senate: { x: 0, z: -3.5, rotY: 0 },
  temple: { x: 11, z: -9, rotY: -0.45 },
  quarry: { x: -11, z: -9.5, rotY: 0.55 },
  timber: { x: -14.5, z: 4.5, rotY: 0.85 },
  farm: { x: 13.5, z: 5.5, rotY: -0.6 },
  barracks: { x: -5.5, z: 9.5, rotY: 0.25 },
  harbor: { x: 2.5, z: 18.8, rotY: 0.08, waterLevel: true },
  warehouse: { x: 6.5, z: 2.5, rotY: -0.3 },
  academy: { x: 4.2, z: -10.8, rotY: -0.15 },
  marketplace: { x: -6.2, z: 1.5, rotY: 0.35 },
  wall: { x: 1.8, z: 13.0, rotY: 0.06 },
  cave: { x: -3.5, z: -13.2, rotY: 0.2 },
  tower: { x: -12.5, z: 13.2, rotY: 0.45 },
};

/**
 * Creates a Mediterranean sky dome gradient.
 */
function createSkyDome() {
  const geo = new THREE.SphereGeometry(210, 24, 16);
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      uTopColor: { value: new THREE.Color(0x2e79c7) },
      uMidColor: { value: new THREE.Color(0x7ec0ee) },
      uHorizonColor: { value: new THREE.Color(0xf6e6c8) },
    },
    vertexShader: `
      varying vec3 vWorldPos;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform vec3 uTopColor;
      uniform vec3 uMidColor;
      uniform vec3 uHorizonColor;
      varying vec3 vWorldPos;
      void main() {
        float h = clamp(normalize(vWorldPos).y, 0.0, 1.0);
        vec3 col = mix(uHorizonColor, uMidColor, smoothstep(0.0, 0.28, h));
        col = mix(col, uTopColor, smoothstep(0.25, 0.85, h));
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  return new THREE.Mesh(geo, mat);
}

/**
 * Builds the vertex-colored terrain mesh.
 */
function createTerrainMesh() {
  const size = 92;
  const segs = 112;
  const geo = new THREE.PlaneGeometry(size, size, segs, segs);
  geo.rotateX(-Math.PI / 2);

  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    pos.setY(i, getIslandHeight(x, z));
  }
  geo.computeVertexNormals();

  const normals = geo.attributes.normal;
  const colors = new Float32Array(pos.count * 3);
  const cDeepSand = new THREE.Color(0x528d96);
  const cSand = new THREE.Color(0xe5cfa1);
  const cGrass = new THREE.Color(0x6c9c4f);
  const cOlive = new THREE.Color(0x588443);
  const cRock = new THREE.Color(0x8e877c);
  const cPeak = new THREE.Color(0xb9b0a1);
  const tmp = new THREE.Color();

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const ny = normals.getY(i);
    const n = smoothNoise(x * 0.22 + 3, z * 0.22 - 7);

    if (y < -0.25) {
      tmp.copy(cDeepSand);
    } else if (y < 0.72) {
      const t = (y + 0.25) / 0.97;
      tmp.copy(cDeepSand).lerp(cSand, Math.min(1, t * 1.4));
    } else if (y < 1.35) {
      const t = (y - 0.72) / 0.63;
      tmp.copy(cSand).lerp(cGrass, t);
    } else {
      tmp.copy(cGrass).lerp(cOlive, n * 0.75);
    }

    // Steep slopes or high mountainside turn to Mediterranean limestone
    const slopeRock = THREE.MathUtils.smoothstep(0.86 - ny, 0.0, 0.25);
    const heightRock = THREE.MathUtils.smoothstep(y, 4.4, 7.6);
    const rockFactor = Math.min(1, Math.max(slopeRock, heightRock));
    if (rockFactor > 0.01) {
      tmp.lerp(cRock, rockFactor);
    }
    if (y > 8.2) {
      tmp.lerp(cPeak, Math.min(1, (y - 8.2) / 4.0) * 0.65);
    }

    colors[i * 3] = tmp.r;
    colors[i * 3 + 1] = tmp.g;
    colors[i * 3 + 2] = tmp.b;
  }

  geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));

  const mat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.92,
    metalness: 0.02,
    flatShading: false,
  });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.receiveShadow = true;
  mesh.castShadow = true;
  return mesh;
}

/**
 * Generates a heightmap DataTexture for exact shoreline foam in the sea shader.
 */
function createHeightTexture(worldSize = 92, res = 128) {
  const data = new Uint8Array(res * res * 4);
  for (let iz = 0; iz < res; iz++) {
    const vz = (iz / (res - 1) - 0.5) * worldSize;
    for (let ix = 0; ix < res; ix++) {
      const vx = (ix / (res - 1) - 0.5) * worldSize;
      const h = getIslandHeight(vx, vz);
      // Map height [-6, 12] -> [0, 255]
      const encoded = Math.max(0, Math.min(255, Math.round(((h + 6) / 18) * 255)));
      const idx = (iz * res + ix) * 4;
      data[idx] = encoded;
      data[idx + 1] = encoded;
      data[idx + 2] = encoded;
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

/**
 * Creates the animated Aegean sea with directional waves and shoreline foam.
 */
function createSeaMesh() {
  const seaSize = 360;
  const geo = new THREE.PlaneGeometry(seaSize, seaSize, 120, 120);
  geo.rotateX(-Math.PI / 2);

  const heightTex = createHeightTexture(92, 128);

  const mat = new THREE.ShaderMaterial({
    transparent: true,
    uniforms: {
      uTime: { value: 0 },
      uHeightMap: { value: heightTex },
      uMapSize: { value: 92.0 },
      uDeepColor: { value: new THREE.Color(0x0d4f7c) },
      uMidColor: { value: new THREE.Color(0x1b7ea1) },
      uShallowColor: { value: new THREE.Color(0x4bc0c8) },
      uFoamColor: { value: new THREE.Color(0xf7fbff) },
      uSunDir: { value: new THREE.Vector3(0.55, 0.72, 0.42).normalize() },
      uFogColor: { value: new THREE.Color(0xdcebf4) },
    },
    vertexShader: `
      uniform float uTime;
      varying vec3 vWorldPos;
      varying float vWaveCrest;

      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        float distFromCenter = length(wp.xz);
        // Rolling radial swells moving inward toward the island shore + directional Aegean waves
        float radialSwell = sin(distFromCenter * 0.38 + uTime * 2.35) * 0.24;
        float w1 = sin(dot(wp.xz, vec2(0.24, 0.16)) + uTime * 1.95) * 0.22;
        float w2 = sin(dot(wp.xz, vec2(-0.18, 0.31)) + uTime * 2.45) * 0.14;
        float w3 = cos(dot(wp.xz, vec2(0.45, -0.26)) + uTime * 3.1) * 0.08;
        float wave = radialSwell + w1 + w2 + w3;
        wp.y += wave;
        vWaveCrest = wave;
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
`,
    fragmentShader: `
      uniform float uTime;
      uniform sampler2D uHeightMap;
      uniform float uMapSize;
      uniform vec3 uDeepColor;
      uniform vec3 uMidColor;
      uniform vec3 uShallowColor;
      uniform vec3 uFoamColor;
      uniform vec3 uSunDir;
      uniform vec3 uFogColor;

      varying vec3 vWorldPos;
      varying float vWaveCrest;

      void main() {
        vec2 uv = (vWorldPos.xz / uMapSize) + 0.5;
        float terrainH = -6.0;
        if (uv.x >= 0.0 && uv.x <= 1.0 && uv.y >= 0.0 && uv.y <= 1.0) {
          terrainH = texture2D(uHeightMap, uv).r * 18.0 - 6.0;
        }

        // Depth below animated sea surface (creates real washing up & retreating along the beach!)
        float swash = sin(uTime * 2.2 + atan(vWorldPos.z, vWorldPos.x) * 3.0) * 0.28;
        float depth = max(0.0, -(terrainH - swash));

        // Rich Aegean color gradient
        vec3 col = mix(uShallowColor, uMidColor, smoothstep(0.12, 2.0, depth));
        col = mix(col, uDeepColor, smoothstep(1.8, 5.2, depth));

        // Visible rolling wave trough/crest shading
        col += vec3(0.06, 0.16, 0.22) * smoothstep(0.05, 0.42, vWaveCrest);
        col -= vec3(0.03, 0.06, 0.09) * smoothstep(-0.05, -0.38, vWaveCrest);

        // Sparkling sun glints dancing across wave facets
        float nx = cos(dot(vWorldPos.xz, vec2(0.24, 0.16)) + uTime * 1.95) * 0.22
                 + cos(dot(vWorldPos.xz, vec2(0.68, -0.45)) + uTime * 3.6) * 0.12;
        float nz = sin(dot(vWorldPos.xz, vec2(-0.18, 0.31)) + uTime * 2.45) * 0.22
                 + sin(dot(vWorldPos.xz, vec2(-0.55, -0.62)) + uTime * 3.2) * 0.1;
        vec3 normal = normalize(vec3(nx, 1.0, nz));
        vec3 viewDir = normalize(cameraPosition - vWorldPos);
        vec3 halfVec = normalize(uSunDir + viewDir);
        float spec = pow(max(dot(normal, halfVec), 0.0), 40.0);
        float sparkle = pow(max(dot(normal, halfVec), 0.0), 120.0) * (0.6 + 0.4 * sin(vWorldPos.x * 2.1 + uTime * 5.0));
        col += vec3(1.0, 0.97, 0.88) * (spec * 0.65 + sparkle * 1.1);

        // Subtle whitecap flecks on big open-sea wave crests
        float whitecap = smoothstep(0.36, 0.56, vWaveCrest + sin(vWorldPos.x * 0.7 - uTime * 2.0) * 0.1);
        col = mix(col, uFoamColor, whitecap * 0.42);

        // Prominent double surf foam lines rolling inward, washing up the beach & retreating
        float shoreZone = 1.0 - smoothstep(0.0, 2.3, depth);
        float wobble = sin(vWorldPos.x * 0.35 + vWorldPos.z * 0.28 + uTime * 0.9) * 0.9;
        float surfBand1 = sin(depth * 5.2 + uTime * 2.8 + wobble);
        float surfBand2 = sin(depth * 8.5 + uTime * 3.4 - wobble * 0.6);
        float surfLine = smoothstep(0.50, 0.88, surfBand1 * 0.7 + surfBand2 * 0.35) * shoreZone;
        float beachEdge = smoothstep(0.48, 0.05, depth);
        float foam = clamp(max(surfLine * 0.78, beachEdge * 0.84), 0.0, 1.0);
        col = mix(col, uFoamColor, foam);

        // Distance fog
        float dist = length(cameraPosition - vWorldPos);
        float fogFactor = 1.0 - exp(-pow(dist * 0.0058, 2.0));
        col = mix(col, uFogColor, clamp(fogFactor, 0.0, 1.0));

        float alpha = mix(0.86, 0.98, smoothstep(0.0, 1.0, depth));
        gl_FragColor = vec4(col, alpha);
      }
`,
  });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.y = 0.02;
  return { mesh, material: mat };
}

/**
 * Adds Mediterranean forests (cypresses and pines), rocks, bushes, large farm fields,
 * mountainside boulders, and stone pathways.
 */
function createEnvironmentDetails() {
  const group = new THREE.Group();
  group.name = "environment";

  const matTrunk = new THREE.MeshStandardMaterial({ color: 0x6b4b32, roughness: 0.95 });
  const matCypress = new THREE.MeshStandardMaterial({ color: 0x2d5a34, roughness: 0.88 });
  const matPine = new THREE.MeshStandardMaterial({ color: 0x3f7339, roughness: 0.86 });
  const matOlive = new THREE.MeshStandardMaterial({ color: 0x64874b, roughness: 0.88 });
  const matRock = new THREE.MeshStandardMaterial({ color: 0x918a7f, roughness: 0.94, flatShading: true });
  const matDarkRock = new THREE.MeshStandardMaterial({ color: 0x736d64, roughness: 0.95, flatShading: true });
  const matPath = new THREE.MeshStandardMaterial({ color: 0xcab897, roughness: 0.95 });

  function isClearOfBuildings(x, z, pad = 4.3) {
    for (const loc of Object.values(BUILDING_LOCATIONS)) {
      if (Math.hypot(x - loc.x, z - loc.z) < pad) return false;
    }
    return true;
  }

  function addCypress(x, z, scale = 1) {
    const y = getIslandHeight(x, z);
    if (y < 0.85) return;
    const g = new THREE.Group();
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.16, 0.9, 6), matTrunk);
    trunk.position.y = 0.45;
    trunk.castShadow = true;
    const cone = new THREE.Mesh(new THREE.ConeGeometry(0.55, 3.1, 7), matCypress);
    cone.position.y = 2.15;
    cone.castShadow = true;
    cone.receiveShadow = true;
    g.add(trunk, cone);
    g.position.set(x, y - 0.08, z);
    g.scale.setScalar(scale);
    group.add(g);
  }

  function addPine(x, z, scale = 1) {
    const y = getIslandHeight(x, z);
    if (y < 0.85) return;
    const g = new THREE.Group();
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.22, 1.5, 6), matTrunk);
    trunk.position.y = 0.75;
    trunk.castShadow = true;
    const crown1 = new THREE.Mesh(new THREE.DodecahedronGeometry(1.1, 0), matPine);
    crown1.scale.set(1.15, 0.62, 1.15);
    crown1.position.y = 1.95;
    crown1.castShadow = true;
    const crown2 = new THREE.Mesh(new THREE.DodecahedronGeometry(0.75, 0), matOlive);
    crown2.scale.set(1.1, 0.58, 1.1);
    crown2.position.set(0.35, 2.4, -0.2);
    crown2.castShadow = true;
    g.add(trunk, crown1, crown2);
    g.position.set(x, y - 0.08, z);
    g.scale.setScalar(scale);
    group.add(g);
  }

  function addRock(x, z, scale = 1, dark = false) {
    const y = getIslandHeight(x, z);
    if (y < 0.15) return;
    const rock = new THREE.Mesh(
      new THREE.DodecahedronGeometry(0.95, 0),
      dark ? matDarkRock : matRock
    );
    rock.scale.set(scale * 1.2, scale * 0.75, scale);
    rock.position.set(x, y + scale * 0.2, z);
    rock.rotation.set(x * 0.5, z * 0.7, x * 0.2);
    rock.castShadow = true;
    rock.receiveShadow = true;
    group.add(rock);
  }

  function addBush(x, z, scale = 1) {
    const y = getIslandHeight(x, z);
    if (y < 0.85) return;
    const bush = new THREE.Mesh(new THREE.DodecahedronGeometry(0.45, 0), matOlive);
    bush.scale.set(1.25 * scale, 0.72 * scale, 1.1 * scale);
    bush.position.set(x, y + 0.18 * scale, z);
    bush.castShadow = true;
    group.add(bush);
  }

  // 1. Dense Western Forest around the Timber Camp
  let seed = 42;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  for (let i = 0; i < 42; i++) {
    const x = -23 + rand() * 14;
    const z = -6 + rand() * 22;
    if (!isClearOfBuildings(x, z, 3.8)) continue;
    const y = getIslandHeight(x, z);
    if (y > 1.0 && y < 5.5) {
      if (rand() > 0.45) addPine(x, z, 0.8 + rand() * 0.5);
      else addCypress(x, z, 0.85 + rand() * 0.5);
    }
  }

  // 2. Scattered Mediterranean cypresses & olive trees around the Acropolis & Temple
  const scenicTrees = [
    [-5.5, -6.5, "c"], [5.2, -5.8, "c"], [6.8, -11.5, "c"], [15.8, -11.0, "p"],
    [16.2, -5.5, "c"], [8.0, -3.2, "c"], [-1.5, -9.8, "c"], [3.5, -12.0, "p"],
    [-11.5, 13.5, "p"], [-14.0, 11.2, "c"], [9.5, 14.2, "p"], [19.0, -1.5, "p"],
    [5.8, 12.2, "c"], [-9.5, 2.2, "c"],
  ];
  for (const [x, z, kind] of scenicTrees) {
    if (kind === "c") addCypress(x, z, 0.95 + rand() * 0.35);
    else addPine(x, z, 0.9 + rand() * 0.35);
  }

  // 3. Mountainside limestone crags & quarry boulders (North/Northwest)
  const crags = [
    [-15, -14.5, 2.5], [-11, -17.2, 3.0], [-7, -16.8, 2.4], [-17.5, -10.5, 2.2],
    [-4.5, -18.0, 2.6], [-13.5, -12.2, 1.5], [-8.2, -13.0, 1.7], [-19.0, -13.5, 2.0],
    [-14.2, -7.2, 1.1], [-7.5, -8.5, 0.9],
  ];
  for (const [x, z, sc] of crags) {
    addRock(x, z, sc, rand() > 0.5);
  }

  // Coastal rocks & bushes
  for (let i = 0; i < 24; i++) {
    const ang = rand() * Math.PI * 2;
    const rad = 18 + rand() * 10;
    const x = Math.cos(ang) * rad;
    const z = Math.sin(ang) * rad;
    if (!isClearOfBuildings(x, z, 4.2)) continue;
    const y = getIslandHeight(x, z);
    if (y > 0.15 && y < 1.8) addRock(x, z, 0.5 + rand() * 0.75, false);
    else if (y >= 1.8 && y < 4.5) addBush(x, z, 0.75 + rand() * 0.65);
  }

  // 4. Large Golden Farm Fields (East side near the Farm)
  const matSoil = new THREE.MeshStandardMaterial({ color: 0x7a5936, roughness: 0.98 });
  const matWheat = new THREE.MeshStandardMaterial({ color: 0xdcb44a, roughness: 0.88 });
  const matWheatBright = new THREE.MeshStandardMaterial({ color: 0xe8c766, roughness: 0.86 });
  const matWall = new THREE.MeshStandardMaterial({ color: 0xb9aa92, roughness: 0.94 });

  const fieldPlots = [
    { x: 18.8, z: 3.5, w: 5.4, d: 4.2, rot: -0.2 },
    { x: 17.5, z: 9.2, w: 5.8, d: 4.4, rot: 0.12 },
    { x: 10.6, z: 10.8, w: 4.8, d: 3.6, rot: -0.1 },
    { x: 15.2, z: -1.4, w: 4.4, d: 3.4, rot: 0.25 },
  ];

  // Former city-view farming village plots, filled with groves and small fields.
  const formerVillagePlots = [
    { x: -19.2, z: 6.5 },
    { x: 19.2, z: -5.5 },
    { x: -16.8, z: 17.5 },
    { x: 17.2, z: 16.2 },
  ];
  for (const plot of formerVillagePlots) {
    const py = getIslandHeight(plot.x, plot.z);
    if (py < 0.8) continue;
    const grove = new THREE.Group();
    grove.position.set(plot.x, py, plot.z);
    const soil = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.12, 2.4), matSoil);
    soil.position.y = 0.06;
    soil.receiveShadow = true;
    grove.add(soil);
    for (let r = 0; r < 3; r++) {
      const strip = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.22, 0.42), r % 2 ? matWheatBright : matWheat);
      strip.position.set(0, 0.2, -0.7 + r * 0.7);
      grove.add(strip);
    }
    for (const [tx, tz, h] of [[-1.8, 1.3, 2.4], [1.7, -1.2, 2.8], [2.1, 1.4, 2.1]]) {
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.16, h * 0.35, 5), matWall);
      trunk.position.set(tx, h * 0.18, tz);
      const crown = new THREE.Mesh(new THREE.ConeGeometry(0.7, h * 0.8, 6), new THREE.MeshStandardMaterial({ color: 0x2f6b38, roughness: 0.88 }));
      crown.position.set(tx, h * 0.62, tz);
      crown.castShadow = true;
      grove.add(trunk, crown);
    }
    group.add(grove);
  }

  for (const fp of fieldPlots) {
    const fy = getIslandHeight(fp.x, fp.z);
    if (fy < 1.0) continue;
    const plot = new THREE.Group();
    plot.position.set(fp.x, fy + 0.05, fp.z);
    plot.rotation.y = fp.rot;

    // Tilled soil base
    const base = new THREE.Mesh(new THREE.BoxGeometry(fp.w, 0.16, fp.d), matSoil);
    base.receiveShadow = true;
    plot.add(base);

    // Golden wheat rows
    const rows = 5;
    for (let r = 0; r < rows; r++) {
      const rz = -fp.d * 0.38 + (r / (rows - 1)) * fp.d * 0.76;
      const strip = new THREE.Mesh(
        new THREE.BoxGeometry(fp.w * 0.88, 0.36, (fp.d / rows) * 0.62),
        r % 2 === 0 ? matWheat : matWheatBright
      );
      strip.position.set(0, 0.22, rz);
      strip.castShadow = true;
      strip.receiveShadow = true;
      plot.add(strip);
    }

    // Low Mediterranean stone border wall along two edges
    const wallA = new THREE.Mesh(new THREE.BoxGeometry(fp.w + 0.2, 0.34, 0.22), matWall);
    wallA.position.set(0, 0.16, fp.d * 0.52);
    wallA.castShadow = true;
    const wallB = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.34, fp.d + 0.2), matWall);
    wallB.position.set(fp.w * 0.52, 0.16, 0);
    wallB.castShadow = true;
    plot.add(wallA, wallB);

    group.add(plot);
  }

  // 5. Stone stepping pathways connecting the Senate plaza to key districts
  const routes = [
    [[0, -3.5], [11, -9]],
    [[0, -3.5], [-11, -9.5]],
    [[0, -3.5], [-14.5, 4.5]],
    [[0, -3.5], [-5.5, 9.5]],
    [[0, -3.5], [13.5, 5.5]],
    [[0, -3.5], [1.5, 7.5], [2.5, 16.5]],
  ];

  for (const route of routes) {
    for (let s = 0; s < route.length - 1; s++) {
      const [x0, z0] = route[s];
      const [x1, z1] = route[s + 1];
      const dist = Math.hypot(x1 - x0, z1 - z0);
      const steps = Math.floor(dist / 1.45);
      for (let i = 2; i < steps - 1; i++) {
        const t = i / steps;
        const px = x0 + (x1 - x0) * t;
        const pz = z0 + (z1 - z0) * t;
        const py = getIslandHeight(px, pz);
        if (py < 0.45) continue;
        const stone = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.52, 0.12, 7), matPath);
        stone.position.set(px, py + 0.03, pz);
        stone.receiveShadow = true;
        group.add(stone);
      }
    }
  }

  return group;
}

/**
 * Sets up warm Mediterranean lighting, sky dome, island terrain, animated sea, and environment.
 */

/**
 * Creates 3D animated coastal rock/pier water splashes and circling flapping seagulls.
 */
function createLivingCoastEffects(scene) {
  const group = new THREE.Group();
  group.name = "livingCoast";
  scene.add(group);

  // 1. Animated 3D foam splashes on the Harbor pier & coastal rocks
  const splashMat = new THREE.MeshBasicMaterial({ color: 0xf6fbff, transparent: true, opacity: 0.75 });
  const splashGeo = new THREE.DodecahedronGeometry(0.32, 0);
  const splashes = [];

  const splashSpots = [
    [1.4, 21.8], [3.6, 22.0], [1.0, 23.6], // Harbor pier pilings
    [-19.5, 17.5], [-25.5, 6.0], [-23.0, -10.0], [23.5, 12.0],
    [25.5, -4.0], [18.0, -18.5], [-10.0, 23.5], [14.0, 21.5],
  ];
  for (let i = 0; i < splashSpots.length; i++) {
    const [sx, sz] = splashSpots[i];
    const cluster = new THREE.Group();
    cluster.position.set(sx, 0.2, sz);
    const puffs = [];
    for (let p = 0; p < 4; p++) {
      const m = new THREE.Mesh(splashGeo, splashMat.clone());
      m.userData.ang = (p / 4) * Math.PI * 2 + i;
      cluster.add(m);
      puffs.push(m);
    }
    group.add(cluster);
    splashes.push({ cluster, puffs, phase: i * 0.75 });
  }

  // 2. Circling flapping white seagulls above the island shore & harbor
  const gullMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const gulls = [];
  for (let i = 0; i < 7; i++) {
    const root = new THREE.Group();
    const wL = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.05, 0.16), gullMat);
    wL.position.x = -0.27;
    const wR = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.05, 0.16), gullMat);
    wR.position.x = 0.27;
    root.add(wL, wR);
    group.add(root);
    gulls.push({
      root,
      wL,
      wR,
      radius: 17 + (i % 3) * 6,
      height: 11 + (i % 4) * 2.2,
      speed: 0.32 + (i % 3) * 0.09,
      phase: i * 1.1,
    });
  }

  return {
    update(elapsedSec) {
      for (const sp of splashes) {
        const cyc = (elapsedSec * 0.55 + sp.phase) % 2.4;
        const active = cyc < 1.1;
        sp.cluster.visible = active;
        if (active) {
          const t = cyc / 1.1; // 0..1 splash burst
          for (const m of sp.puffs) {
            const r = 0.25 + t * 1.05;
            m.position.set(
              Math.cos(m.userData.ang) * r,
              Math.sin(t * Math.PI) * 1.15,
              Math.sin(m.userData.ang) * r
            );
            const sc = Math.sin(t * Math.PI) * 1.25;
            m.scale.setScalar(Math.max(0.01, sc));
            m.material.opacity = (1 - t) * 0.85;
          }
        }
      }

      for (const g of gulls) {
        const a = elapsedSec * g.speed + g.phase;
        g.root.position.set(
          Math.cos(a) * g.radius,
          g.height + Math.sin(elapsedSec * 1.3 + g.phase) * 0.7,
          Math.sin(a) * g.radius
        );
        g.root.rotation.y = -a;
        const flap = Math.sin(elapsedSec * 7.0 + g.phase) * 0.45;
        g.wL.rotation.z = flap;
        g.wR.rotation.z = -flap;
      }
    },
  };
}

export function createIslandScene(scene) {
  scene.fog = new THREE.FogExp2(0xdcebf4, 0.0052);

  // Sky dome
  const sky = createSkyDome();
  scene.add(sky);

  // Warm Mediterranean lighting
  const hemi = new THREE.HemisphereLight(0xaad6ff, 0xd4a96a, 0.78);
  scene.add(hemi);

  const sun = new THREE.DirectionalLight(0xfff1d2, 1.55);
  sun.position.set(36, 46, 26);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.camera.near = 10;
  sun.shadow.camera.far = 130;
  const d = 36;
  sun.shadow.camera.left = -d;
  sun.shadow.camera.right = d;
  sun.shadow.camera.top = d;
  sun.shadow.camera.bottom = -d;
  sun.shadow.bias = -0.0006;
  scene.add(sun);

  // Subtle cool fill light from the sea side
  const fill = new THREE.DirectionalLight(0x8bc6ec, 0.35);
  fill.position.set(-28, 18, -24);
  scene.add(fill);

  const terrain = createTerrainMesh();
  scene.add(terrain);

  const sea = createSeaMesh();
  scene.add(sea.mesh);

  const env = createEnvironmentDetails();
  scene.add(env);
  const livingCoast = createLivingCoastEffects(scene);

  const cDaySky = new THREE.Color(0x2e79c7);
  const cNightSky = new THREE.Color(0x0c1b36);
  const cDayHorizon = new THREE.Color(0xf6e6c8);
  const cSunsetHorizon = new THREE.Color(0xf49d6e);
  const cNightHorizon = new THREE.Color(0x1b3358);
  const cDaySun = new THREE.Color(0xfff1d2);
  const cSunsetSun = new THREE.Color(0xff9b54);
  const cMoon = new THREE.Color(0x7aa4d6);
  const tmpTop = new THREE.Color();
  const tmpHor = new THREE.Color();

  return {
    terrain,
    seaMesh: sea.mesh,
    update(elapsedSec) {
      sea.material.uniforms.uTime.value = elapsedSec * 0.5;
      livingCoast.update(elapsedSec);
      // Gentle 4-minute day/night cycle starting at bright midday (phase = 0.25)
      const cycle = ((elapsedSec / 240) + 0.25) % 1;
      const sunAngle = cycle * Math.PI * 2;
      const elev = Math.sin(sunAngle); // 1 = noon, 0 = horizon, -1 = midnight
      const dayFactor = THREE.MathUtils.clamp((elev + 0.15) / 0.85, 0, 1);
      const sunsetFactor = Math.exp(-Math.pow((elev - 0.08) / 0.22, 2));

      sun.position.set(Math.cos(sunAngle) * 48, Math.max(12, Math.abs(elev) * 48), 26);
      sun.intensity = 0.45 + dayFactor * 1.15;
      sun.color.copy(cMoon).lerp(cDaySun, dayFactor).lerp(cSunsetSun, sunsetFactor * 0.6);
      hemi.intensity = 0.35 + dayFactor * 0.48;

      tmpTop.copy(cNightSky).lerp(cDaySky, dayFactor);
      tmpHor.copy(cNightHorizon).lerp(cDayHorizon, dayFactor).lerp(cSunsetHorizon, sunsetFactor * 0.55);
      sky.material.uniforms.uTopColor.value.copy(tmpTop);
      sky.material.uniforms.uHorizonColor.value.copy(tmpHor);
      scene.fog.color.copy(tmpHor);
      sea.material.uniforms.uFogColor.value.copy(tmpHor);
    },
  };
}
