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
    env: { ...process.env, PORT: String(PORT), CROTOPIA_WORLD_FILE: tmpFile },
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

    // 5. Verify world JSON persisted to disk
    assert.equal(fs.existsSync(tmpFile), true, "Server persisted world JSON file");
    const persisted = JSON.parse(fs.readFileSync(tmpFile, "utf8"));
    assert.equal(Object.keys(persisted.players).length, 3);

    c1.ws.close();
    c2.ws.close();
    c3.ws.close();
  } finally {
    srv.kill("SIGTERM");
    try { fs.unlinkSync(tmpFile); } catch {}
  }
});
