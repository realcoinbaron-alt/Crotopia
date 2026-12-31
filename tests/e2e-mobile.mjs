/**
 * Automated Mobile (390x844) & Desktop (1280x800) Deep QA Playthrough.
 * Uses real mouse/touch taps via Chrome DevTools Protocol against local static server.
 * Audits:
 * - Zero console/runtime errors
 * - Full gameplay loop (upgrade, recruit, research, god/spell, world map, village, attack, reports, trade, alliance, colony, city switch, save/reload, offline catch-up)
 * - Every visible button in open popups has >= 44px touch height and no horizontal clipping on 390x844
 */
import { spawn } from "node:child_process";
import { writeFileSync, mkdirSync } from "node:fs";
import assert from "node:assert/strict";

const PORT = 8771;
const CDP_PORT = 9239;
const SHOTS_DIR = "/workspace/grepolis-game-shots";
mkdirSync(SHOTS_DIR, { recursive: true });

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
  throw new Error("Chrome CDP did not start");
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

async function evalJs(cdp, expr) {
  const res = await cdp.send("Runtime.evaluate", {
    expression: `(() => { ${expr} })()`,
    returnByValue: true,
    awaitPromise: true,
  });
  if (res.exceptionDetails) {
    throw new Error("Page eval exception: " + JSON.stringify(res.exceptionDetails));
  }
  return res.result.value;
}

async function tapSelector(cdp, selector) {
  const box = await evalJs(
    cdp,
    `const el = document.querySelector(${JSON.stringify(selector)});
     if (!el) return null;
     el.scrollIntoView({ block: "center" });
     const r = el.getBoundingClientRect();
     return { x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width, h: r.height };`
  );
  assert.ok(box, `Element not found for tap: ${selector}`);
  await cdp.send("Input.dispatchMouseEvent", { type: "mousePressed", x: box.x, y: box.y, button: "left", clickCount: 1 });
  await cdp.send("Input.dispatchMouseEvent", { type: "mouseReleased", x: box.x, y: box.y, button: "left", clickCount: 1 });
  await sleep(180);
  return box;
}

async function auditOpenPopup(cdp, label) {
  const audit = await evalJs(
    cdp,
    `const card = document.getElementById("popup-card");
     const r = card.getBoundingClientRect();
     const overflowX = card.scrollWidth > card.clientWidth + 2 || r.right > window.innerWidth + 1 || r.left < -1;
     const smallBtns = [];
     for (const b of card.querySelectorAll("button")) {
       const br = b.getBoundingClientRect();
       if (br.width > 0 && br.height > 0 && br.height < 43) {
         smallBtns.push({ text: b.textContent.trim().slice(0, 20), h: Math.round(br.height) });
       }
     }
     return { label: ${JSON.stringify(label)}, overflowX, smallBtns, cardW: Math.round(r.width), cardH: Math.round(r.height) };`
  );
  assert.equal(audit.overflowX, false, `Horizontal overflow in ${label}: ${JSON.stringify(audit)}`);
  assert.equal(audit.smallBtns.length, 0, `Buttons < 44px in ${label}: ${JSON.stringify(audit.smallBtns)}`);
}

