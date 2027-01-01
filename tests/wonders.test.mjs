import test from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  STATE_VERSION, STORAGE_KEY, applyAction, createGameStore, createInitialState,
  getActiveCity, loadState, migrate, saveState, tickState,
} from "../js/game/state.js";
import { WONDER_CONFIG, getWonderStageCost } from "../js/game/data/wonders.js";
import { canDonateToWonder, getWonderStandings, getWonderUnlockProgress } from "../js/game/wonders.js";
import { createWonderDebugState, isWonderDebugRequested, DEBUG_WONDERS_STORAGE_KEY } from "../js/game/debug-wonders.js";

const t0 = 1700000000000;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
function memory() {
  const m = new Map();
  return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) };
}
function assertEmpty(s) {
  for (const site of Object.values(s.wonders.sites)) {
    assert.equal(site.stage, 0);
    assert.equal(site.ownerAllianceId, null);
    assert.equal(site.ownerAllianceName, null);
    assert.equal(site.buildEndsAt, null);
    assert.deepEqual(site.donated, { wood: 0, stone: 0, silver: 0 });
  }
  assert.equal(s.wonders.winner, null);
  assert.deepEqual(s.wonders.hallOfFame, []);
}

test("fresh saves stay locked and AI cannot build before either unlock condition", () => {
  const s = createInitialState(t0);
  assert.equal(s.wonders.unlocked, false);
  assertEmpty(s);
  const seed = s.rngSeed;
  applyAction(s, { type: "createAlliance", name: "Early Builders" }, t0);
  const early = applyAction(s, { type: "donateWonder", wonderId: "lighthouse", wood: 100, stone: 100, silver: 100 }, t0);
  assert.equal(early.ok, false);

  for (const delta of [60000, 86400000, WONDER_CONFIG.unlockAfterMs - 1]) {
    tickState(s, t0 + delta);
    assert.equal(s.wonders.unlocked, false);
    assertEmpty(s);
    assert.deepEqual(getWonderStandings(s), []);
  }
  const p = getWonderUnlockProgress(s, t0 + 86400000);
  assert.equal(p.remainingMs, 6 * 86400000);
  assert.ok(p.topAlliancePoints < p.requiredPoints);

  const at = t0 + WONDER_CONFIG.unlockAfterMs;
  tickState(s, at);
  assert.equal(s.wonders.unlocked, true);
  assert.equal(s.wonders.lastAiWonderTickAt, at);
  assertEmpty(s);
  tickState(s, at + WONDER_CONFIG.aiTickIntervalMs * 4);
  assert.ok(getWonderStandings(s).some((r) => !r.isSelf), "AI starts racing after unlock");
  assert.notEqual(seed, undefined);
});

test("alliance points unlock wonders early", () => {
  const s = createInitialState(t0);
  for (const ai of Object.values(s.world.aiCities)) ai.level = 10;
  tickState(s, t0 + 1000);
  assert.equal(s.wonders.unlocked, true);
  assert.equal(s.wonders.unlockedAt, t0 + 1000);
  assertEmpty(s);
});

test("version 14 migration removes pre-unlock progress and preserves legitimate races", () => {
  const old = createInitialState(t0);
  old.version = 13;
  Object.assign(old.wonders.sites.pyramid, {
    ownerAllianceId: "ai_delian", ownerAllianceName: "Delian League", stage: 3,
    donated: { wood: 10, stone: 20, silver: 30 }, buildEndsAt: t0 + 90000,
  });
  Object.assign(old.wonders.sites.zeus, {
    ownerAllianceId: "ai_delian", ownerAllianceName: "Delian League", stage: 5,
  });
  const m = migrate(structuredClone(old), t0 + 1000);
  assert.equal(STATE_VERSION, 22);
  assert.equal(m.version, 22);
  assert.equal(m.wonders.unlocked, false);
  assertEmpty(m);
  assert.equal(getActiveCity(m).resources.wood, 260);
  assert.deepEqual(migrate(structuredClone(m), t0 + 1000), m);

  const premature = structuredClone(old);
  premature.wonders.unlocked = true;
  premature.wonders.unlockedAt = t0 + 500;
  const fixed = migrate(premature, t0 + 1000);
  assert.equal(fixed.wonders.unlocked, false);
  assertEmpty(fixed);

  const legitimate = createInitialState(t0);
  const at = t0 + WONDER_CONFIG.unlockAfterMs;
  tickState(legitimate, at);
  tickState(legitimate, at + WONDER_CONFIG.aiTickIntervalMs * 4);
  legitimate.version = 13;
  const before = structuredClone(legitimate.wonders);
  assert.deepEqual(migrate(legitimate, at + WONDER_CONFIG.aiTickIntervalMs * 4).wonders, before);

  const storage = memory();
  saveState(old, storage);
  const original = Date.now;
  Date.now = () => t0 + 1000;
  try {
    const loaded = loadState(storage);
    assert.equal(loaded.wonders.unlocked, false);
    assert.equal(JSON.parse(storage.getItem(STORAGE_KEY)).version, 22);
    assertEmpty(JSON.parse(storage.getItem(STORAGE_KEY)));
  } finally {
    Date.now = original;
  }

  const v12 = createInitialState(t0);
  v12.version = 12;
  delete v12.wonders;
  const upgraded = migrate(v12, t0 + 1000);
  assert.equal(upgraded.wonders.unlocked, false);
  assertEmpty(upgraded);
});

