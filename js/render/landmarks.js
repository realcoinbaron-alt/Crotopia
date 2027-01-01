import * as THREE from "three";
import { getIslandHeight } from "./island.js";

/** Two dedicated landmark plots in the city view. */
export const LANDMARK_PLOTS = [
  { x: -2.2, z: 6.2, rotY: 3.24 },
  { x: 9.6, z: -0.6, rotY: -0.4 },
];

const M = {
  marble: new THREE.MeshStandardMaterial({ color: 0xf1ece1, roughness: 0.62 }),
  marbleShade: new THREE.MeshStandardMaterial({ color: 0xd8d0c0, roughness: 0.7 }),
  limestone: new THREE.MeshStandardMaterial({ color: 0xd9c9a6, roughness: 0.85 }),
  tile: new THREE.MeshStandardMaterial({ color: 0xb5562f, roughness: 0.8 }),
  bronze: new THREE.MeshStandardMaterial({ color: 0x9c6b32, roughness: 0.38, metalness: 0.65 }),
  gold: new THREE.MeshStandardMaterial({ color: 0xe6b93f, roughness: 0.3, metalness: 0.7 }),
  wood: new THREE.MeshStandardMaterial({ color: 0x6e4a2a, roughness: 0.9 }),
  red: new THREE.MeshStandardMaterial({ color: 0xa8322a, roughness: 0.8 }),
  blue: new THREE.MeshStandardMaterial({ color: 0x2f5f9e, roughness: 0.8 }),
  fire: new THREE.MeshStandardMaterial({ color: 0xffb13b, emissive: 0xff7a1a, emissiveIntensity: 1.4 }),
  dirt: new THREE.MeshStandardMaterial({ color: 0x9a7b52, roughness: 1 }),
  locked: new THREE.MeshStandardMaterial({ color: 0x8d8a80, roughness: 1 }),
};

function box(w, h, d, mat, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}
function cyl(rt, rb, h, mat, x = 0, y = 0, z = 0, seg = 12) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), mat);
  m.position.set(x, y, z);
  m.castShadow = true;
  return m;
}
function columns(g, n, radius, h, y, mat = M.marble, arc = Math.PI * 2, start = 0) {
  for (let i = 0; i < n; i++) {
    const a = start + (arc / (arc >= Math.PI * 2 - 0.01 ? n : Math.max(1, n - 1))) * i;
    g.add(cyl(0.13, 0.16, h, mat, Math.cos(a) * radius, y + h / 2, Math.sin(a) * radius, 8));
  }
}
function pediment(w, h, d, mat) {
  const shape = new THREE.Shape();
  shape.moveTo(-w / 2, 0);
  shape.lineTo(w / 2, 0);
  shape.lineTo(0, h);
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, { depth: d, bevelEnabled: false });
  geo.translate(0, 0, -d / 2);
  return new THREE.Mesh(geo, mat);
}

function base(g, r = 3.2) {
  g.add(cyl(r, r + 0.15, 0.25, M.limestone, 0, 0.12, 0, 24));
}

function theater(g, lvl) {
  base(g, 3.4);
  const tiers = 3 + Math.floor(lvl / 4);
  for (let t = 0; t < tiers; t++) {
    const r = 3.1 - t * 0.32;
    const ring = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 0.32, 28, 1, false, Math.PI * 0.05, Math.PI * 0.9), t % 2 ? M.marbleShade : M.marble);
    ring.position.y = 0.4 + t * 0.32;
    ring.rotation.y = Math.PI;
    g.add(ring);
  }
  g.add(cyl(1.25, 1.25, 0.12, M.tile, 0, 0.3, 0.9, 24));
  const h = 1.6 + lvl * 0.06;
  g.add(box(4.6, h, 0.7, M.marble, 0, 0.25 + h / 2, 2.2));
  g.add(box(4.8, 0.18, 0.85, M.red, 0, 0.3 + h, 2.2));
  if (lvl >= 8) for (let i = -2; i <= 2; i++) g.add(cyl(0.1, 0.12, 1.0, M.marble, i * 0.9, 0.95 + h, 1.95, 8));
  if (lvl >= 14) g.add(box(4.6, 0.2, 0.8, M.gold, 0, 2.0 + h, 1.95));
}

