import { spawn } from 'node:child_process';
import { writeFileSync, mkdirSync, rmSync } from "node:fs";
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";

const PORT = 8891;
const CDP_PORT = 9361;
const SHOTS_DIR = "/workspace/grepolis-game-shots";
mkdirSync(SHOTS_DIR, { recursive: true });

const server = spawn("python3", ["-m", "http.server", String(PORT)], {
  cwd: fileURLToPath(new URL("..", import.meta.url)),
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
    `--user-data-dir=/tmp/crotopia-wonders-${process.pid}`,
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


function scanLayout() {
  const broken = [];
  const overflows = [];
  const roots = [document.body];
  for (const root of roots) {
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    let n;
    while ((n = walker.nextNode())) {
      const el = n.parentElement;
      if (!el || !el.getClientRects().length) continue;
      const cs = getComputedStyle(el);
      if (cs.visibility === "hidden" || cs.display === "none") continue;
      if (el.closest(".hidden,script,style")) continue;
      const txt = n.textContent;
      const re = /[\p{L}\p{N}][\p{L}\p{N}'’]*/gu;
      let m;
      while ((m = re.exec(txt))) {
        if (m[0].length < 2) continue;
        const range = document.createRange();
        range.setStart(n, m.index);
        range.setEnd(n, m.index + m[0].length);
        const rects = [...range.getClientRects()].filter(r => r.width > 0 && r.height > 0);
        const tops = [];
        for (const r of rects) if (!tops.some(t => Math.abs(t-r.top)<3)) tops.push(r.top);
        if (tops.length > 1) broken.push({word:m[0], cls:el.className, text:txt.trim().slice(0,90)});
      }
      // Detect text extending outside the popup horizontally
      const card = el.closest("#popup-card");
      if (card && txt.trim()) {
        if (el.closest(".tab-bar")) continue;
        const range=document.createRange(); range.selectNodeContents(n);
        const cr=card.getBoundingClientRect();
        for(const r of range.getClientRects()) {
          if(r.width && (r.right > cr.right+1 || r.left < cr.left-1)) {
            overflows.push({text:txt.trim().slice(0,90),cls:el.className}); break;
          }
        }
      }
    }
  }
  return {broken, overflows};
}

try {
  await sleep(500);
  const cdp = createCdp(await getWsUrl());
  await cdp.ready;
  await cdp.send("Page.enable"); await cdp.send("Runtime.enable"); await cdp.send("Log.enable");
  await cdp.send("Emulation.setDeviceMetricsOverride", {width:390,height:844,deviceScaleFactor:2,mobile:true});

  async function load(query) {
    await cdp.send("Page.navigate",{url:`http://127.0.0.1:${PORT}/?notut=1${query}`});
    for(let i=0;i<60;i++){
      await sleep(200);
      try {
        if(await evalJs(cdp,"return !!window.__CROTOPIA__ && document.readyState==='complete';")) {
          await sleep(500);
          return;
        }
      } catch {}
    }
    console.log(await cdp.send("Runtime.evaluate",{expression:"location.href + ' ' + document.readyState + ' ' + document.body?.innerText",returnByValue:true}));
console.log(JSON.stringify(cdp.events.filter(e=>/exception|consoleAPICalled|Log.entryAdded/.test(e.method))).slice(0,3000));
throw new Error("Game did not load: "+query);
  }
  async function shot(name) {
    const f=await cdp.send("Page.captureScreenshot",{format:"png"});
    writeFileSync(`${SHOTS_DIR}/${name}`,Buffer.from(f.data,"base64"));
  }
  async function scan(name) {
    const result=await evalJs(cdp,`return (${scanLayout.toString()})();`);
    for(const b of result.broken) found[name+":"+b.cls+":"+b.word]={panel:name,...b};
    for(const b of result.overflows) found[name+":overflow:"+b.text]={panel:name,overflow:true,...b};
  }
  const found={};
  async function checkTabs(name) {
    const tabs=await evalJs(cdp,`
      return [...document.querySelectorAll("#popup-card .tab-btn")].map(el=>{
        const r=el.getBoundingClientRect(), cs=getComputedStyle(el);
        return {label:el.innerText,w:r.width,h:r.height,white:cs.whiteSpace};
      });`);
    for(const t of tabs) {
      if(t.w<43.5 || t.h<43.5) found[name+":tap:"+t.label]={panel:name,smallTab:t};
    }
  }
  async function auditAll(prefix="") {
    const panels=await evalJs(cdp,`
      const c=window.__CROTOPIA__, s=c.store.getState(), p=[];
      const add=(name,...code)=>p.push({name,code});
      for(const b of Object.keys(s.cities[s.activeCityId].buildings)) add("building:"+b,"openBuilding",b);
      add("senate","openSenate");
      for(const [f,tabs] of Object.entries({
        openBarracks:["recruit","upgrade"],openHarbor:["ships","upgrade"],
        openAcademy:["tech","upgrade"],openTemple:["worship","upgrade"],
        openMarket:["trade","upgrade"],openSocial:["alliance","chat","mail"],
        openRankings:["players","alliances","attackers","defenders","season","wonders"]
      })) for(const t of tabs) add(f+":"+t,f,t);
      add("quests","openQuestList"); add("reports","openReports");
      add("village","openVillage",s.world.villages[0].id);
      add("village raid","openVillage",s.world.villages[0].id,"raid");
      add("ai","openAiCity",Object.keys(s.world.aiCities)[0]);
      add("island","openIsland",s.world.islands[0].id);
      add("colony","openColonySpot",s.world.colonySpots[0].id);
      add("wonders","openWonders");
      for(const w of Object.keys(s.wonders.sites)) add("wonder:"+w,"openWonders",w);
      add("raid result","openRaidResult",{attackerWon:true,attackerName:"Crotopia",defenderName:"Olympos Hamlet",luckPct:3,loot:{wood:100,stone:100,silver:100},survivors:{swordsman:5}});
      return p;
    `);
    for(const p of panels) {
      await evalJs(cdp,`const c=window.__CROTOPIA__; c[${JSON.stringify(p.code[0])}](...${JSON.stringify(p.code.slice(1))});`);
      await scan(prefix+p.name);
      await checkTabs(prefix+p.name);
    }
    await evalJs(cdp,"window.__CROTOPIA__.closePopup();");
    await scan(prefix+"HUD");
    return panels.length;
  }

  await load("");
  const normal=await evalJs(cdp,`
    const c=window.__CROTOPIA__,s=c.store.getState();
    return {unlocked:s.wonders.unlocked,alliance:s.social.playerAllianceId,cities:Object.keys(s.cities).length,sites:s.wonders.sites,version:s.version};
  `);
  assert.equal(normal.unlocked,false);
  assert.equal(normal.alliance,null);
  assert.equal(normal.cities,1);
  for(const site of Object.values(normal.sites)) assert.equal(site.stage,0);

  await evalJs(cdp,'window.__CROTOPIA__.openRankings("wonders");');
  await sleep(250);
  const lockedText=await evalJs(cdp,'return document.getElementById("popup-card").innerText;');
  await shot("wonders-locked.png");
  const count=await auditAll();

  assert.match(lockedText,/Age of Wonders locked/);
  assert.match(lockedText,/Unlocks in 7d/);
  assert.match(lockedText,/5,832 \/ 12,000/);

  await cdp.send("Page.navigate",{url:"about:blank"});
  await sleep(200);
  await load("&debug=other");
  assert.equal(await evalJs(cdp,"return window.__CROTOPIA__.store.getState().wonders.unlocked;"),false);
  const beforeDebug=await evalJs(cdp,"return localStorage.getItem('crotopia_state');");
  await cdp.send("Page.navigate",{url:"about:blank"});
  await sleep(200);

  await load("&debug=wonders");
  const dbg=await evalJs(cdp,"const c=window.__CROTOPIA__,s=c.store.getState(),city=s.cities[s.activeCityId]; return {unlocked:s.wonders.unlocked,alliance:s.social.alliances[s.social.playerAllianceId]?.name,island:city.islandId,resources:city.resources,cities:Object.keys(s.cities).length};");
  console.log("DEBUG:",dbg);
  assert.equal(dbg.unlocked,true);
  assert.equal(dbg.alliance,"Olympian Builders");
  assert.equal(dbg.island,"isl_crete");
  assert.ok(dbg.resources.wood>=10000);

  await tapSelector(cdp, '[data-donate-wonder="pyramid"]');
  assert.ok(await evalJs(cdp,"return !!window.__CROTOPIA__.store.getState().wonders.sites.pyramid.buildEndsAt;"));
  await evalJs(cdp,"const real=Date.now.bind(Date); const offset=5*30*60*1000; Date.now=()=>real()+offset; const c=window.__CROTOPIA__; c.store.tick(Date.now()); c.openRankings('wonders');");
  await sleep(350);
  await evalJs(cdp,"document.getElementById('toast-container').innerHTML=''; const c=window.__CROTOPIA__; const b=document.querySelector('[data-donate-wonder]'); b.click();");
  await sleep(300);
  await evalJs(cdp,"document.getElementById('toast-container').innerHTML=''; document.querySelector('#popup-card .popup-body').scrollTop=0;");
  const headerOK=await evalJs(cdp,"return !!document.querySelector('#popup-card > .popup-header > .btn-close') && !!document.querySelector('#popup-card > .popup-body');");
  assert.equal(headerOK,true,"Wonders panel header must be well formed");
  await shot("wonders-debug.png");

  await auditAll("debug ");
  const maps=await evalJs(cdp,"window.__CROTOPIA__.closePopup(); window.__CROTOPIA__.setViewMode('map'); return true;");
  assert.equal(maps,true);
  await sleep(600);

  const models=await evalJs(cdp,"let n=0; window.__CROTOPIA__.worldMapScene.traverse(o=>{if(o.name.startsWith('wonder:'))n++;}); return n;");
  assert.equal(models,7,"All seven wonders appear on the unlocked world map");

  const afterDebug=await evalJs(cdp,"return localStorage.getItem('crotopia_state');");
  assert.equal(afterDebug,beforeDebug,"Debug mode must not overwrite the normal save");

  await cdp.send("Page.navigate",{url:"about:blank"});
  await sleep(200);
  await load("");
  assert.equal(await evalJs(cdp,"return window.__CROTOPIA__.store.getState().wonders.unlocked;"),false,"Returning to the normal URL restores the locked save");

  // Migrate an existing v13 browser save on page load.
  await evalJs(cdp,"const s=JSON.parse(localStorage.getItem('crotopia_state')); s.version=13; Object.assign(s.wonders.sites.pyramid,{stage:3,ownerAllianceId:'ai_delian',ownerAllianceName:'Delian League'}); localStorage.setItem('crotopia_state',JSON.stringify(s));");
  // Freeze writes from the old page during navigation by navigating through about:blank.
  // The old page does not save on unload beyond its normal timer.
  await cdp.send("Page.navigate",{url:"about:blank"});
  await sleep(200);
  await load("");
  const migrated=await evalJs(cdp,"const s=window.__CROTOPIA__.store.getState(); return {version:s.version,unlocked:s.wonders.unlocked,stage:s.wonders.sites.pyramid.stage};");
  assert.deepEqual(migrated,{version:16,unlocked:false,stage:0});

  const errors=cdp.events.filter(e=>e.method==="Runtime.exceptionThrown" ||
    (e.method==="Runtime.consoleAPICalled" && e.params?.type==="error") ||
    (e.method==="Log.entryAdded" && e.params?.entry?.level==="error"))
    .map(e=>e.params?.exceptionDetails?.exception?.description || e.params?.exceptionDetails?.text || e.params?.entry?.text || JSON.stringify(e.params?.args));
  console.log("PANELS",count);
  const issues=Object.values(found);
  if(issues.length) console.log("LAYOUT ISSUES",JSON.stringify(issues,null,1));
  assert.deepEqual(issues,[]);
  assert.deepEqual(errors,[]);
  console.log("Wonders mobile E2E PASSED:",{panels:count,errors:0});
  cdp.close();
} finally {
  chrome.kill("SIGTERM"); server.kill("SIGTERM");
}