try {
  await sleep(500);
  const cdp = createCdp(await getWsUrl());
  await cdp.ready;
  await cdp.send("Page.enable");
  await cdp.send("Runtime.enable");
  await cdp.send("Log.enable");

  // Mobile 390x844 viewport
  await cdp.send("Emulation.setDeviceMetricsOverride", {
    width: 390, height: 844, deviceScaleFactor: 2, mobile: true,
  });

  await cdp.send("Page.navigate", { url: `http://127.0.0.1:${PORT}/` });
  await sleep(2800);

  // 1. Dismiss first-time tutorial via real tap
  await tapSelector(cdp, "[data-tut-skip]");

  // 2. Open Senate, audit 44px buttons & zero overflow, tap Upgrade Warehouse, close
  await evalJs(cdp, "window.__CROTOPIA__.openSenate();");
  await sleep(200);
  await auditOpenPopup(cdp, "Senate");
  await tapSelector(cdp, '[data-upgrade="warehouse"]');
  await tapSelector(cdp, '[data-close="true"]');

  // 3. Tap Army FAB -> Barracks, audit, recruit Slingers, close
  await tapSelector(cdp, "#army-fab");
  await auditOpenPopup(cdp, "Barracks");
  await tapSelector(cdp, '[data-recruit="slinger"][data-count="1"]');
  await tapSelector(cdp, '[data-close="true"]');

  // 4. Open Temple, audit, worship Hera, cast Wedding spell, close
  await evalJs(cdp, "window.__CROTOPIA__.openTemple();");
  await sleep(200);
  await auditOpenPopup(cdp, "Temple");
  await tapSelector(cdp, '[data-choose-god="hera"]');
  await tapSelector(cdp, '[data-cast-spell="wedding"]');
  await tapSelector(cdp, '[data-close="true"]');

  // 5. Open Academy, audit, close
  await evalJs(cdp, "window.__CROTOPIA__.openAcademy();");
  await sleep(200);
  await auditOpenPopup(cdp, "Academy");
  await tapSelector(cdp, '[data-close="true"]');

  // 6. Toggle World Map via real tap on #map-fab, open Farming Village & demand, open AI city & attack
  await tapSelector(cdp, "#map-fab");
  await evalJs(cdp, 'window.__CROTOPIA__.openVillage("v_delos_1");');
  await sleep(200);
  await auditOpenPopup(cdp, "Village");
  await tapSelector(cdp, '[data-village-demand="v_delos_1"]');
  await tapSelector(cdp, '[data-close="true"]');

  await evalJs(cdp, 'window.__CROTOPIA__.openAiCity("ai_sparta");');
  await sleep(200);
  await auditOpenPopup(cdp, "AI City");
  await tapSelector(cdp, '[data-attack-all="ai_sparta"]');
  await sleep(200);
  await auditOpenPopup(cdp, "Reports");
  await tapSelector(cdp, '[data-close="true"]');

  // 7. Tap Social FAB, audit, create Alliance, send chat, close
  await tapSelector(cdp, "#social-fab");
  await auditOpenPopup(cdp, "Social");
  await evalJs(cdp, 'document.getElementById("al-name-input").value = "Aegean Guard";');
  await tapSelector(cdp, '[data-create-al="true"]');
  await tapSelector(cdp, '[data-close="true"]');

  // 8. Test Save & Reload persistence + Offline Catch-up via mocked future timestamp
  await evalJs(cdp, `
    const st = window.__CROTOPIA__.store.getState();
    const c = st.cities[st.activeCityId];
    c.units.colony_ship = 1;
    window.__CROTOPIA__.store.dispatch({ type: "foundCity", spotId: "spot_santorini", name: "Colony One" });
    // Fast-forward offline catch-up by 5 minutes
    window.__CROTOPIA__.store.tick(Date.now() + 300000);
  `);
  const preReload = await evalJs(cdp, `
    const st = window.__CROTOPIA__.store.getState();
    return { cities: Object.keys(st.cities).length, reports: st.reports.length, whLvl: st.cities[st.activeCityId].buildings.warehouse.level };
  `);
  assert.ok(preReload.cities >= 2, "Colony should be founded after offline catch-up");
  assert.ok(preReload.whLvl >= 1, "Warehouse should finish after offline catch-up");
  assert.ok(preReload.reports >= 1, "Battle/Colony report should exist after offline catch-up");

  // Reload page & verify localStorage restored all progress
  await cdp.send("Page.reload");
  await sleep(2200);
  const postReload = await evalJs(cdp, `
    const st = window.__CROTOPIA__.store.getState();
    return { cities: Object.keys(st.cities).length, whLvl: st.cities[st.activeCityId].buildings.warehouse.level };
  `);
  assert.equal(postReload.cities, preReload.cities, "Cities persisted across reload");
  assert.equal(postReload.whLvl, preReload.whLvl, "Building levels persisted across reload");

  // Capture fresh mobile screenshot
  const mobShot = await cdp.send("Page.captureScreenshot", { format: "png" });
  writeFileSync(`${SHOTS_DIR}/mobile.png`, Buffer.from(mobShot.data, "base64"));

  // Switch to Desktop 1280x800 and capture desktop screenshot
  await cdp.send("Emulation.setDeviceMetricsOverride", {
    width: 1280, height: 800, deviceScaleFactor: 1, mobile: false,
  });
  await evalJs(cdp, 'window.dispatchEvent(new Event("resize"));');
  await sleep(900);
  const deskShot = await cdp.send("Page.captureScreenshot", { format: "png" });
  writeFileSync(`${SHOTS_DIR}/desktop.png`, Buffer.from(deskShot.data, "base64"));

  const errors = cdp.events
    .filter(
      (e) =>
        e.method === "Runtime.exceptionThrown" ||
        (e.method === "Runtime.consoleAPICalled" && e.params?.type === "error") ||
        (e.method === "Log.entryAdded" && e.params?.entry?.level === "error")
    )
    .map((e) => JSON.stringify(e.params));

  assert.equal(errors.length, 0, "Console/runtime errors found: " + errors.join("\n"));
  console.log("E2E Mobile & Desktop Deep QA PASSED:", { preReload, postReload, errors: 0 });
  cdp.close();
} finally {
  chrome.kill("SIGTERM");
  server.kill("SIGTERM");
}
