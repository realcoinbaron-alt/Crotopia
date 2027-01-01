/**
 * Pure deterministic per-island story quest engine.
 * Spawns timestamped narrative events per island, scales troop/resource requirements
 * with player power, and awards timed boosters.
 */
import { STORY_TEMPLATES } from "./data/stories.js";
import { BOOSTER_DEFS } from "./data/boosters.js";
import { UNIT_DEFS } from "./data/units.js";

export { STORY_TEMPLATES };

const SPAWN_INTERVAL_MS = 20 * 60 * 1000; // 20 minutes per island slot
const MAX_ACTIVE_STORIES = 3;

export function createInitialStoriesState() {
  return { events: [], lastSpawnSlot: -1, completedCount: 0 };
}

export function ensureStoriesState(state) {
  if (!state.stories || typeof state.stories !== "object") {
    state.stories = createInitialStoriesState();
  }
  if (!Array.isArray(state.stories.events)) state.stories.events = [];
  if (typeof state.stories.lastSpawnSlot !== "number") state.stories.lastSpawnSlot = -1;
  if (typeof state.stories.completedCount !== "number") state.stories.completedCount = 0;
  return state.stories;
}

/** Deterministic hash in [0, 2^31) from string + integer. */
function hashStr(str) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h >>> 0;
}

/** Computes player power (total land army + building levels) to scale story requirements. */
export function computePlayerPower(state) {
  let army = 0;
  let buildingLevels = 0;
  for (const c of Object.values(state.cities || {})) {
    for (const [id, cnt] of Object.entries(c.units || {})) {
      if (cnt > 0 && UNIT_DEFS[id]?.category === "land") army += cnt;
    }
    for (const b of Object.values(c.buildings || {})) buildingLevels += b?.level || 0;
  }
  return { army, buildingLevels, score: army * 10 + buildingLevels * 15 };
}

function instantiateStory(state, island, slot, now) {
  const seed = hashStr(`${state.rngSeed || 1}:${island.id}:${slot}`);
  const tpl = STORY_TEMPLATES[seed % STORY_TEMPLATES.length];
  const power = computePlayerPower(state);
  const baseTroops = Math.max(2, Math.min(40, Math.round(2 + power.army * 0.35 + power.buildingLevels * 0.15)));
  const baseRes = Math.max(120, Math.min(8000, Math.round(120 + power.buildingLevels * 35)));

  const fill = (text, troops, resAmt) =>
    text
      .replace(/\{island\}/g, island.name)
      .replace(/\{troops\}/g, String(troops))
      .replace(/\{wood\}/g, String(resAmt))
      .replace(/\{stone\}/g, String(resAmt))
      .replace(/\{silver\}/g, String(resAmt));

  const options = tpl.options.map((opt) => {
    const troops = opt.kind === "troops" ? Math.max(2, Math.round(baseTroops * (opt.troopMult || 1))) : 0;
    const resAmt = opt.kind === "resource" ? Math.max(80, Math.round(baseRes * (opt.resMult || 1))) : 0;
    return {
      id: opt.id,
      kind: opt.kind,
      label: fill(opt.label, troops, resAmt),
      troopsRequired: troops,
      resource: opt.resource || null,
      resourceAmount: resAmt,
      durationSec: opt.durationSec || 0,
      rewardBooster: opt.rewardBooster,
      rewardName: BOOSTER_DEFS[opt.rewardBooster]?.name || opt.rewardBooster,
      rewardIcon: BOOSTER_DEFS[opt.rewardBooster]?.icon || "⚡",
    };
  });

  return {
    id: `story_${island.id}_${slot}_${tpl.id}`,
    templateId: tpl.id,
    islandId: island.id,
    islandName: island.name,
    x: island.x,
    z: island.z,
    title: fill(tpl.title, baseTroops, baseRes),
    icon: tpl.icon,
    bannerColor: tpl.bannerColor,
    story: fill(tpl.story, baseTroops, baseRes),
    options,
    spawnedAt: now,
    status: "offered", // 'offered' | 'in_progress'
  };
}

/** Deterministically spawns per-island story events over time. */
export function tickStoryEvents(state, now = Date.now()) {
  const st = ensureStoriesState(state);
  const slot = Math.floor(now / SPAWN_INTERVAL_MS);
  if (st.lastSpawnSlot === slot && st.events.length > 0) return false;

  const islands = state.world?.islands || [];
  if (!islands.length) return false;
  const activeCount = st.events.filter((e) => e.status === "offered" || e.status === "in_progress").length;
  if (activeCount >= MAX_ACTIVE_STORIES) {
    st.lastSpawnSlot = slot;
    return false;
  }

  // Prefer islands where the player holds a city (plus neighbors)
  const playerIslandIds = new Set(Object.values(state.cities || {}).map((c) => c.islandId));
  const candidates = islands.filter((i) => playerIslandIds.has(i.id));
  const pool = candidates.length ? candidates : islands.slice(0, 3);
  const pickedIsland = pool[hashStr(`${state.rngSeed || 1}:pick:${slot}`) % pool.length];

  const ev = instantiateStory(state, pickedIsland, slot, now);
  if (!st.events.some((e) => e.id === ev.id)) {
    st.events.unshift(ev);
  }
  st.lastSpawnSlot = slot;
  return true;
}

export function getActiveStoryEvents(state) {
  return ensureStoriesState(state).events;
}
