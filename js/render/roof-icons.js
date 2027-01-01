import { ROOF_ICONS, circle, IVORY, NAVY, GREEN } from "./roof-pictograms.js";
import * as THREE from "three";

const IDS = Object.keys(ROOF_ICONS);
const GRID = 4;
const CELL = 256;
let atlas = null;

function getAtlas() {
  if (atlas) return atlas;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = GRID * CELL;
  const c = canvas.getContext("2d");
  IDS.forEach((id, i) => {
    c.save();
    c.translate((i % GRID) * CELL, Math.floor(i / GRID) * CELL);
    c.scale(CELL / 100, CELL / 100);
    const dark = id === "village" ? GREEN : NAVY;

    c.save();
    c.shadowColor = "rgba(8,20,25,0.8)";
    c.shadowBlur = 10;
    c.shadowOffsetY = 4;
    circle(c, 50, 50, 42, "#38291c");
    c.restore();

    const gold = c.createLinearGradient(15, 10, 82, 90);
    gold.addColorStop(0, "#fff0b2");
    gold.addColorStop(0.35, "#e7b955");
    gold.addColorStop(0.7, "#ac752b");
    gold.addColorStop(1, "#f0cc79");
    circle(c, 50, 50, 39.5, gold);
    circle(c, 50, 50, 34, "#68471f");

    const face = c.createRadialGradient(40, 32, 3, 50, 50, 35);
    face.addColorStop(0, id === "village" ? "#2b674b" : "#1d4960");
    face.addColorStop(1, dark);
    circle(c, 50, 50, 32.5, face);

    c.fillStyle = IVORY;
    c.strokeStyle = IVORY;
    c.lineCap = "round";
    c.lineJoin = "round";
    c.translate(50, 50);
    c.scale(0.87, 0.87);
    c.translate(-50, -50);
    ROOF_ICONS[id](c);
    c.restore();
  });
  atlas = new THREE.CanvasTexture(canvas);
  atlas.generateMipmaps = true;
  atlas.minFilter = THREE.LinearMipmapLinearFilter;
  atlas.magFilter = THREE.LinearFilter;
  return atlas;
}

const scratchBox = new THREE.Box3();
const scratchBounds = new THREE.Box3();
const anchorBounds = new WeakMap();

export { ROOF_ICONS };

/** Find the top of a model, its labels and any active scaffolding. Called only on rebuilds. */
export function roofAnchor(container, parts, target = new THREE.Vector3()) {
  container.updateWorldMatrix(true, true);
  let top = -Infinity;
  const sprites = [];
  const scaffoldPoints = [];
  for (const part of parts) {
    if (!part || !part.visible) continue;
    part.traverse((obj) => {
      if (!obj.visible) return;
      if (obj.isSprite) {
        sprites.push(obj);
        scratchBounds.setFromCenterAndSize(obj.getWorldPosition(new THREE.Vector3()), new THREE.Vector3());
        top = Math.max(top, scratchBounds.max.y + obj.scale.y * obj.center.y);
      } else if (obj.isMesh && obj.geometry && obj.material?.visible !== false) {
        if (!obj.geometry.boundingBox) obj.geometry.computeBoundingBox();
        scratchBox.copy(obj.geometry.boundingBox).applyMatrix4(obj.matrixWorld);
        top = Math.max(top, scratchBox.max.y);
        if (obj.userData.roofScaffold) {
          for (let k = 0; k < 8; k++) {
            scaffoldPoints.push(new THREE.Vector3(
              k & 1 ? scratchBox.max.x : scratchBox.min.x,
              k & 2 ? scratchBox.max.y : scratchBox.min.y,
              k & 4 ? scratchBox.max.z : scratchBox.min.z));
          }
        }
      }
    });
  }
  container.getWorldPosition(target);
  target.y = Number.isFinite(top) ? top : target.y + 3;
  anchorBounds.set(target, { scaffoldPoints, sprites, spritePositions: sprites.map(s => s.getWorldPosition(new THREE.Vector3())) });
  return target;
}

export function roofIconPixels(distance, viewportWidth) {
  const t = THREE.MathUtils.clamp((distance - 15) / (78 - 15), 0, 1);
  const scale = viewportWidth >= 700 ? 1.13 : 1;
  return THREE.MathUtils.lerp(51, 37, Math.sqrt(t)) * scale;
}

