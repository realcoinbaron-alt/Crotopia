import { createSettings } from "./ui/settings.js";
import { canChooseStartingIsland } from './game/state.js';
import * as THREE from "three";
import { createGameStore, getActiveCity } from "./game/state.js";
import { createWonderDebugState, isWonderDebugRequested, DEBUG_WONDERS_STORAGE_KEY } from "./game/debug-wonders.js";
import { BUILDING_DEFS, RESEARCH_DEFS, UNIT_DEFS } from "./game/production.js";
import { createIslandScene } from "./render/island.js";
import { createBuildingsManager } from "./render/buildings.js";
import { createNPCsManager } from "./render/npcs.js";
import { createWorldMapScene } from "./render/worldmap.js";
import { createHomeVillagesManager } from "./render/villages.js";
import { createRoofIcons } from "./render/roof-icons.js";
import { QUEST_DEFS } from "./game/quests.js";
import { createCameraController } from "./controls/camera.js";
import { createHud } from "./ui/hud.js";
import { createSenateUI } from "./ui/senate.js";
import { createLandmarkUI } from "./ui/landmarks.js";
import { createStoriesUI } from "./ui/stories.js";
import { createLandmarkRenderer } from "./render/landmarks.js";
import { incomingVisible } from "./game/landmarks.js";
import { createNetClient } from "./net/client.js";
import { createAudioEngine } from "./audio/sound.js";
import { maybeShowTutorial } from "./ui/tutorial.js";