function library(g, lvl) {
  base(g, 3.3);
  for (let s = 0; s < 3; s++) g.add(box(5.6 - s * 0.3, 0.18, 3.8 - s * 0.3, M.marbleShade, 0, 0.33 + s * 0.18, 0));
  const h = 2.0 + lvl * 0.05;
  g.add(box(4.4, h, 2.4, M.marble, 0, 0.8 + h / 2, -0.3));
  const n = 6 + Math.floor(lvl / 5);
  for (let i = 0; i < n; i++) g.add(cyl(0.14, 0.17, h, M.marble, -2.3 + (4.6 * i) / (n - 1), 0.8 + h / 2, 1.25, 8));
  g.add(box(5.2, 0.35, 3.4, M.marble, 0, 0.8 + h + 0.17, 0.1));
  g.add(box(5.2, 0.14, 3.45, M.blue, 0, 0.8 + h + 0.1, 0.1));
  const roof = box(5.4, 0.25, 3.6, M.tile, 0, 0.8 + h + 0.5, 0.1);
  g.add(roof);
  const p = pediment(5.2, 0.8, 0.2, M.marble);
  p.position.set(0, 0.8 + h + 0.35, 1.85);
  g.add(p);
  if (lvl >= 10) { const q = pediment(5.2, 0.8, 0.2, M.marble); q.position.set(0, 0.8 + h + 0.35, -1.65); g.add(q); }
}

function beacon(g, lvl) {
  base(g, 2.6);
  const h = 3.2 + lvl * 0.18;
  g.add(box(2.6, 0.6, 2.6, M.limestone, 0, 0.55, 0));
  g.add(box(1.9, h, 1.9, M.marble, 0, 0.85 + h / 2, 0));
  for (let i = 0; i < 3; i++) g.add(box(2.0, 0.08, 2.0, M.marbleShade, 0, 1.4 + (h * i) / 3, 0));
  g.add(box(2.4, 0.3, 2.4, M.marble, 0, 0.85 + h + 0.15, 0));
  for (const [x, z] of [[-0.8, -0.8], [0.8, -0.8], [-0.8, 0.8], [0.8, 0.8]]) g.add(cyl(0.1, 0.12, 1.1, M.marble, x, 1.55 + h, z, 8));
  g.add(cyl(0.45, 0.6, 0.35, M.bronze, 0, 1.2 + h, 0, 10));
  const flame = new THREE.Mesh(new THREE.ConeGeometry(0.42, 1.1, 8), M.fire);
  flame.position.y = 1.9 + h;
  g.add(flame);
  const cap = new THREE.Mesh(new THREE.ConeGeometry(1.6, 0.9, 4), M.tile);
  cap.rotation.y = Math.PI / 4;
  cap.position.y = 2.55 + h;
  g.add(cap);
  if (lvl >= 10) g.add(cyl(0.08, 0.08, 0.6, M.gold, 0, 3.25 + h, 0, 6));
}

function guardian(g, lvl) {
  base(g, 2.8);
  g.add(box(2.4, 0.5, 2.4, M.marbleShade, 0, 0.5, 0));
  g.add(box(1.8, 0.9, 1.8, M.marble, 0, 1.2, 0));
  const s = 1 + lvl * 0.025;
  const st = new THREE.Group();
  st.position.y = 1.65;
  st.scale.setScalar(s);
  st.add(box(0.55, 1.3, 0.35, M.bronze, -0.22, 0.65, 0));
  st.add(box(0.55, 1.3, 0.35, M.bronze, 0.22, 0.65, 0));
  st.add(box(1.25, 1.5, 0.6, M.bronze, 0, 2.05, 0));
  st.add(cyl(0.34, 0.38, 0.6, M.bronze, 0, 3.1, 0, 10));
  const helm = new THREE.Mesh(new THREE.SphereGeometry(0.42, 10, 8), M.bronze);
  helm.position.y = 3.45;
  st.add(helm);
  st.add(box(0.1, 0.7, 0.5, M.red, 0, 3.85, -0.05));
  const shield = cyl(0.75, 0.75, 0.12, M.bronze, -1.05, 1.9, 0.25, 18);
  shield.rotation.x = Math.PI / 2;
  st.add(shield);
  const spear = cyl(0.05, 0.05, 4.6, M.bronze, 1.0, 2.3, 0.1, 6);
  st.add(spear);
  g.add(st);
}