/** All emblems share one atlas and render in a single draw call. */
export function createRoofIcons(scene, camera, getProviders) {
  const geometry = new THREE.BufferGeometry();
  const material = new THREE.ShaderMaterial({
    uniforms: { uMap: { value: getAtlas() } },
    vertexShader: [
      "attribute float aAlpha;",
      "varying vec2 vUv;",
      "varying float vAlpha;",
      "void main() {",
      "  vUv = uv;",
      "  vAlpha = aAlpha;",
      "  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);",
      "}",
    ].join(String.fromCharCode(10)),
    fragmentShader: [
      "uniform sampler2D uMap;",
      "varying vec2 vUv;",
      "varying float vAlpha;",
      "void main() {",
      "  vec4 col = texture2D(uMap, vUv);",
      "  col.a *= vAlpha;",
      "  if (col.a < 0.01) discard;",
      "  gl_FragColor = col;",
      "}",
    ].join(String.fromCharCode(10)),
    transparent: true,
    depthTest: false,
    depthWrite: false,
    side: THREE.DoubleSide,
    toneMapped: false,
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = "buildingRoofIcons";
  mesh.frustumCulled = false;
  mesh.renderOrder = 20;
  mesh.raycast = () => {};
  scene.add(mesh);

  let capacity = 0;
  let entries = [];
  const right = new THREE.Vector3();
  const up = new THREE.Vector3();
  const center = new THREE.Vector3();
  const view = new THREE.Vector3();
  const projected = new THREE.Vector3();
  const source = [];
  const order = [];
  const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]];

  function allocate(count) {
    capacity = Math.max(32, count);
    for (const [name, size] of [["position", 3], ["uv", 2], ["aAlpha", 1]]) {
      const attr = new THREE.BufferAttribute(new Float32Array(capacity * 4 * size), size);
      attr.setUsage(THREE.DynamicDrawUsage);
      geometry.setAttribute(name, attr);
    }
    const indices = [];
    for (let i = 0; i < capacity; i++) {
      const n = i * 4;
      indices.push(n, n + 1, n + 2, n, n + 2, n + 3);
    }
    geometry.setIndex(indices);
    geometry.dispose();
  }
  allocate(32);

  function update(elapsed, distance, width, height) {
    source.length = 0;
    for (const provider of getProviders()) {
      for (const entry of provider()) {
        if (entry.container.visible && ROOF_ICONS[entry.icon]) source.push(entry);
      }
    }
    if (source.length > capacity) allocate(source.length);
    camera.updateMatrixWorld();
    right.set(1, 0, 0).applyQuaternion(camera.quaternion);
    up.set(0, 1, 0).applyQuaternion(camera.quaternion);

    order.length = 0;
    const pixels = roofIconPixels(distance, width);
    const factor = 2 * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2) / Math.max(1, height);
    for (const entry of source) {
      view.copy(entry.position).applyMatrix4(camera.matrixWorldInverse);
      entry.depth = -view.z;
      if (entry.depth > camera.near) order.push(entry);
    }
    order.sort((a, b) => b.depth - a.depth);

    const pos = geometry.attributes.position;
    const uv = geometry.attributes.uv;
    const alpha = geometry.attributes.aAlpha;
    entries = order;
    order.forEach((entry, i) => {
      const worldSize = pixels * entry.depth * factor;
      const phase = elapsed * 1.5 + i * 1.7;
      const bob = Math.sin(phase) * 1.1;
      const half = worldSize * 0.5;
      // Rest the medallion on the roof without covering existing signs or scaffolding.
      projected.copy(entry.position).project(camera);
      const baseY = (-projected.y * 0.5 + 0.5) * height;
      let topY = baseY;
      const bounds = anchorBounds.get(entry.position);
      if (bounds) {
        for (const point of bounds.scaffoldPoints) {
          view.copy(point).project(camera);
          topY = Math.min(topY, (-view.y * 0.5 + 0.5) * height);
        }
        for (let k = 0; k < bounds.spritePositions.length; k++) {
          const sp = bounds.spritePositions[k];
          const sprite = bounds.sprites[k];
          view.copy(sp).applyMatrix4(camera.matrixWorldInverse);
          const depth = Math.max(camera.near, -view.z);
          view.copy(sp).project(camera);
          const spriteTop = (-view.y * 0.5 + 0.5) * height - sprite.scale.y * sprite.center.y / (depth * factor);
          topY = Math.min(topY, spriteTop);
        }
      }
      center.copy(entry.position).addScaledVector(up, worldSize * (0.45 + (baseY - topY + bob) / pixels));
      const tile = IDS.indexOf(entry.icon);
      const col = tile % GRID;
      const row = Math.floor(tile / GRID);
      for (let k = 0; k < 4; k++) {
        const [x, y] = corners[k];
        const n = i * 4 + k;
        pos.setXYZ(n,
          center.x + (right.x * x + up.x * y) * half,
          center.y + (right.y * x + up.y * y) * half,
          center.z + (right.z * x + up.z * y) * half);
        uv.setXY(n, (col + (x + 1) / 2) / GRID, 1 - (row + (1 - y) / 2) / GRID);
        const glow = 0.96 + 0.04 * (0.5 + 0.5 * Math.sin(phase));
        alpha.setX(n, (entry.empty ? 0.70 : 1) * glow);
      }
      projected.copy(center).project(camera);
      if (!entry.center) entry.center = new THREE.Vector3();
      entry.center.copy(center);
      entry.iconHeight = worldSize;
      entry.x = (projected.x * 0.5 + 0.5) * width;
      entry.y = (-projected.y * 0.5 + 0.5) * height;
      entry.pixels = pixels;
      entry.visible = projected.z >= -1 && projected.z <= 1;
    });
    for (const attr of [pos, uv, alpha]) attr.needsUpdate = true;
    geometry.setDrawRange(0, order.length * 6);
  }

  function pick(x, y) {
    if (!mesh.visible) return null;
    for (let i = entries.length - 1; i >= 0; i--) {
      const e = entries[i];
      if (e.visible && e.container.visible && Math.hypot(x - e.x, y - e.y) <= e.pixels * 0.43 + 3) return e;
    }
    return null;
  }

  return { mesh, update, pick, getEntries: () => entries };
}

export function getRoofIconAtlas() {
  return getAtlas();
}

export function roofIconTile(id) {
  const tile = IDS.indexOf(id);
  return { tile, col: tile % GRID, row: Math.floor(tile / GRID), grid: GRID };
}