function boot() {
  const debugLevels = new URLSearchParams(window.location.search).get("debug") === "levels";
  const canvas = document.getElementById("game-canvas");

  // 1. Pure game state store (persisted to localStorage)
  const bootParams = new URLSearchParams(window.location.search);
  const hasRemoteServer = !!(bootParams.get("server") || localStorage.getItem("crotopia_server_url"));
  const debugWonders = isWonderDebugRequested(window.location.search) && !hasRemoteServer;
  const debugStorage = {
    getItem: (key) => localStorage.getItem(key === "crotopia_state" ? DEBUG_WONDERS_STORAGE_KEY : DEBUG_WONDERS_STORAGE_KEY + "_" + key),
    setItem: (key, value) => localStorage.setItem(key === "crotopia_state" ? DEBUG_WONDERS_STORAGE_KEY : DEBUG_WONDERS_STORAGE_KEY + "_" + key, value),
    removeItem: (key) => localStorage.removeItem(key === "crotopia_state" ? DEBUG_WONDERS_STORAGE_KEY : DEBUG_WONDERS_STORAGE_KEY + "_" + key),
  };
  const store = debugWonders ? createGameStore(createWonderDebugState(Date.now()), debugStorage) : createGameStore();
  const audio = createAudioEngine();

  // 2. Three.js renderer (mobile-friendly capped pixel ratio, soft shadows)
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    powerPreference: "high-performance",
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.08;

  // 3. Scene & Camera
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(
    46,
    window.innerWidth / window.innerHeight,
    0.5,
    1000
  );

  // 4. World renderers
  const island = createIslandScene(scene);
  const landmarkRenderer = createLandmarkRenderer(scene);
  const storiesUI = createStoriesUI(store, { showToast: (m) => hud.showToast(m) });
  const landmarkUI = createLandmarkUI(store, { showToast: (m) => hud.showToast(m) });
  const buildings = createBuildingsManager(scene, {
    onEraChange: ({ id, level, era }) => {
      const name = BUILDING_DEFS[id]?.name || id;
      hud?.showToast?.("✨ " + name + " reached " + era.name + " (Lv." + level + ")!");
      audio?.playClick?.();
    },
  });
  const npcs = createNPCsManager(scene);
  const homeVillages = createHomeVillagesManager(scene, buildings.getRoofIcons());
  const roofProviders = [buildings.getRoofIcons];
  const roofIcons = createRoofIcons(scene, camera, () => roofProviders);

  const worldMap = createWorldMapScene();
  const fogOverlay = document.getElementById("view-fog-overlay");
  let viewMode = "city"; // 'city' | 'map'
  let transitioning = false;
  let activeGuide = null;

  // 5. UI (menu hidden by default; opens on building tap) & optional multiplayer net client
  let senateUI = null;
  const hud = createHud(store, {
    onOpenStories: () => storiesUI.openStories(),
    onOpenBoosters: () => storiesUI.openBoosters(),
    onFocusMovement: (id) => {
      const go = () => {
        worldMap.sync(store.getState());
        const focus = worldMap.getMovementFocus(store.getState(), id);
        if (focus) cameraCtrl.glideTo(focus, 40);
      };
      if (viewMode !== "map") transitionView("map", go);
      else go();
    },
    onOpenSenate: () => {
      buildings.setSelected("senate");
      senateUI.openSenate();
    },
    onOpenBarracks: () => {
      buildings.setSelected("barracks");
      senateUI.openBarracks("recruit");
    },
    onOpenHarbor: () => {
      buildings.setSelected("harbor");
      senateUI.openHarbor("ships");
    },
    onToggleMap: () => {
      transitionView(viewMode === "city" ? "map" : "city");
    },
    onOpenSocial: () => senateUI.openSocial("alliance"),
    onOpenReports: () => {
      clearGuide();
      senateUI.openReports();
    },
    onOpenRankings: () => senateUI.openRankings("players"),
    onGuideQuest: (qid) => startQuestGuide(qid),
    onOpenQuestList: () => senateUI.openQuestList(),
  });

  const net = createNetClient(store, {
    onToast: (m) => hud.showToast(m),
  });
  const localDispatch = store.dispatch;
  store.dispatch = (action, now) => {
    if (net.connected && net.sendAction) {
      net.sendAction(action);
      return { ok: true, pending: true };
    }
    return localDispatch(action, now);
  };

  function clearGuide() {
    activeGuide = null;
    homeVillages.setGuidePosition(null);
    worldMap.setGuideVillage(store.getState(), null);
    senateUI.setGuideSelector(null);
    document.querySelectorAll(".guide-pulse").forEach((el) => el.classList.remove("guide-pulse"));
  }

  function transitionView(nextMode, onComplete) {
    if (transitioning || nextMode === viewMode) {
      onComplete?.();
      return;
    }
    transitioning = true;
    senateUI.close();
    if (fogOverlay) fogOverlay.classList.add("active");
    // Pull out or dive in gently during the cloud swell
    cameraCtrl.glideTo({ x: 0, z: 0 }, nextMode === "map" ? 76 : 24);

    setTimeout(() => {
      viewMode = nextMode;
      worldMap.sync(store.getState());
      const btn = document.getElementById("map-fab");
      if (btn) btn.textContent = viewMode === "map" ? "🏝️ City" : "🗺️ World";
      // Land at matching zoom on the new scene
      cameraCtrl.setDistance(viewMode === "map" ? 56 : (window.innerHeight > window.innerWidth ? 56 : 49));
      cameraCtrl.focusOn(viewMode === "map"
        ? { x: 0, z: 2 }
        : window.innerHeight > window.innerWidth ? { x: -0.85, z: 0.85 } : { x: 0, z: 3.2 });
      onComplete?.();
      setTimeout(() => {
        if (fogOverlay) fogOverlay.classList.remove("active");
        transitioning = false;
      }, 120);
    }, 460);
  }

  function startQuestGuide(questId) {
    clearGuide();
    const q = QUEST_DEFS.find((x) => x.id === questId);
    if (!q || !q.guide) return;
    activeGuide = q.guide;

    const applyGuide = () => {
      const { target, button } = q.guide;
      senateUI.setGuideSelector(button);
      if (target.startsWith("building:")) {
        const bId = target.slice("building:".length);
        const pos = buildings.getBuildingPosition(bId);
        if (pos) {
          cameraCtrl.glideTo(pos, 34);
          homeVillages.setGuidePosition(pos);
          hud.showToast(`🎯 Tap the highlighted ${BUILDING_DEFS[bId]?.name || bId}!`);
        }
      } else if (target.startsWith("village:")) {
        let vId = target.slice("village:".length);
        if (q.guide.dynamicRemoteVillage) {
          const st = store.getState();
          const home = st.cities[st.activeCityId];
          const remote = (st.world?.villages || []).filter((v) =>
            !Object.values(st.cities).some((c) => c.islandId === v.islandId) &&
            !st.unlockedVillages?.[v.id] && v.owner !== "self" &&
            !(v.takenOverBy && String(v.takenOverBy).startsWith("player:")));
          remote.sort((a, b) => {
            const da = (a.defenders || 0) > 0 ? 1 : 0;
            const db = (b.defenders || 0) > 0 ? 1 : 0;
            if (da !== db) return da - db;
            return Math.hypot(a.x - (home?.x || 0), a.z - (home?.z || 0)) - Math.hypot(b.x - (home?.x || 0), b.z - (home?.z || 0));
          });
          if (remote[0]) {
            vId = remote[0].id;
            senateUI.setGuideSelector((remote[0].defenders || 0) > 0 ? "[data-open-raid]" : "[data-village-takeover]");
          }
        }
        const pos = worldMap.setGuideVillage(store.getState(), vId);
        if (pos) {
          cameraCtrl.glideTo(pos, 32);
          hud.showToast("🎯 Tap the highlighted Farming Village!");
        }
      } else if (target.startsWith("ui:")) {
        const el = document.querySelector(target.slice(3));
        if (el) el.classList.add("guide-pulse");
        hud.showToast("🎯 Tap the glowing button!");
      } else if (target.startsWith("ai:")) {
        const aiId = target.slice(3);
        const ai = store.getState().world?.aiCities?.[aiId];
        if (ai) {
          cameraCtrl.glideTo({ x: ai.x, z: ai.z }, 36);
          hud.showToast(`🎯 Tap ${ai.name} on the World Map!`);
        }
      }
    };

    if (q.guide.view !== viewMode) {
      transitionView(q.guide.view, applyGuide);
    } else {
      applyGuide();
    }
  }

  senateUI = createSenateUI(store, {
    onClose: () => buildings.setSelected(null),
    showToast: hud.showToast,
    onGuideQuest: (qid) => startQuestGuide(qid),
    onMovementStarted: () => {
      const reveal = () => {
        worldMap.sync(store.getState());
        const mv = (store.getState().movements || []).slice(-1)[0];
        const focus = mv && worldMap.getMovementFocus(store.getState(), mv.id);
        if (focus) cameraCtrl.glideTo(focus, 42);
        hud.showToast("Route shown on the world map");
      };
      if (viewMode !== "map") transitionView("map", reveal);
      else reveal();
    },
    onSelectRankTarget: ({ targetCityId, x, z }) => {
      transitionView("map", () => {
        cameraCtrl.glideTo({ x, z }, 38);
        const st = store.getState();
        if (st.world?.aiCities?.[targetCityId]) {
          senateUI.openAiCity(targetCityId);
        } else if (st.world?.playerCities?.[targetCityId]) {
          senateUI.openAiCity(targetCityId);
        }
      });
    },
  });

  // 6. Raycasting for building tap selection
  const raycaster = new THREE.Raycaster();
  const ndc = new THREE.Vector2();

  function handleCanvasTap(clientX, clientY) {
    if (senateUI.isOpen()) return;
    const rect = canvas.getBoundingClientRect();
    ndc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    ndc.y = -((clientY - rect.top) / rect.height) * 2 + 1;

    raycaster.setFromCamera(ndc, camera);
    if (viewMode === "map") {
      const hits = raycaster.intersectObjects(worldMap.getInteractiveMeshes(), false);
      if (hits.length > 0) {
        const { mapKind, mapId } = hits[0].object.userData;
        if (mapKind === "village") {
          worldMap.setGuideVillage(store.getState(), null);
          senateUI.openVillage(mapId);
        }
        else if (mapKind === "aiCity" || mapKind === "rivalPlayer") senateUI.openAiCity(mapId);
        else if (mapKind === "colonySpot") senateUI.openColonySpot(mapId);
        else if (mapKind === "villageSpot") senateUI.openVillageSpot(mapId);
        else if (mapKind === "wonder") senateUI.openWonders(mapId);
        else if (mapKind === "island") senateUI.openIsland(mapId);
        else if (mapKind === "playerCity") {
          store.dispatch({ type: "switchCity", cityId: mapId });
          viewMode = "city";
          const btn = document.getElementById("map-fab");
          if (btn) btn.textContent = "🗺️ World";
        }
      }
      return;
    }
    if (viewMode === "city") {
      const lmHits = raycaster.intersectObjects(landmarkRenderer.getInteractiveMeshes(), true);
      if (lmHits.length > 0) {
        let o = lmHits[0].object;
        while (o && o.userData.landmarkSlot === undefined) o = o.parent;
        if (o) {
          audio.playTap();
          landmarkUI.openSlot(o.userData.landmarkSlot);
          return;
        }
      }
    }
    // The camera-facing emblem is the topmost visual target.
    const emblem = roofIcons.pick(clientX - rect.left, clientY - rect.top);
    if (emblem) {
      audio.playTap();
      homeVillages.setGuidePosition(null);
      buildings.setSelected(emblem.id);
      senateUI.openBuilding(emblem.id);
      return;
    }
    const hits = raycaster.intersectObjects(buildings.getInteractiveMeshes(), false);
    if (hits.length > 0) {
      const buildingId = hits[0].object.userData.buildingId;
      if (buildingId) {
        audio.playTap();
        homeVillages.setGuidePosition(null);
        buildings.setSelected(buildingId);
        senateUI.openBuilding(buildingId);
      }
    } else {
      buildings.setSelected(null);
    }
  }

  // 7. Mobile-first touch & mouse camera controls
  const cameraCtrl = createCameraController(camera, canvas, {
    getMaxDistance: () => viewMode === "map" ? 320 : 130,
    onTap: handleCanvasTap,
    onZoomOutThreshold: () => {
      if (viewMode === "city") transitionView("map");
    },
    onZoomInThreshold: () => {
      if (viewMode === "map") transitionView("city");
    },
  });

  // Access to the island comparison picker from the world map.
  const islandPickerChip = document.createElement("button");
  islandPickerChip.id = "island-picker-chip";
  islandPickerChip.className = "island-start-chip hidden";
  document.getElementById("game-root").appendChild(islandPickerChip);
  const openIslandPicker = () => senateUI.openColonyPicker(canChooseStartingIsland(store.getState()) ? "start" : "colony");
  islandPickerChip.addEventListener("click", openIslandPicker);
  window.addEventListener("crotopia:choose-starting-island", openIslandPicker);
  const updateIslandPickerChip = () => {
    islandPickerChip.classList.toggle("hidden", viewMode !== "map");
    islandPickerChip.textContent = canChooseStartingIsland(store.getState()) ? "🏝️ Choose starting island" : "🏝️ Compare islands";
  };
  store.subscribe(updateIslandPickerChip);
  setInterval(updateIslandPickerChip, 400);

  // Sync initial visuals & HUD from state
  const initialState = store.getState();
  buildings.sync(initialState);
  landmarkRenderer.sync(initialState, getActiveCity(initialState));
  npcs.sync(initialState);
  homeVillages.sync(initialState);
  worldMap.sync(initialState);
  hud.render(initialState);

  // React to state milestones (completed upgrades, quest unlocks, actions)
  store.subscribe((state, event) => {
    buildings.sync(state);
    landmarkRenderer.sync(state, getActiveCity(state));
    npcs.sync(state);
    homeVillages.sync(state);
    worldMap.sync(state);
    if (event.type === "action" && activeGuide) clearGuide();
    if (event.type === "milestone") {
      for (const done of event.completedBuilds || []) {
        audio.playBuild();
        const def = BUILDING_DEFS[done.buildingId];
        hud.showToast(`${def.icon} ${def.name} reached Level ${done.targetLevel}!`);
      }
      for (const doneR of event.completedResearch || []) {
        const rd = RESEARCH_DEFS[doneR.techId];
        hud.showToast(`${rd.icon} Researched ${rd.name}!`);
      }
      for (const trained of event.trainedUnits || []) {
        const uDef = UNIT_DEFS[trained.unitId];
        hud.showToast(`${uDef.icon} +${trained.count} ${uDef.name} joined your garrison!`);
      }
      for (const rep of event.newReports || []) {
        hud.showToast(`📜 Battle Report: ${rep.attackerWon ? "Victory" : "Defeat"} vs ${rep.defenderName}`);
        if (rep.isVillageRaid && !senateUI.isOpen()) {
          senateUI.openRaidResult(rep);
        }
      }
      if (event.questUnlocked) {
        audio.playFanfare();
        hud.showToast("✨ Quest complete! Tap the quest card to claim.");
      }
    }
    hud.render(state);
    if (senateUI.isOpen()) {
      senateUI.render(state);
    }
  });

  // Resize handling
    let isKeyboardOpen = false;
  let resizeTimer = null;
  const backdropEl = document.getElementById("popup-backdrop");

  function applyViewportResize() {
    // Only resize existing renderer & camera — NEVER recreate WebGL context!
    const w = window.innerWidth;
    const h = window.innerHeight;
    if (w > 0 && h > 0) {
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h, false);
    }
  }

  window.addEventListener("resize", () => {
    if (resizeTimer) clearTimeout(resizeTimer);
    resizeTimer = setTimeout(applyViewportResize, 150);
  });

  // Mobile soft-keyboard protection (Xiaomi Android Chrome, iOS Safari)
  function syncKeyboardState() {
    const el = document.activeElement;
    const typing = !!(el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA"));
    const vv = window.visualViewport;
    const vvHeight = vv ? vv.height : window.innerHeight;
    const kbdOffset = vv ? Math.max(0, window.innerHeight - vv.height - vv.offsetTop) : 0;
    isKeyboardOpen = typing || kbdOffset > 110;
    document.documentElement.style.setProperty("--vv-height", `${Math.round(vvHeight)}px`);
    document.documentElement.style.setProperty("--vv-keyboard-offset", `${Math.round(kbdOffset)}px`);
    if (backdropEl) backdropEl.classList.toggle("kbd-open", isKeyboardOpen);
    if (typing && el.scrollIntoView) {
      setTimeout(() => el.scrollIntoView({ block: "nearest", behavior: "smooth" }), 60);
    }
  }

  document.addEventListener("focusin", (e) => {
    if (e.target && (e.target.tagName === "INPUT" || e.target.tagName === "TEXTAREA")) syncKeyboardState();
  });
  document.addEventListener("focusout", () => setTimeout(syncKeyboardState, 80));
  if (window.visualViewport) {
    window.visualViewport.addEventListener("resize", syncKeyboardState);
    window.visualViewport.addEventListener("scroll", syncKeyboardState);
  }

  // Expose lightweight debug hook for automated testing / multiplayer inspection
  window.__CROTOPIA__ = {
    openStories: () => storiesUI.openStories(),
    openBoosters: () => storiesUI.openBoosters(),
    store,
    openBuilding: (id) => {
      buildings.setSelected(id);
      senateUI.openBuilding(id);
    },
    openLandmark: (i) => landmarkUI.openSlot(i),
    landmarkRenderer,
    openSenate: () => {
      buildings.setSelected("senate");
      senateUI.openSenate();
    },
    openBarracks: () => {
      buildings.setSelected("barracks");
      senateUI.openBarracks("recruit");
    },
    openHarbor: () => {
      buildings.setSelected("harbor");
      senateUI.openHarbor("ships");
    },
    openAcademy: () => {
      buildings.setSelected("academy");
      senateUI.openAcademy("tech");
    },
    openTemple: () => {
      buildings.setSelected("temple");
      senateUI.openTemple("worship");
    },
    setViewMode: (m) => {
      viewMode = m;
      worldMap.sync(store.getState());
    },
    transitionView: (m) => transitionView(m),
    startQuestGuide: (qid) => startQuestGuide(qid),
    openQuestList: () => senateUI.openQuestList(),
    openRankings: (tab) => senateUI.openRankings(tab),
    openWonders: (id) => senateUI.openWonders(id),
    worldMapScene: worldMap.scene,
    roofIcons, camera,
    cameraCtrl,
    openVillage: (id, sub) => senateUI.openVillage(id, sub),
    openIsland: (id) => senateUI.openIsland(id),
    openColonyPicker: (mode) => senateUI.openColonyPicker(mode),
    openColonySpot: (id) => senateUI.openColonySpot(id),
    openRaidResult: (report) => senateUI.openRaidResult(report),
    openAiCity: (id) => senateUI.openAiCity(id),
    openReports: () => senateUI.openReports(),
    openTraining: () => senateUI.openAiCity("ai_bandit_hold"),
    openSocial: () => senateUI.openSocial("alliance"),
    openMarket: () => senateUI.openMarket("trade"),
    closePopup: () => senateUI.close(),
    setBuildingLevel: (id, lvl) => {
      const st = store.getState();
      const city = st.cities[st.activeCityId];
      city.buildings[id] = { level: Math.max(0, Math.min(40, lvl)) };
      buildings.sync(st);
    },
  };

  // Audio mute/unmute button (top-right, touch-friendly)
  const audioBtn = document.createElement("button");
  audioBtn.id = "audio-fab";
  audioBtn.className = "map-fab";
  audioBtn.style.bottom = "auto";
  audioBtn.style.left = "auto";
  audioBtn.style.top = "calc(max(10px, env(safe-area-inset-top)) + 54px)";
  audioBtn.style.right = "max(10px, env(safe-area-inset-right))";
  audioBtn.textContent = "🔇";
  audioBtn.setAttribute("aria-label", "Toggle Sound & Music");
  audioBtn.addEventListener("click", () => {
    const isMuted = audio.toggleMute();
    audioBtn.textContent = isMuted ? "🔇" : "🔊";
  });
  document.getElementById("game-root").appendChild(audioBtn);
  createSettings({
    audio,
    onAudioChange: (isMuted) => {
      audioBtn.textContent = isMuted ? "🔇" : "🔊";
    },
  });

  // Dev shortcut: ?debug=levels (local only, off by default, never sent to server)
  if (debugLevels) {
    const bar = document.createElement("div");
    bar.id = "debug-levels-bar";
    bar.style.cssText = "position:fixed;top:64px;left:50%;transform:translateX(-50%);z-index:40;display:flex;flex-wrap:wrap;gap:4px;align-items:center;justify-content:center;padding:6px 8px;background:rgba(12,26,44,0.94);border:1.5px solid #e8b942;border-radius:12px;max-width:calc(100vw - 16px);color:#f7eed9;font:600 12px system-ui,sans-serif;";
    const sel = document.createElement("select");
    sel.style.cssText = "background:#163150;color:#fff;border:1px solid #e8b942;border-radius:8px;padding:4px 6px;font:600 12px system-ui,sans-serif;";
    for (const bid of Object.keys(BUILDING_DEFS)) {
      const opt = document.createElement("option");
      opt.value = bid; opt.textContent = BUILDING_DEFS[bid].name;
      sel.appendChild(opt);
    }
    sel.value = "barracks";
    bar.appendChild(sel);
    const applyLvl = (lvl) => {
      const bid = sel.value;
      const st = store.getState();
      const city = st.cities[st.activeCityId];
      city.buildings[bid] = { level: Math.max(1, Math.min(40, lvl)) };
      buildings.sync(st);
      const pos = buildings.getBuildingPosition(bid);
      if (pos) cameraCtrl.glideTo(pos, 26);
    };
    for (const lv of [1, 5, 10, 15, 20, 25, 30, 35, 40]) {
      const b = document.createElement("button");
      b.textContent = "Lv." + lv;
      b.style.cssText = "background:#224870;color:#fff;border:1px solid rgba(232,185,66,0.5);border-radius:6px;padding:4px 6px;font:700 11px system-ui,sans-serif;";
      b.addEventListener("click", () => applyLvl(lv));
      bar.appendChild(b);
    }
    sel.addEventListener("change", () => {
      const pos = buildings.getBuildingPosition(sel.value);
      if (pos) cameraCtrl.glideTo(pos, 26);
    });
    document.getElementById("game-root").appendChild(bar);
  }

  // First-time tutorial (skipped automatically on returning visits or ?notut=1)
  if (debugWonders) {
    senateUI.openRankings("wonders");
  } else if (!new URLSearchParams(window.location.search).has("notut")) {
    maybeShowTutorial();
  }

  // 8. Main animation & simulation loop
  const clock = new THREE.Clock();
  let lastUiRefresh = 0;

  function animate() {
    requestAnimationFrame(animate);
    const dt = Math.min(clock.getDelta(), 0.05);
    const elapsed = clock.elapsedTime;

    // Pause heavy 3D WebGL rendering while the mobile soft keyboard is open!
    if (isKeyboardOpen) {
      const now = Date.now();
      if (now - lastUiRefresh >= 250) {
        store.tick(now);
        lastUiRefresh = now;
      }
      return;
    }

    cameraCtrl.update(dt);
    island.update(elapsed);
    buildings.update(elapsed);
    npcs.update(dt);
    homeVillages.update(elapsed, Date.now());

    const now = Date.now();
    if (now - lastUiRefresh >= 250) {
      store.tick(now);
      lastUiRefresh = now;
    }

    if (viewMode === "map") {
      worldMap.update(elapsed, camera, store.getState());
      renderer.render(worldMap.scene, camera);
    } else {
      roofIcons.update(elapsed, cameraCtrl.getDistance(), window.innerWidth, window.innerHeight);
      renderer.render(scene, camera);
    }
  }

  animate();
}

boot();
