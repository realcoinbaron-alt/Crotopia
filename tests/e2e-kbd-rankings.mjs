import { spawn } from "node:child_process";
import { writeFileSync, mkdirSync } from "node:fs";
import assert from "node:assert/strict";

const PORT = 8785;
const CDP_PORT = 9255;
const SHOTS = "/workspace/grepolis-game-shots";
mkdirSync(SHOTS, { recursive: true });

const server = spawn("python3", ["-m", "http.server", String(PORT)], {
  cwd: "/workspace/grepolis-game",
  stdio: "ignore",
});

const chrome = spawn(
  "/usr/bin/google-chrome",
  [
    "--headless=new",
    "--no-sandbox",
    "--disable-gpu-sandbox",
    "--use-gl=angle",
    "--use-angle=swiftshader",
    "--enable-webgl",
    "--ignore-gpu-blocklist",
    `--remote-debugging-port=${CDP_PORT}`,
    "--window-size=390,844",
    "about:blank",
  ],
  { stdio: "ignore" }
);

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function getWsUrl() {
  for (let i = 0; i < 40; i++) {
    try {
      const res = await fetch(`http://127.0.0.1:${CDP_PORT}/json/list`);
      const targets = await res.json();
      const page = targets.find((t) => t.type === "page");
      if (page?.webSocketDebuggerUrl) return page.webSocketDebuggerUrl;
    } catch {}
    await sleep(250);
  }
  throw new Error("Chrome CDP not ready");
}

function createCdp(wsUrl) {
  const ws = new WebSocket(wsUrl);
  let id = 0;
  const pending = new Map();
  const events = [];
  const ready = new Promise((res, rej) => {
    ws.addEventListener("open", res);
    ws.addEventListener("error", rej);
  });
  ws.addEventListener("message", (ev) => {
    const msg = JSON.parse(ev.data.toString());
    if (msg.id && pending.has(msg.id)) {
      const { resolve, reject } = pending.get(msg.id);
      pending.delete(msg.id);
      if (msg.error) reject(new Error(msg.error.message));
      else resolve(msg.result);
    } else if (msg.method) events.push(msg);
  });
  function send(method, params = {}) {
    const reqId = ++id;
    ws.send(JSON.stringify({ id: reqId, method, params }));
    return new Promise((resolve, reject) => pending.set(reqId, { resolve, reject }));
  }
  return { ready, send, events, close: () => ws.close() };
}

