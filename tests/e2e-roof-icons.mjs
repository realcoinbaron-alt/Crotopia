import { spawn } from 'node:child_process';
import { writeFileSync, mkdirSync, rmSync } from "node:fs";
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";

const PORT = 8897;
const CDP_PORT = 9367;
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
    `--user-data-dir=/tmp/crotopia-roofs-${process.pid}`,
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
 await cdp.send("Emulation.setDeviceMetricsOverride",{width:390,height:844,deviceScaleFactor:process.env.SHOT_DPR ? Number(process.env.SHOT_DPR):2,mobile:true});
 const url=process.env.CROTOPIA_URL || "http://127.0.0.1:"+PORT+"/";
 await cdp.send("Page.navigate",{url:url+"?notut=1"});
 let loaded=false;
 for(let i=0;i<100;i++){
   await sleep(200);
   try {if(await evalJs(cdp,"return !!window.__CROTOPIA__?.roofIcons;")){loaded=true;break;}}catch{}
 }
 if(!loaded) console.log(JSON.stringify(cdp.events.filter(e=>/exception|consoleAPICalled|Log.entryAdded/.test(e.method))).slice(0,5000));
 assert.ok(loaded,"Game with roof icons loaded");
 await sleep(800);
 const shot=async(name,dir=SHOTS_DIR)=>{
   await sleep(250);
   const f=await cdp.send("Page.captureScreenshot",{format:"png"});
   writeFileSync(dir+"/"+name,Buffer.from(f.data,"base64"));
 };
 const touch=async(x,y)=>{
   await cdp.send("Input.dispatchMouseEvent",{type:"mousePressed",x,y,button:"left",clickCount:1});
   await sleep(60);
   await cdp.send("Input.dispatchMouseEvent",{type:"mouseReleased",x,y,button:"left",clickCount:1});
   await sleep(180);
 };
 await cdp.send("Emulation.setTouchEmulationEnabled",{enabled:true,maxTouchPoints:5});

 const initial=await evalJs(cdp,"return {distance:__CROTOPIA__.cameraCtrl.getDistance(),icons:__CROTOPIA__.roofIcons.getEntries().map(e=>({id:e.id,kind:e.kind,empty:e.empty,pixels:e.pixels}))};");
 assert.equal(initial.distance,56);
 assert.equal(initial.icons.filter(e=>e.kind==="building").length,13);
 assert.equal(initial.icons.filter(e=>e.kind==="village").length,3);
 assert.ok(initial.icons.some(e=>e.empty));
 await shot("roof-initial.png","/tmp");

 await tapSelector(cdp,".quest-header");

 // Prepare a developed city in this isolated browser, retaining an empty plot.
 await evalJs(cdp,"const c=__CROTOPIA__, s=c.store.getState(), city=s.cities[s.activeCityId]; for(const [id,b] of Object.entries(city.buildings)) b.level=id==='warehouse'?0:2; Object.assign(city.resources,{wood:5000,stone:5000,silver:5000}); c.store.tick();");
 await sleep(400);
 const upgrade=await evalJs(cdp,"return __CROTOPIA__.store.dispatch({type:'upgrade',building:'barracks'});");
 console.log("Upgrade",JSON.stringify(upgrade));
 assert.equal(upgrade.ok,true,"Barracks construction started");
 // Keep scaffolding visible throughout the inspection.
 await evalJs(cdp,"const s=__CROTOPIA__.store.getState();s.cities[s.activeCityId].buildQueue[0].finishesAt=Date.now()+600000;");
 await sleep(3500); // allow the action notification to disappear

 const state=await evalJs(cdp,"const c=__CROTOPIA__; let meshes=0; c.roofIcons.mesh.parent.traverse(o=>{if(o.name==='buildingRoofIcons')meshes++;}); return {meshes,count:c.roofIcons.getEntries().length,draw:c.roofIcons.mesh.geometry.drawRange,empty:c.roofIcons.getEntries().filter(e=>e.empty).map(e=>e.id),barrack:c.roofIcons.getEntries().filter(e=>e.id==='barracks').map(e=>({upgrading:e.upgrading,height:e.position.y-e.container.position.y}))};");
 assert.equal(state.meshes,1);
 assert.equal(state.draw.count,state.count*6);
 assert.deepEqual(state.empty,["warehouse"]);
 assert.equal(state.barrack[0].upgrading,true);
 assert.ok(state.barrack[0].height>3.2);
 await shot("roof-icons.png");

 const focus=async(id,dist,shift=0)=>{
   await evalJs(cdp,"const c=__CROTOPIA__;const e=c.roofIcons.getEntries().find(e=>e.id==="+JSON.stringify(id)+");c.cameraCtrl.setDistance("+dist+");c.cameraCtrl.focusOn({x:e.container.position.x-Math.sin(0.35)*"+shift+",z:e.container.position.z-Math.cos(0.35)*"+shift+"});");
   await sleep(550);
 };
 await focus("senate",34,1.5);
 await shot("roof-icons-close.png");

 const ids=await evalJs(cdp,"return __CROTOPIA__.roofIcons.getEntries().map(e=>e.id);");
 for(const id of ids){
   await focus(id,40);
   const target=await evalJs(cdp,"const c=__CROTOPIA__,e=c.roofIcons.getEntries().find(e=>e.id==="+JSON.stringify(id)+"); if(e.kind==='village') c.openVillage(e.id,'main'); else c.openBuilding(e.id); const expected=document.querySelector('#popup-card').innerText.split(String.fromCharCode(10)).filter(Boolean)[0]; c.closePopup(); return {x:e.x,y:e.y,expected,kind:e.kind};");
   const actualTop=await evalJs(cdp,"return document.elementFromPoint("+target.x+","+target.y+")?.id;");
   assert.equal(actualTop,"game-canvas","Icon is accessible: "+id);
   await touch(target.x,target.y);
   const opened=await evalJs(cdp,"return {hidden:document.querySelector('#popup-backdrop').classList.contains('hidden'),title:document.querySelector('#popup-card').innerText.split(String.fromCharCode(10)).filter(Boolean)[0]};");
   assert.equal(opened.hidden,false,"Tapping icon opens popup: "+id);
   assert.equal(opened.title,target.expected,"Tapping icon opens correct target: "+id);
   await evalJs(cdp,"__CROTOPIA__.closePopup();");
 }
 console.log("Touch checks passed:",ids.length);

 // Verify a native touch event also opens the emblem's building.
 await focus("barracks",40);
 const touchPoint=await evalJs(cdp,"const e=__CROTOPIA__.roofIcons.getEntries().find(e=>e.id==='barracks');return {x:e.x,y:e.y,hit:__CROTOPIA__.roofIcons.pick(e.x,e.y)?.id};");
 await cdp.send("Input.dispatchTouchEvent",{type:"touchStart",touchPoints:[{x:touchPoint.x,y:touchPoint.y,id:1}]});
 await sleep(100);
 await cdp.send("Input.dispatchTouchEvent",{type:"touchEnd",touchPoints:[]});
 await sleep(300);
 assert.equal(await evalJs(cdp,"return !document.querySelector('#popup-backdrop').classList.contains('hidden') && document.querySelector('#popup-card').innerText.includes('Barracks');"),true,"Native touch opens Barracks");
 await evalJs(cdp,"__CROTOPIA__.closePopup();");

 // Tapping the building model itself must still work.
 await focus("senate",32,0);
 const bodyPoint=await evalJs(cdp,"const c=__CROTOPIA__,e=c.roofIcons.getEntries().find(e=>e.id==='senate'); const v=e.container.position.clone();v.y+=1.2;v.project(c.camera); const x=(v.x*.5+.5)*innerWidth,y=(-v.y*.5+.5)*innerHeight;return {x,y,icon:c.roofIcons.pick(x,y)?.id||null};");
 assert.equal(bodyPoint.icon,null);
 await touch(bodyPoint.x,bodyPoint.y);
 assert.equal(await evalJs(cdp,"return !document.querySelector('#popup-backdrop').classList.contains('hidden') && document.querySelector('#popup-card').innerText.includes('Senate');"),true);
 await evalJs(cdp,"__CROTOPIA__.closePopup();");

 const sizes=[];
 for(const dist of [78,56,15]){
   await focus("barracks",dist,2);
   sizes.push(await evalJs(cdp,"return __CROTOPIA__.roofIcons.getEntries()[0].pixels;"));
 }
 assert.ok(sizes[0]>=34 && sizes[0]<sizes[1] && sizes[1]<sizes[2] && sizes[2]<=52,JSON.stringify(sizes));
 console.log("Icon sizes far/default/near:",sizes.map(Math.round));

 await focus(initial.icons.find(e=>e.kind==="village").id,38,1);
 await shot("roof-village.png","/tmp");
 await focus("warehouse",38,1);
 await shot("roof-empty.png","/tmp");

 await evalJs(cdp,"__CROTOPIA__.setViewMode('map');");
 await sleep(500);
 assert.equal(await evalJs(cdp,"return !!__CROTOPIA__.worldMapScene.getObjectByName('buildingRoofIcons');"),false);
 await evalJs(cdp,"__CROTOPIA__.setViewMode('city');");

 // Complete construction and verify the icon returns to the finished roof.
 await evalJs(cdp,"const s=__CROTOPIA__.store.getState(),city=s.cities[s.activeCityId];city.buildQueue[0].finishesAt=Date.now()-1;__CROTOPIA__.store.tick();");
 await sleep(500);
 assert.deepEqual(await evalJs(cdp,"const e=__CROTOPIA__.roofIcons.getEntries().find(e=>e.id==='barracks');return {level:e.level,upgrading:e.upgrading};"),{level:3,upgrading:false});

 await cdp.send("Emulation.setTouchEmulationEnabled",{enabled:false});
 await cdp.send("Emulation.setDeviceMetricsOverride",{width:1280,height:800,deviceScaleFactor:1,mobile:false});
 await cdp.send("Page.navigate",{url:"about:blank"});
 await sleep(200);
 await cdp.send("Page.navigate",{url:url+"?notut=1"});
 let desktopLoaded=false;
 for(let i=0;i<100;i++){
   await sleep(200);
   try {if(await evalJs(cdp,"return !!window.__CROTOPIA__?.roofIcons;")){desktopLoaded=true;break;}}catch{}
 }
 assert.ok(desktopLoaded,"Desktop game loaded");
 await sleep(1200);
 assert.equal(await evalJs(cdp,"return __CROTOPIA__.roofIcons.getEntries().filter(e=>e.kind==='building').length;"),13);
 await shot("roof-desktop.png","/tmp");

 const errors=cdp.events.filter(e=>e.method==="Runtime.exceptionThrown" ||
   (e.method==="Runtime.consoleAPICalled" && e.params?.type==="error") ||
   (e.method==="Log.entryAdded" && e.params?.entry?.level==="error"))
   .map(e=>e.params?.exceptionDetails?.exception?.description || e.params?.exceptionDetails?.text || e.params?.entry?.text || JSON.stringify(e.params?.args));
 assert.deepEqual(errors,[]);
 console.log("Roof icons E2E PASSED:",{icons:ids.length,errors:0});
 cdp.close();
} finally {
 chrome.kill("SIGTERM");server.kill("SIGTERM");
}