function oracle(g, lvl) {
  base(g, 3.0);
  for (let s = 0; s < 3; s++) g.add(cyl(2.6 - s * 0.2, 2.6 - s * 0.2, 0.16, M.marbleShade, 0, 0.32 + s * 0.16, 0, 24));
  const h = 1.9 + lvl * 0.05;
  g.add(cyl(1.25, 1.3, h, M.marble, 0, 0.8 + h / 2, 0, 18));
  columns(g, 8 + Math.floor(lvl / 4), 2.05, h, 0.8);
  g.add(cyl(2.45, 2.45, 0.3, M.marble, 0, 0.8 + h + 0.15, 0, 24));
  g.add(cyl(2.5, 2.5, 0.1, M.blue, 0, 0.8 + h + 0.12, 0, 24));
  const roof = new THREE.Mesh(new THREE.ConeGeometry(2.6, 1.1, 24), M.tile);
  roof.position.y = 0.8 + h + 0.85;
  g.add(roof);
  g.add(cyl(0.35, 0.45, 0.5, M.gold, 0, 0.8 + h + 1.6, 0, 8));
  if (lvl >= 6) { const smoke = new THREE.Mesh(new THREE.SphereGeometry(0.25, 8, 6), new THREE.MeshStandardMaterial({ color: 0xffffff, transparent: true, opacity: 0.55 })); smoke.position.y = 1.6 + h + 1.4; g.add(smoke); }
}

function warCollege(g, lvl) {
  base(g, 3.3);
  const h = 2.2 + lvl * 0.05;
  g.add(box(5.0, h, 3.2, M.limestone, 0, 0.25 + h / 2, -0.2));
  g.add(box(1.0, 1.6, 0.1, M.wood, 0, 1.05, 1.45));
  const n = 4 + Math.floor(lvl / 6);
  for (let i = 0; i < n; i++) g.add(cyl(0.16, 0.19, h * 0.8, M.marble, -2.1 + (4.2 * i) / (n - 1), 0.25 + h * 0.4, 1.9, 8));
  g.add(box(5.4, 0.3, 1.4, M.marble, 0, 0.25 + h * 0.8 + 0.15, 1.9));
  const roof = box(5.4, 0.3, 3.8, M.tile, 0, 0.4 + h, -0.1);
  g.add(roof);
  for (let i = -2; i <= 2; i++) {
    const sh = cyl(0.38, 0.38, 0.1, i % 2 ? M.red : M.bronze, i * 0.9, 1.6, 1.42, 14);
    sh.rotation.x = Math.PI / 2;
    g.add(sh);
  }
  if (lvl >= 8) g.add(box(0.12, 1.6, 0.12, M.wood, 2.6, h + 1.0, -1.4)), g.add(box(0.9, 0.55, 0.04, M.red, 3.05, h + 1.5, -1.4));
}

function treasury(g, lvl) {
  base(g, 2.9);
  for (let s = 0; s < 2; s++) g.add(box(4.2 - s * 0.3, 0.2, 3.6 - s * 0.3, M.marbleShade, 0, 0.35 + s * 0.2, 0));
  const h = 2.0 + lvl * 0.05;
  g.add(box(3.2, h, 2.8, M.marble, 0, 0.65 + h / 2, -0.2));
  g.add(box(1.0, 1.5, 0.12, M.bronze, 0, 1.4, 1.25));
  for (const x of [-1.25, 1.25]) g.add(cyl(0.18, 0.2, h, M.marble, x, 0.65 + h / 2, 1.35, 8));
  g.add(box(3.6, 0.3, 3.2, M.marble, 0, 0.65 + h + 0.15, 0));
  const p = pediment(3.6, 0.9, 0.25, M.marble);
  p.position.set(0, 0.65 + h + 0.3, 1.5);
  g.add(p);
  const roof = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 2.4, 1.0, 4), M.tile);
  roof.rotation.y = Math.PI / 4;
  roof.scale.z = 0.8;
  roof.position.y = 0.65 + h + 0.8;
  g.add(roof);
  if (lvl >= 5) for (const x of [-1.9, 1.9]) { g.add(cyl(0.3, 0.25, 0.5, M.bronze, x, 0.9, 1.9, 10)); }
  if (lvl >= 12) g.add(box(0.3, 0.3, 0.1, M.gold, 0, 1.2 + h, 1.55));
}

function monument(g, lvl) {
  base(g, 2.8);
  for (let s = 0; s < 3; s++) g.add(box(3.2 - s * 0.4, 0.25, 3.2 - s * 0.4, M.marbleShade, 0, 0.37 + s * 0.25, 0));
  const h = 3.0 + lvl * 0.16;
  g.add(box(1.3, h, 0.8, M.marble, 0, 1.0 + h / 2, 0));
  g.add(box(1.5, 0.25, 1.0, M.marble, 0, 1.0 + h + 0.12, 0));
  g.add(box(1.34, 0.5, 0.84, M.blue, 0, 1.0 + h * 0.55, 0));
  const fig = new THREE.Group();
  fig.position.y = 1.25 + h;
  fig.add(box(0.5, 1.1, 0.35, M.gold, 0, 0.55, 0));
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.24, 10, 8), M.gold);
  head.position.y = 1.3;
  fig.add(head);
  const wingL = box(0.9, 0.12, 0.4, M.gold, -0.6, 0.9, 0); wingL.rotation.z = 0.5;
  const wingR = box(0.9, 0.12, 0.4, M.gold, 0.6, 0.9, 0); wingR.rotation.z = -0.5;
  fig.add(wingL, wingR);
  g.add(fig);
  if (lvl >= 6) for (const x of [-1.6, 1.6]) g.add(cyl(0.25, 0.3, 0.7, M.bronze, x, 0.6, 1.4, 8));
}

