import { spawn } from 'node:child_process';
import { writeFileSync, mkdirSync, rmSync } from "node:fs";
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";

const PORT = 8898;
const CDP_PORT = 9368;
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
    `--user-data-dir=/tmp/crotopia-hud-${process.pid}`,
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



 try {
 await sleep(500);
 const cdp=createCdp(await getWsUrl());
 await cdp.ready;
 await cdp.send("Page.enable"); await cdp.send("Runtime.enable"); await cdp.send("Log.enable");
 await cdp.send("CSS.enable").catch(()=>{});
 const url=process.env.CROTOPIA_URL || "http://127.0.0.1:"+PORT+"/";

 async function load(width,height=844) {
   await cdp.send("Emulation.setDeviceMetricsOverride",{width,height,deviceScaleFactor:width===390?2:1,mobile:width<640});
   await cdp.send("Page.navigate",{url:"about:blank"});
   await sleep(150);
   await cdp.send("Page.navigate",{url:url+"?notut=1"});
   for(let i=0;i<100;i++){
     await sleep(200);
     try {if(await evalJs(cdp,"return !!window.__CROTOPIA__?.roofIcons;")){await sleep(800);return;}}catch{}
   }
   throw new Error("Game did not load at width "+width);
 }

 function collect() {
   const selectors=["#hud-bar","#quest-widget","#audio-fab","#queue-pill","#map-fab","#social-fab","#reports-fab","#rank-fab","#army-fab","#toast-container"];
   const boxes=[];
   for(const sel of selectors){
     const el=document.querySelector(sel);
     if(!el) continue;
     const rect=el.getBoundingClientRect(), cs=getComputedStyle(el);
     if(cs.display==="none"||cs.visibility==="hidden"||rect.width===0||rect.height===0) continue;
     boxes.push({sel,left:rect.left,top:rect.top,right:rect.right,bottom:rect.bottom,width:rect.width,height:rect.height,scrollWidth:el.scrollWidth,clientWidth:el.clientWidth});
   }
   const icons=window.__CROTOPIA__.roofIcons.getEntries()
     .filter(e=>e.visible&&e.x>=0&&e.x<=innerWidth&&e.y>=0&&e.y<=innerHeight)
     .map(e=>({id:e.id,kind:e.kind,left:e.x-e.pixels*.42,right:e.x+e.pixels*.42,top:e.y-e.pixels*.42,bottom:e.y+e.pixels*.42}));
   return {boxes,icons,width:innerWidth,height:innerHeight};
 }
 const intersects=(a,b)=>Math.min(a.right,b.right)-Math.max(a.left,b.left)>.5 && Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top)>.5;

 async function check(label,insets={top:0,bottom:0,left:0,right:0},checkIcons=false){
   await sleep(200);
   const data=await evalJs(cdp,"return ("+collect.toString()+")();");
   const by=Object.fromEntries(data.boxes.map(b=>[b.sel,b]));
   for(const sel of ["#hud-bar","#quest-widget","#audio-fab","#map-fab","#social-fab","#reports-fab","#rank-fab","#army-fab"])
     assert.ok(by[sel],label+": missing "+sel);
   for(let i=0;i<data.boxes.length;i++){
     const a=data.boxes[i];
     assert.ok(a.left>=insets.left-.5 && a.top>=insets.top-.5 && a.right<=data.width-insets.right+.5 && a.bottom<=data.height-insets.bottom+.5,
       label+": "+a.sel+" outside safe viewport "+JSON.stringify(a));
     for(let j=i+1;j<data.boxes.length;j++){
       const b=data.boxes[j];
       assert.ok(!intersects(a,b),label+": "+a.sel+" overlaps "+b.sel+" "+JSON.stringify({a,b}));
     }
     if(["#map-fab","#social-fab","#reports-fab","#rank-fab","#army-fab","#queue-pill"].includes(a.sel)){
       assert.ok(a.width>=43.5 && a.height>=43.5,label+": small tap target "+JSON.stringify(a));
       assert.ok(a.scrollWidth<=a.clientWidth+2,label+": clipped content "+JSON.stringify(a));
     }
   }
   if(by["#queue-pill"]){
     for(const sel of ["#map-fab","#social-fab","#reports-fab","#rank-fab","#army-fab"])
       assert.ok(by["#queue-pill"].bottom<=by[sel].top,label+": queue must be above navigation");
   }
   if(checkIcons){
     assert.ok(data.icons.some(e=>e.id==="cave"),label+": cave icon should remain visible");
     for(const icon of data.icons){
       for(const box of data.boxes.filter(b=>b.sel!=="#toast-container")){
         assert.ok(!intersects(icon,box),label+": icon "+icon.id+" covered by "+box.sel+" "+JSON.stringify({icon,box}));
       }
     }
   }
   console.log("HUD OK:",label);
   return data;
 }

 const setQueue=async(active)=>evalJs(cdp,
   "const c=__CROTOPIA__,s=c.store.getState(),city=s.cities[s.activeCityId];"+
   "city.buildQueue="+ (active ?
   "[{buildingId:'barracks',targetLevel:3,startedAt:Date.now(),finishesAt:Date.now()+597000,durationSec:597,cost:{wood:0,stone:0,silver:0,pop:0}}]" : "[]")+
   ";city.recruitQueue=[];city.navalQueue=[];c.store.tick();");

 for(const width of process.env.HUD_DESKTOP==="0" ? [360,390,430] : [360,390,430,1280]){
   await load(width,width===1280?800:844);
   await setQueue(false);
   await check(width+"px expanded quest, no queue");

   await setQueue(true);
   await tapSelector(cdp,".quest-header");
   await sleep(300);
   const layout=await check(width+"px collapsed quest and build queue",undefined,width<640);
   assert.ok(layout.boxes.some(b=>b.sel==="#queue-pill"));

   if(width<640){
     // Repeat the framing check with developed, taller buildings.
     await evalJs(cdp,"const c=__CROTOPIA__,s=c.store.getState(),city=s.cities[s.activeCityId];window.__oldLevels=Object.fromEntries(Object.entries(city.buildings).map(([k,v])=>[k,v.level]));for(const b of Object.values(city.buildings))b.level=2;c.store.tick();");
     await sleep(350);
     await check(width+"px developed city with collapsed quest",undefined,true);
     await evalJs(cdp,"const c=__CROTOPIA__,s=c.store.getState(),city=s.cities[s.activeCityId];for(const [k,v] of Object.entries(window.__oldLevels))city.buildings[k].level=v;c.store.tick();");
     await sleep(350);
   }

   if(width===390){
     const f=await cdp.send("Page.captureScreenshot",{format:"png"});
     writeFileSync(SHOTS_DIR+"/hud-fixed.png",Buffer.from(f.data,"base64"));
   } else {
     const f=await cdp.send("Page.captureScreenshot",{format:"png"});
     writeFileSync("/tmp/hud-"+width+".png",Buffer.from(f.data,"base64"));
   }

   // Tapping the queue opens the corresponding panel.
   await tapSelector(cdp,"#queue-pill");
   assert.equal(await evalJs(cdp,"return !document.querySelector('#popup-backdrop').classList.contains('hidden');"),true);
   await evalJs(cdp,"__CROTOPIA__.closePopup();");

   await evalJs(cdp,"const c=__CROTOPIA__;const t=document.createElement('div');t.className='toast';t.textContent='Barracks reached Level 3!';document.querySelector('#toast-container').appendChild(t);");
   await sleep(250);
   await check(width+"px notification");
   await evalJs(cdp,"document.querySelector('#toast-container').replaceChildren();__CROTOPIA__.setViewMode('map');document.querySelector('#map-fab').textContent='🏝️ City';");
   await check(width+"px world map");
   await evalJs(cdp,"__CROTOPIA__.setViewMode('city');document.querySelector('#map-fab').textContent='🗺️ World';");

   if(width<640){
     const insets={top:44,bottom:34,left:0,right:0};
     await cdp.send("Emulation.setSafeAreaInsetsOverride",{insets});
     await sleep(300);
     const probe=await evalJs(cdp,"const d=document.createElement('div');d.style.cssText='position:fixed;bottom:env(safe-area-inset-bottom);height:1px';document.body.appendChild(d);const b=parseFloat(getComputedStyle(d).bottom);d.remove();return b;");
     assert.equal(probe,34,"Safe-area emulation applied");
     await check(width+"px safe-area insets",insets);
     await cdp.send("Emulation.setSafeAreaInsetsOverride",{insets:{top:0,bottom:0,left:0,right:0}});
   }
   await evalJs(cdp,"localStorage.clear();");
 }

 const errors=cdp.events.filter(e=>e.method==="Runtime.exceptionThrown" ||
   (e.method==="Runtime.consoleAPICalled" && e.params?.type==="error") ||
   (e.method==="Log.entryAdded" && e.params?.entry?.level==="error"))
   .map(e=>e.params?.exceptionDetails?.exception?.description || e.params?.exceptionDetails?.text || e.params?.entry?.text || JSON.stringify(e.params?.args));
 assert.deepEqual(errors,[]);
 console.log("HUD layout E2E PASSED:",{errors:0});
 cdp.close();
 } finally {
  chrome.kill("SIGTERM");server.kill("SIGTERM");
 }