test("AI wonder race is deterministic", () => {
  const a = createInitialState(t0), b = createInitialState(t0);
  for (const s of [a, b]) {
    tickState(s, t0 + WONDER_CONFIG.unlockAfterMs);
    tickState(s, t0 + WONDER_CONFIG.unlockAfterMs + 86400000);
  }
  assert.deepEqual(a.wonders, b.wonders);
  assert.ok(getWonderStandings(a).length > 0);
});

test("wonder debug setup is opt-in and provides a playable isolated endgame", () => {
  assert.equal(isWonderDebugRequested(""), false);
  assert.equal(isWonderDebugRequested("?debug=other"), false);
  assert.equal(isWonderDebugRequested("?debug=wonders"), true);
  const normal = createInitialState(t0);
  assert.equal(normal.wonders.unlocked, false);
  assert.equal(normal.wonders.debug, undefined);

  const normalStorage = memory();
  saveState(normal, normalStorage);
  const before = normalStorage.getItem(STORAGE_KEY);
  const debugStorage = {
    ...memory(),
  };
  const s = createWonderDebugState(t0);
  const store = createGameStore(s, debugStorage);
  assert.equal(s.wonders.unlocked, true);
  assert.ok(s.social.alliances[s.social.playerAllianceId]);
  assert.equal(getActiveCity(s).islandId, "isl_crete");
  assert.equal(canDonateToWonder(s, "pyramid", t0).ok, true);
  const city = getActiveCity(s);

  let now = t0;
  for (let stage = 1; stage <= WONDER_CONFIG.maxStage; stage++) {
    const c = getWonderStageCost(stage);
    for (const k of ["wood", "stone", "silver"]) assert.ok(city.resources[k] >= c[k]);
    const r = store.dispatch({ type: "donateWonder", wonderId: "pyramid", ...city.resources }, now);
    // Resources are fractional; floor them below if needed by checking the result.
    assert.equal(r.ok, true);
    assert.equal(r.startedBuild, true);
    now = s.wonders.sites.pyramid.buildEndsAt;
    store.tick(now);
  }
  assert.equal(s.wonders.sites.pyramid.stage, WONDER_CONFIG.maxStage);
  assert.equal(normalStorage.getItem(STORAGE_KEY), before);
  assert.notEqual(DEBUG_WONDERS_STORAGE_KEY, STORAGE_KEY);
  assert.equal(migrate(structuredClone(s), now).wonders.unlocked, true);
  assert.equal(applyAction(normal, { type: "debugWonders" }, t0).ok, false);
  assert.equal(normal.wonders.unlocked, false);
});