try {
  await sleep(500);
  const cdp = createCdp(await getWsUrl());
  await cdp.ready;
  await cdp.send("Page.enable");
  await cdp.send("Runtime.enable");
  await cdp.send("Log.enable");

  await cdp.send("Emulation.setDeviceMetricsOverride", {
    width: 390, height: 844, deviceScaleFactor: 2, mobile: true,
  });
  await cdp.send("Page.navigate", { url: `http://127.0.0.1:${PORT}/?notut=1` });
  await sleep(2000);

  // --- TEST A: Mobile keyboard shrinking viewport while typing in Alliance Name, Alliance Chat, and PMs ---
  await cdp.send("Runtime.evaluate", { expression: 'window.__CROTOPIA__.openSocial("alliance");' });
  await sleep(300);

  // Focus alliance name input + shrink viewport to 390x460 (simulating Xiaomi Android keyboard)
  await cdp.send("Runtime.evaluate", { expression: 'document.getElementById("al-name-input").focus();' });
  await cdp.send("Emulation.setDeviceMetricsOverride", {
    width: 390, height: 460, deviceScaleFactor: 2, mobile: true,
  });
  // Wait 900ms (spans 3+ 250ms ticks!) and verify focus & font-size
  await sleep(900);
  const allyCheck = await cdp.send("Runtime.evaluate", {
    expression: `(() => {
      const el = document.getElementById("al-name-input");
      const focused = document.activeElement === el;
      const fs = parseFloat(getComputedStyle(el).fontSize);
      el.value = "Cronos Phalanx";
      document.querySelector("[data-create-al]").click();
      return JSON.stringify({ focused, fs });
    })()`,
    returnByValue: true,
  });
  const ac = JSON.parse(allyCheck.result.value);
  assert.equal(ac.focused, true, "Alliance name input must retain focus across ticks + keyboard resize");
  assert.ok(ac.fs >= 16, "Input font-size must be >= 16px");

  // Alliance Chat input with keyboard open
  await sleep(300);
  await cdp.send("Runtime.evaluate", { expression: 'document.querySelector("[data-social-tab=chat]").click();' });
  await sleep(250);
  await cdp.send("Runtime.evaluate", { expression: 'document.getElementById("chat-input").focus();' });
  await sleep(800);
  const chatCheck = await cdp.send("Runtime.evaluate", {
    expression: `(() => {
      const el = document.getElementById("chat-input");
      const focused = document.activeElement === el;
      el.value = "Hello from Xiaomi!";
      document.querySelector("[data-send-chat]").click();
      return JSON.stringify({ focused, bodyHasMsg: document.getElementById("popup-card").innerText.includes("Hello from Xiaomi!") });
    })()`,
    returnByValue: true,
  });
  const cc = JSON.parse(chatCheck.result.value);
  assert.equal(cc.focused, true, "Alliance chat input must retain focus across ticks + keyboard resize");
  assert.equal(cc.bodyHasMsg, true, "Sent chat message must render immediately");

  // Private Message inputs with keyboard open
  await cdp.send("Runtime.evaluate", { expression: 'document.querySelector("[data-social-tab=mail]").click();' });
  await sleep(250);
  await cdp.send("Runtime.evaluate", { expression: 'document.getElementById("pm-text-input").focus();' });
  await sleep(800);
  const pmCheck = await cdp.send("Runtime.evaluate", {
    expression: `(() => {
      const to = document.getElementById("pm-to-input");
      const txt = document.getElementById("pm-text-input");
      const focused = document.activeElement === txt;
      to.value = "Sparta";
      txt.value = "Peace treaty?";
      document.querySelector("[data-send-pm]").click();
      return JSON.stringify({ focused, bodyHasPm: document.getElementById("popup-card").innerText.includes("Peace treaty?") });
    })()`,
    returnByValue: true,
  });
  const pc = JSON.parse(pmCheck.result.value);
  assert.equal(pc.focused, true, "PM input must retain focus across ticks + keyboard resize");
  assert.equal(pc.bodyHasPm, true, "Sent PM must render immediately");

  // Restore full 390x844 viewport (keyboard closed)
  await cdp.send("Emulation.setDeviceMetricsOverride", {
    width: 390, height: 844, deviceScaleFactor: 2, mobile: true,
  });
  await sleep(400);

  // --- TEST B: Rankings / Leaderboards Panel (all 5 tabs + user highlight + tap-to-jump) ---
  await cdp.send("Runtime.evaluate", { expression: 'document.getElementById("rank-fab").click();' });
  await sleep(400);
  const rankCheck = await cdp.send("Runtime.evaluate", {
    expression: `(() => {
      const card = document.getElementById("popup-card");
      const hasSelf = !!card.querySelector(".rank-row-self");
      const tabs = [...card.querySelectorAll("[data-rank-tab]")].map(b => b.getAttribute("data-rank-tab"));
      return JSON.stringify({ hasSelf, tabs });
    })()`,
    returnByValue: true,
  });
  const rc = JSON.parse(rankCheck.result.value);
  assert.equal(rc.hasSelf, true, "Rankings must highlight the player's own row");
  assert.deepEqual(rc.tabs, ["players", "alliances", "attackers", "defenders", "season", "wonders"]);

  // Capture rankings.png at 390x844!
  const rShot = await cdp.send("Page.captureScreenshot", { format: "png" });
  writeFileSync(`${SHOTS}/rankings.png`, Buffer.from(rShot.data, "base64"));

  // Switch through tabs & tap a row to jump to World Map
  // Unlock wonders in-memory & capture wonders.png!
  await cdp.send("Runtime.evaluate", {
    expression: `(() => {
      const st = window.__CROTOPIA__.store.getState();
      st.wonders.unlocked = true;
      st.wonders.sites.lighthouse.stage = 3;
      st.wonders.sites.lighthouse.ownerAllianceName = "Cronos Phalanx";
      st.wonders.sites.pyramid.stage = 2;
      st.wonders.sites.pyramid.ownerAllianceName = "Delian League";
      window.__CROTOPIA__.openRankings("wonders");
    })()`,
  });
  await sleep(300);
  const wShot = await cdp.send("Page.captureScreenshot", { format: "png" });
  writeFileSync(`${SHOTS}/wonders.png`, Buffer.from(wShot.data, "base64"));

  for (const t of ["alliances", "attackers", "defenders", "season", "wonders", "players"]) {
    await cdp.send("Runtime.evaluate", { expression: `document.querySelector('[data-rank-tab="${t}"]').click();` });
    await sleep(150);
  }
  await cdp.send("Runtime.evaluate", { expression: 'document.querySelector(".rank-row:not(.rank-row-self)").click();' });
  await sleep(900);

  const errors = cdp.events
    .filter(
      (e) =>
        e.method === "Runtime.exceptionThrown" ||
        (e.method === "Runtime.consoleAPICalled" && e.params?.type === "error") ||
        (e.method === "Log.entryAdded" && e.params?.entry?.level === "error")
    )
    .map((e) => JSON.stringify(e.params));
  assert.equal(errors.length, 0, "Expected 0 console errors: " + errors.join("\n"));

  console.log("Mobile Keyboard + Rankings E2E PASSED:", { ally: ac, chat: cc, pm: pc, rankings: rc, errors: 0 });
  cdp.close();
} finally {
  chrome.kill("SIGTERM");
  server.kill("SIGTERM");
}