const BUILDERS = { theater, library, harbor_beacon: beacon, bronze_guardian: guardian, oracle, war_college: warCollege, treasury, monument };

export function buildLandmarkModel(id, level) {
  const g = new THREE.Group();
  (BUILDERS[id] || monument)(g, Math.max(1, level));
  return g;
}

function signTexture(text, sub) {
  const c = document.createElement("canvas");
  c.width = 512; c.height = 160;
  const ctx = c.getContext("2d");
  ctx.fillStyle = "#6b4a28";
  ctx.fillRect(0, 0, 512, 160);
  ctx.strokeStyle = "#e8c77a";
  ctx.lineWidth = 10;
  ctx.strokeRect(8, 8, 496, 144);
  ctx.fillStyle = "#fff3d0";
  ctx.textAlign = "center";
  ctx.font = "bold 52px Georgia, serif";
  ctx.fillText(text, 256, 70);
  ctx.font = "40px Georgia, serif";
  ctx.fillText(sub, 256, 128);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function emptyPlot(locked) {
  const g = new THREE.Group();
  g.add(box(5.2, 0.18, 5.2, locked ? M.locked : M.dirt, 0, 0.09, 0));
  for (const [x, z] of [[-2.4, -2.4], [2.4, -2.4], [-2.4, 2.4], [2.4, 2.4]]) g.add(box(0.35, 0.3, 0.35, M.limestone, x, 0.2, z));
  g.add(cyl(0.08, 0.08, 1.6, M.wood, 0, 0.8, 1.9, 6));
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(3.6, 1.12), new THREE.MeshBasicMaterial({ map: signTexture("Landmark", locked ? "Unlocks: Senate Lv.10" : "choose 1 of 8"), side: THREE.DoubleSide }));
  sign.position.set(0, 1.9, 1.9);
  g.add(sign);
  return g;
}

export function createLandmarkRenderer(scene) {
  const root = new THREE.Group();
  root.name = "landmarks";
  scene.add(root);
  const slots = [];
  const interactive = [];
  LANDMARK_PLOTS.forEach((p, i) => {
    const container = new THREE.Group();
    container.position.set(p.x, getIslandHeight(p.x, p.z) - 0.05, p.z);
    container.rotation.y = p.rotY;
    root.add(container);
    const hit = new THREE.Mesh(new THREE.BoxGeometry(5.4, 5, 5.4), new THREE.MeshBasicMaterial({ visible: false }));
    hit.position.y = 2.2;
    hit.userData.landmarkSlot = i;
    container.add(hit);
    interactive.push(hit);
    slots.push({ container, content: null, sig: "" });
  });

  function sync(state, city) {
    const senate = city.buildings?.senate?.level ?? 0;
    LANDMARK_PLOTS.forEach((_, i) => {
      const slot = slots[i];
      const l = city.landmarks?.[i] || null;
      const locked = senate < 10;
      const sig = l ? l.id + ":" + l.level + ":" + (l.build ? 1 : 0) : "empty" + locked;
      if (sig === slot.sig) return;
      slot.sig = sig;
      if (slot.content) slot.container.remove(slot.content);
      const content = l && l.level >= 1 ? buildLandmarkModel(l.id, l.level) : emptyPlot(locked);
      if (l && l.level < 1) {
        const scaffold = new THREE.Mesh(new THREE.BoxGeometry(4.4, 2.4, 4.4), new THREE.MeshStandardMaterial({ color: 0xb08a55, transparent: true, opacity: 0.45, wireframe: true }));
        scaffold.position.y = 1.2;
        content.add(scaffold);
      }
      content.traverse((o) => { if (o.isMesh && o !== undefined) o.userData.landmarkSlot = i; });
      slot.container.add(content);
      slot.content = content;
    });
  }
  return { root, slots, sync, getInteractiveMeshes: () => interactive, getSlotPosition: (i) => slots[i].container.position.clone() };
}