test("multiplayer server ignores wonder debug requests and shares validated wonders", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "crotopia-wonders-"));
  const file = path.join(dir, "world.json");
  const port = 18894;
  let srv;
  const clients = [];

  async function start() {
    srv = spawn("node", ["server/index.js"], {
      cwd: fileURLToPath(new URL("..", import.meta.url)),
      env: { ...process.env, PORT: String(port), CROTOPIA_WORLD_FILE: file, DEBUG: "wonders" },
      stdio: ["ignore", "pipe", "pipe"],
    });
    await new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error("Server start timeout")), 5000);
      srv.stdout.on("data", (d) => { if (String(d).includes("listening")) { clearTimeout(timer); resolve(); } });
      srv.on("exit", (code) => { clearTimeout(timer); reject(new Error("Server exited " + code)); });
    });
  }
  async function stop() {
    for (const c of clients.splice(0)) c.ws.close();
    if (srv && srv.exitCode === null) {
      const exited = new Promise((r) => srv.once("exit", r));
      srv.kill("SIGTERM");
      await exited;
    }
  }
  async function connect(name) {
    const ws = new WebSocket("ws://127.0.0.1:" + port + "/?debug=wonders");
    const c = { ws, state: null, messages: [], seq: 0 };
    clients.push(c);
    ws.addEventListener("message", (e) => {
      const m = JSON.parse(e.data);
      c.messages.push(m);
      if (m.state) c.state = m.state;
    });
    await new Promise((resolve, reject) => { ws.addEventListener("open", resolve); ws.addEventListener("error", reject); });
    ws.send(JSON.stringify({ type: "login", name, debug: "wonders", state: createWonderDebugState() }));
    await waitFor(() => c.state);
    return c;
  }
  async function waitFor(fn) {
    for (let i = 0; i < 100; i++) {
      if (fn()) return;
      await sleep(30);
    }
    throw new Error("Timed out waiting for server");
  }
  async function action(c, a) {
    const requestId = ++c.seq;
    c.ws.send(JSON.stringify({ type: "action", requestId, action: a, debug: "wonders" }));
    await waitFor(() => c.messages.some((m) => m.type === "actionResult" && m.requestId === requestId));
    return c.messages.find((m) => m.type === "actionResult" && m.requestId === requestId).result;
  }

  try {
    await start();
    const http = await fetch("http://127.0.0.1:" + port + "/?debug=wonders");
    assert.equal(http.status, 200);
    const a = await connect("Alpha");
    const b = await connect("Beta");
    for (const c of [a, b]) {
      assert.equal(c.state.wonders.unlocked, false);
      assert.equal(c.state.wonders.debug, undefined);
      assert.equal(c.state.social.playerAllianceId, null);
      assert.equal(Object.keys(c.state.cities).length, 1);
      assertEmpty(c.state);
    }
    assert.equal(a.state.world.rankings.players.length, 2);

    for (const type of ["debugWonders", "debug", "wonders"]) {
      assert.equal((await action(a, { type, debug: "wonders" })).ok, false);
    }
    a.ws.send(JSON.stringify({ type: "debug", debug: "wonders" }));
    assert.equal((await action(a, { type: "createAlliance", name: "Shared Builders" })).ok, true);
    assert.equal((await action(a, {
      type: "donateWonder", wonderId: "lighthouse", wood: 100, stone: 100, silver: 100, debug: "wonders",
    })).ok, false);
    assert.equal(a.state.wonders.unlocked, false);

    const unlock = a.state.wonders.worldStartedAt + WONDER_CONFIG.unlockAfterMs;
    a.ws.send(JSON.stringify({ type: "tickNow", now: unlock }));
    await waitFor(() => a.state.wonders.unlocked && b.state.wonders.unlocked);
    assert.equal((await action(a, { type: "donateWonder", wonderId: "lighthouse", wood: -5 })).ok, false);
    const donated = await action(a, { type: "donateWonder", wonderId: "lighthouse", wood: 100, stone: 100, silver: 100 });
    assert.equal(donated.ok, true, donated.error);
    await waitFor(() => b.state.wonders.sites.lighthouse.donated.wood === 100);
    assert.equal(b.state.wonders.sites.lighthouse.ownerAllianceName, "Shared Builders");

    await stop();
    await start();
    const again = await connect("Alpha");
    assert.equal(again.state.wonders.sites.lighthouse.donated.wood, 100);
    assert.equal(again.state.wonders.debug, undefined);

    // Old server saves are migrated when the server starts.
    await stop();
    const old = createInitialState(Date.now());
    old.playerName = "Alpha";
    old.version = 13;
    Object.assign(old.wonders.sites.pyramid, { ownerAllianceId: "ai_delian", ownerAllianceName: "Delian League", stage: 2 });
    fs.writeFileSync(file, JSON.stringify({
      players: { Alpha: old }, pvpMovements: [], pvpSupport: [], alliances: old.social.alliances, chat: [],
    }));
    await start();
    const migrated = await connect("Alpha");
    assert.equal(migrated.state.version, STATE_VERSION);
    assert.equal(migrated.state.wonders.unlocked, false);
    assertEmpty(migrated.state);
  } finally {
    await stop();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
