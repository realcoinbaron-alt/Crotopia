import test from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

test("3-client shared-world PvP multiplayer: presence, alliance, support, PvP attack, and JSON persistence", async () => {
  const tmpFile = path.join(os.tmpdir(), `crotopia_world_test_${Date.now()}.json`);
  const PORT = 8093;
  const srv = spawn("node", ["server/index.js"], {
    cwd: "/workspace/grepolis-game",
    env: { ...process.env, CROTOPIA_TEST: "1", PORT: String(PORT), CROTOPIA_WORLD_FILE: tmpFile },
    stdio: "pipe",
  });

  await new Promise((r) => setTimeout(r, 600));

  function connectClient(name) {
    return new Promise((resolve, reject) => {
      const ws = new WebSocket(`ws://127.0.0.1:${PORT}`);
      const inbox = [];
      let latestState = null;
      ws.addEventListener("open", () => {
        ws.send(JSON.stringify({ type: "login", name }));
      });
      ws.addEventListener("message", (ev) => {
        const msg = JSON.parse(ev.data);
        inbox.push(msg);
        if (msg.state) latestState = msg.state;
        if (msg.type === "snapshot" && inbox.length === 1) {
          resolve({
            name,
            ws,
            inbox,
            getState: () => latestState,
            send: (obj) => ws.send(JSON.stringify(obj)),
          });
        }
      });
      ws.addEventListener("error", reject);
    });
  }

  try {
    const [c1, c2, c3] = await Promise.all([
      connectClient("CoinBaron"),
      connectClient("Athena"),
      connectClient("Leonidas"),
    ]);
    await new Promise((r) => setTimeout(r, 350));

    // 1. Verify all 3 see each other's cities on the shared world map
    const rivals1 = Object.values(c1.getState().world.playerCities || {});
    assert.equal(rivals1.length, 2, "CoinBaron should see Athena and Leonidas on world map");
    const leoCity = rivals1.find((c) => c.owner === "Leonidas");
    assert.ok(leoCity, "Leonidas city visible");

    // Shared islands and traits are identical for every multiplayer client.
    for (const c of [c1, c2, c3]) {
      const st = c.getState();
      assert.equal(st.world.layoutVersion, 22);
      assert.equal(st.world.seed, c1.getState().world.seed);
      assert.deepEqual(st.world.islands.map((i) => i.trait), c1.getState().world.islands.map((i) => i.trait));
      for (const city of Object.values(st.cities)) {
        const isl = st.world.islands.find((i) => i.id === city.islandId);
        assert.deepEqual(city.islandTrait.modifiers, isl.trait.modifiers);
      }
    }

    // 2. CoinBaron founds alliance, Athena joins, and CoinBaron sends PM to Leonidas
    c1.send({ type: "action", requestId: 1, action: { type: "createAlliance", name: "Crotopia Pact", tag: "CRO" } });
    await new Promise((r) => setTimeout(r, 200));
    const alId = c1.getState().social.playerAllianceId;
    assert.ok(alId);
    c2.send({ type: "action", requestId: 2, action: { type: "joinAlliance", allianceId: alId } });
    c1.send({ type: "action", requestId: 3, action: { type: "sendMessage", to: "Leonidas", text: "Prepare for battle!" } });
    await new Promise((r) => setTimeout(r, 250));
    assert.ok(c3.getState().social.messages.some((m) => m.text === "Prepare for battle!"));

    // 3. CoinBaron sends PvP Attack against Leonidas (using 3 starting Hoplites, same or sea)
    // Ensure Leonidas is reachable by land or give transport if on another island
    if (c1.getState().cities[c1.getState().activeCityId].islandId !== leoCity.islandId) {
      c1.send({ type: "action", requestId: 4, action: { type: "buildShip", unit: "transport", count: 1 } });
      c1.send({ type: "tickNow", now: Date.now() + 60000 });
      await new Promise((r) => setTimeout(r, 250));
    }
    const atkUnits = { hoplite: 3 };
    if (c1.getState().cities[c1.getState().activeCityId].units.transport > 0) atkUnits.transport = 1;
    c1.send({
      type: "action",
      requestId: 5,
      action: { type: "sendAttack", targetId: leoCity.id, units: atkUnits, fastTestSec: 2 },
    });
    await new Promise((r) => setTimeout(r, 250));

    // Fast-forward server timestamps to resolve PvP battle
    c1.send({ type: "tickNow", now: Date.now() + 180000 });
    await new Promise((r) => setTimeout(r, 350));

    // 4. Both attacker (CoinBaron) and defender (Leonidas) received the PvP Battle Report!
    assert.ok(c1.getState().reports.length >= 1, "Attacker received PvP battle report");
    assert.ok(c3.getState().reports.length >= 1, "Defender received PvP battle report");

    // 4b. Shared village ownership, remote reputation takeover & upgrade sync across all 3 clients
    // CoinBaron (index 0) is on Delos; Syros is another island.
    const c1State = c1.getState();
    // First verify takeover on an island where the player has a city is rejected
    c1.send({ type: "action", requestId: 20, action: { type: "villageTakeover", villageId: "v_delos_1" } });
    await new Promise((r) => setTimeout(r, 150));
    const takeFail = c1.inbox.find((m) => m.requestId === 20);
    assert.equal(takeFail?.result?.ok, false, "Server rejects reputation takeover on own island");
    assert.match(takeFail.result.error, /Unlock its villages with resources/);

    // Advance time to accumulate resources, recruit troops, and defeat ai_sparta on Delos for reputation
    let simNow = Date.now() + 240000;
    for (let wave = 0; wave < 9; wave++) {
      simNow += 1800000; // +30m resources
      c1.send({ type: "tickNow", now: simNow });
      await new Promise((r) => setTimeout(r, 90));
      c1.send({ type: "action", requestId: 30 + wave * 3, action: { type: "recruit", unit: "slinger", count: 6 } });
      simNow += 300000;
      c1.send({ type: "tickNow", now: simNow });
      await new Promise((r) => setTimeout(r, 90));
      c1.send({ type: "action", requestId: 31 + wave * 3, action: { type: "raidVillage", villageId: "v_delos_3", units: { slinger: 6 } } });
      simNow += 120000;
      c1.send({ type: "tickNow", now: simNow });
      await new Promise((r) => setTimeout(r, 90));
    }
    // Also send a stronger attack on ai_sparta (on Delos) so reputation easily exceeds 24
    simNow += 3600000;
    c1.send({ type: "tickNow", now: simNow });
    await new Promise((r) => setTimeout(r, 90));
    c1.send({ type: "action", requestId: 50, action: { type: "recruit", unit: "slinger", count: 15 } });
    simNow += 600000;
    c1.send({ type: "tickNow", now: simNow });
    await new Promise((r) => setTimeout(r, 90));
    const slAvail = c1.getState().cities[c1.getState().activeCityId].units.slinger || 0;
    if (slAvail > 0) {
      c1.send({ type: "action", requestId: 51, action: { type: "sendAttack", targetId: "ai_sparta", units: { slinger: slAvail } } });
      simNow += 300000;
      c1.send({ type: "tickNow", now: simNow });
      await new Promise((r) => setTimeout(r, 120));
    }
    simNow += 1800000;
    c1.send({ type: "tickNow", now: simNow });
    await new Promise((r) => setTimeout(r, 120));
    // Local village is unlocked with resources only (first one free)
    const repLocalBefore = c1.getState().reputation;
    c1.send({ type: "action", requestId: 60, action: { type: "unlockVillage", villageId: "v_delos_1" } });
    await new Promise((r) => setTimeout(r, 200));
    const takeOk = c1.inbox.find((m) => m.requestId === 60);
    assert.equal(takeOk?.result?.ok, true, "CoinBaron unlocked v_delos_1: " + JSON.stringify(takeOk?.result));
    assert.equal(c1.getState().reputation, repLocalBefore);
    assert.equal(c1.getState().world.villages.find((v) => v.id === "v_delos_1").owner, "self");
    assert.equal(c2.getState().world.villages.find((v) => v.id === "v_delos_1").owner, "player:CoinBaron");
    assert.equal(c3.getState().world.villages.find((v) => v.id === "v_delos_1").owner, "player:CoinBaron");

    // Remote takeover: defended -> refused; raid to clear; insufficient reputation -> refused; then takeover
    {
      let rid = 300;
      const pause = (ms = 150) => new Promise((r) => setTimeout(r, ms));
      const act = async (c, action) => {
        const id = ++rid;
        c.send({ type: "action", requestId: id, action });
        for (let i = 0; i < 30; i++) {
          await pause(50);
          const m = c.inbox.find((x) => x.requestId === id);
          if (m) return m.result;
        }
        throw new Error("No response to " + action.type);
      };
      const remoteId = "v_syros_1";
      const getV = (c, id = remoteId) => c.getState().world.villages.find((v) => v.id === id);
      c1.send({ type: "debugGrant", reputation: 100, units: { swordsman: 40 } });
      await pause();

      const defended = await act(c1, { type: "villageTakeover", villageId: remoteId });
      assert.equal(defended.ok, false);
      assert.match(defended.error, /protected/);
      const remoteUnlock = await act(c1, { type: "unlockVillage", villageId: remoteId });
      assert.equal(remoteUnlock.ok, false);

      const raid = await act(c1, { type: "raidVillage", villageId: remoteId, units: { swordsman: 30 } });
      assert.equal(raid.ok, true, JSON.stringify(raid));
      simNow += 60000;
      c1.send({ type: "tickNow", now: simNow });
      await pause(200);
      assert.equal(getV(c1).defenders, 0);

      c1.send({ type: "debugGrant", reputation: 0 });
      await pause();
      const poor = await act(c1, { type: "villageTakeover", villageId: remoteId });
      assert.equal(poor.ok, false);
      assert.match(poor.error, /Not enough reputation/);

      c1.send({ type: "debugGrant", reputation: 100 });
      await pause();
      const taken = await act(c1, { type: "villageTakeover", villageId: remoteId });
      assert.equal(taken.ok, true, JSON.stringify(taken));
      assert.equal(taken.cost, 8);
      assert.equal(c1.getState().reputation, 92);
      await pause(200);
      assert.equal(getV(c1).owner, "self");
      assert.equal(getV(c2).takenOverBy, "player:CoinBaron");

      c2.send({ type: "debugGrant", reputation: 100 });
      await pause();
      const rival = await act(c2, { type: "villageTakeover", villageId: remoteId });
      assert.equal(rival.ok, false);

      // Let the raid cooldown expire, then demand, trade and upgrade remotely.
      simNow += 60000;
      c1.send({ type: "tickNow", now: simNow });
      await pause(200);
      // The simulated raid happened in the server's future-forwarded time; actions use the real clock.
      c1.send({ type: "debugGrant", clearVillageCooldown: remoteId, resources: { wood: 1000, stone: 1000, silver: 1000 } });
      await pause();

      const dem = await act(c1, { type: "villageDemand", villageId: remoteId });
      assert.equal(dem.ok, true, JSON.stringify(dem));
      assert.equal(dem.delayed, true);
      const tr = await act(c1, { type: "villageTrade", villageId: remoteId, amount: 100 });
      assert.equal(tr.ok, true, JSON.stringify(tr));
      assert.equal(tr.delayed, true);
      const up = await act(c1, { type: "villageUpgrade", villageId: remoteId });
      assert.equal(up.ok, true, JSON.stringify(up));
      assert.ok(c1.getState().movements.some((m) => m.id === dem.movement.id));

      // A second remote village: clear defenders and check the higher price.
      c1.send({ type: "debugGrant", units: { swordsman: 40 } });
      await pause();
      const raid2 = await act(c1, { type: "raidVillage", villageId: "v_syros_2", units: { swordsman: 30 } });
      assert.equal(raid2.ok, true, JSON.stringify(raid2));
      simNow += 15000;
      c1.send({ type: "tickNow", now: simNow });
      await pause(200);
      assert.equal(getV(c1, "v_syros_2").defenders, 0);
      const taken2 = await act(c1, { type: "villageTakeover", villageId: "v_syros_2" });
      assert.equal(taken2.ok, true, JSON.stringify(taken2));
      assert.equal(taken2.cost, 14);

      simNow += 1200000;
      c1.send({ type: "tickNow", now: simNow });
      await pause(250);
      assert.ok(!c1.getState().movements.some((m) => m.kind === "villageDelivery"), "Remote deliveries arrived");
      assert.equal(getV(c2).level, 2, "Remote village upgrade syncs to other clients");
    }

    // Upgrade v_delos_1 and verify level 2 syncs to Athena & Leonidas
    c1.send({ type: "action", requestId: 61, action: { type: "villageUpgrade", villageId: "v_delos_1" } });
    await new Promise((r) => setTimeout(r, 150));
    const upOk = c1.inbox.find((m) => m.requestId === 61);
    assert.equal(upOk?.result?.ok, true, "CoinBaron started v_delos_1 upgrade: " + JSON.stringify(upOk));
    simNow += 900000;
    c1.send({ type: "tickNow", now: simNow });
    await new Promise((r) => setTimeout(r, 200));
    assert.equal(c2.getState().world.villages.find((v) => v.id === "v_delos_1").level, 2, "Athena sees upgraded village level 2");

    // Unlock 2nd inland village on Delos via Grepolis-style resource unlock & verify unique trade
    {
      c1.send({ type: "action", requestId: 62, action: { type: "unlockVillage", villageId: "v_delos_2" } });
      await new Promise((r) => setTimeout(r, 200));
      const uOk = c1.inbox.find((m) => m.requestId === 62);
      assert.equal(uOk?.result?.ok, true, "CoinBaron unlocked v_delos_2 with resources: " + JSON.stringify(uOk));
      assert.equal(c1.getState().unlockedVillages.v_delos_2, true);
      // Verify all 3 players spawned on coastal city spots
      assert.ok(c1.getState().cities[c1.getState().activeCityId].spotId?.startsWith("spot_"), "CoinBaron spawned on a coastal spot");
      assert.ok(c2.getState().cities[c2.getState().activeCityId].spotId?.startsWith("spot_"), "Athena spawned on a coastal spot");
      assert.ok(c3.getState().cities[c3.getState().activeCityId].spotId?.startsWith("spot_"), "Leonidas spawned on a coastal spot");
    }
    // 4b. PvP Conquest: last-city protection, Colony Ship + siege, breakSiege, full conquest, and respawn
    const athenaCityId = c2.getState().activeCityId;
    c1.send({ type: "action", requestId: 70, action: { type: "conquerCity", targetId: athenaCityId, units: { hoplite: 5 }, fastTestSec: 1, fastSiegeSec: 10 } });
    await new Promise((r) => setTimeout(r, 150));
    const lastCityBlocked = c1.inbox.find((m) => m.requestId === 70);
    assert.equal(lastCityBlocked?.result?.ok, false, "Conquering a player's last city must be refused");
    assert.equal(lastCityBlocked?.result?.lastCity, true);

    // Give Athena a 2nd city via Colony Ship founding so her 2nd city can be contested
    c2.send({ type: "debugGrant", units: { colony_ship: 1, hoplite: 40 } });
    c1.send({ type: "debugGrant", units: { colony_ship: 2, transport: 5, hoplite: 40 }, researched: { conquest: true } });
    await new Promise((r) => setTimeout(r, 150));
    c2.send({ type: "action", requestId: 71, action: { type: "foundCity", spotId: "spot_santorini_1", name: "Athena Outpost" } });
    await new Promise((r) => setTimeout(r, 150));
    simNow += 6000000;
    c2.send({ type: "tickNow", now: simNow });
    await new Promise((r) => setTimeout(r, 200));
    const athenaCities = Object.keys(c2.getState().cities);
    assert.equal(athenaCities.length, 2, "Athena now has 2 cities");
    const outpostId = athenaCities.find((id) => id !== athenaCityId);

    // CoinBaron launches conquest on Athena Outpost -> siege starts
    c1.send({ type: "action", requestId: 72, action: { type: "conquerCity", targetId: outpostId, units: { transport: 2, hoplite: 10 }, fastTestSec: 1, fastSiegeSec: 60 } });
    await new Promise((r) => setTimeout(r, 150));
    assert.equal(c1.inbox.find((m) => m.requestId === 72)?.result?.ok, true, "Conquest fleet launched");
    simNow += 5000;
    c1.send({ type: "tickNow", now: simNow });
    await new Promise((r) => setTimeout(r, 200));
    assert.equal(c2.getState().world.activeSieges.length, 1, "Active siege visible on defender snapshot");

    // Athena breaks the siege from her main city!
    const siegeId = c2.getState().world.activeSieges[0].id;
    c2.send({ type: "action", requestId: 73, action: { type: "breakSiege", siegeId, units: { hoplite: 35 } } });
    await new Promise((r) => setTimeout(r, 200));
    assert.equal(c2.inbox.find((m) => m.requestId === 73)?.result?.broken, true, "Defender broke the siege");
    assert.equal(c2.getState().world.activeSieges.length, 0, "Siege cleared after breakout");
    assert.equal(Object.keys(c2.getState().cities).length, 2, "Athena kept both cities");

    // CoinBaron launches a second conquest and holds the siege to completion -> city transfers!
    c1.send({ type: "action", requestId: 74, action: { type: "conquerCity", targetId: outpostId, units: { transport: 2, hoplite: 15 }, fastTestSec: 1, fastSiegeSec: 10 } });
    await new Promise((r) => setTimeout(r, 150));
    simNow += 5000;
    c1.send({ type: "tickNow", now: simNow });
    await new Promise((r) => setTimeout(r, 200));
    assert.equal(c1.getState().world.activeSieges.length, 1, "Second siege active");
    simNow += 15000;
    c1.send({ type: "tickNow", now: simNow });
    await new Promise((r) => setTimeout(r, 200));
    assert.equal(c1.getState().world.activeSieges.length, 0, "Siege completed");
    assert.ok(c1.getState().cities[outpostId], "CoinBaron now owns conquered city");
    assert.equal(Object.keys(c2.getState().cities).length, 1, "Athena has 1 city left");

    // Respawn on a new island
    const oldIsland = c3.getState().cities[c3.getState().activeCityId].islandId;
    c3.send({ type: "action", requestId: 75, action: { type: "respawn", name: "New Sparta II" } });
    await new Promise((r) => setTimeout(r, 150));
    const respRes = c3.inbox.find((m) => m.requestId === 75)?.result;
    assert.equal(respRes?.ok, true, "Player respawned on a new island");
    assert.notEqual(respRes?.islandId, oldIsland, "Respawn island differs from old island");

    // 5. Verify world JSON persisted to disk
    assert.equal(fs.existsSync(tmpFile), true, "Server persisted world JSON file");
    const persisted = JSON.parse(fs.readFileSync(tmpFile, "utf8"));
    assert.equal(Object.keys(persisted.players).length, 3);
    assert.equal(persisted.players.CoinBaron.takenOverVillages.v_syros_1, true, "Remote takeover persisted");
    assert.equal(persisted.villages.find((v) => v.id === "v_syros_1").takenOverBy, "player:CoinBaron");

    c1.ws.close();
    c2.ws.close();
    c3.ws.close();
  } finally {
    srv.kill("SIGTERM");
    try { fs.unlinkSync(tmpFile); } catch {}
  }
});
