/**
 * Authoritative Crotopia Multiplayer Server.
 * Imports the EXACT SAME pure js/game/* modules as the browser client.
 */
import http from "node:http";
import { attachWebSocket } from "./ws-lite.js";
import { applyAction, createInitialState, tickState } from "../js/game/state.js";

const PORT = Number(process.env.PORT || 8080);

// Authoritative state per guest player name + shared chat/alliance log
const players = new Map(); // name -> { state, clients: Set<client> }
const allClients = new Set();
const globalChat = []; // [{ from, text, at }]

function getOrCreatePlayer(rawName) {
  const name = String(rawName || "Archon").trim().slice(0, 24) || "Archon";
  let entry = players.get(name);
  if (!entry) {
    const state = createInitialState(Date.now(), Math.abs(hashStr(name)) || 133742);
    state.playerName = name;
    entry = { name, state, clients: new Set() };
    players.set(name, entry);
  }
  return entry;
}

function hashStr(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function broadcastOnline() {
  const online = Array.from(players.entries())
    .filter(([, p]) => p.clients.size > 0)
    .map(([name]) => name);
  const msg = JSON.stringify({ type: "presence", online, chat: globalChat.slice(-25) });
  for (const c of allClients) c.send(msg);
}

const server = http.createServer((req, res) => {
  res.setHeader("Access-Control-Allow-Origin", "*");
  if (req.url === "/health") {
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ ok: true, players: players.size, connections: allClients.size }));
    return;
  }
  res.writeHead(200, { "Content-Type": "text/plain" });
  res.end("Crotopia Authoritative Multiplayer Server running. Connect via WebSocket.");
});

attachWebSocket(server, (client) => {
  allClients.add(client);
  let boundPlayer = null;

  client.on("message", (raw) => {
    let msg;
    try {
      msg = JSON.parse(raw);
    } catch {
      client.send({ type: "error", error: "Invalid JSON" });
      return;
    }

    const now = Date.now();

    if (msg.type === "login") {
      if (boundPlayer) boundPlayer.clients.delete(client);
      boundPlayer = getOrCreatePlayer(msg.name);
      boundPlayer.clients.add(client);
      tickState(boundPlayer.state, now);
      client.send({
        type: "snapshot",
        playerName: boundPlayer.name,
        state: boundPlayer.state,
        chat: globalChat.slice(-25),
      });
      broadcastOnline();
      return;
    }

    if (!boundPlayer) {
      client.send({ type: "error", error: "Must login first" });
      return;
    }

    if (msg.type === "action") {
      const result = applyAction(boundPlayer.state, msg.action, now);
      const payload = JSON.stringify({
        type: "actionResult",
        requestId: msg.requestId,
        result,
        state: boundPlayer.state,
      });
      for (const c of boundPlayer.clients) c.send(payload);
      return;
    }

    if (msg.type === "chat") {
      const text = String(msg.text || "").trim().slice(0, 200);
      if (!text) return;
      const item = { from: boundPlayer.name, text, at: now };
      globalChat.push(item);
      if (globalChat.length > 60) globalChat.shift();
      const packet = JSON.stringify({ type: "chat", message: item });
      for (const c of allClients) c.send(packet);
      return;
    }
  });

  client.on("close", () => {
    allClients.delete(client);
    if (boundPlayer) {
      boundPlayer.clients.delete(client);
      broadcastOnline();
    }
  });
});

// Authoritative tick loop every 2s for active players
setInterval(() => {
  const now = Date.now();
  for (const entry of players.values()) {
    if (entry.clients.size === 0) continue;
    const res = tickState(entry.state, now);
    if (
      res.completedBuilds.length > 0 ||
      res.trainedUnits.length > 0 ||
      res.completedResearch.length > 0 ||
      res.newReports.length > 0
    ) {
      const snap = JSON.stringify({ type: "snapshot", playerName: entry.name, state: entry.state });
      for (const c of entry.clients) c.send(snap);
    }
  }
}, 2000);

server.listen(PORT, () => {
  console.log(`Crotopia multiplayer server listening on http://localhost:${PORT}`);
});
