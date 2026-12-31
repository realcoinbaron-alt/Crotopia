import * as THREE from "three";
import { createGameStore } from "./game/state.js";
import { BUILDING_DEFS, RESEARCH_DEFS, UNIT_DEFS } from "./game/production.js";
import { createIslandScene } from "./render/island.js";
import { createBuildingsManager } from "./render/buildings.js";
import { createNPCsManager } from "./render/npcs.js";
import { createWorldMapScene } from "./render/worldmap.js";
import { createCameraController } from "./controls/camera.js";
import { createHud } from "./ui/hud.js";
import { createSenateUI } from "./ui/senate.js";
import { createNetClient } from "./net/client.js";
import { createAudioEngine } from "./audio/sound.js";
import { maybeShowTutorial } from "./ui/tutorial.js";

function boot() {
  const canvas = document.getElementById("game-canvas");

  // 1. Pure game state store (persisted to localStorage)
  const store = createGameStore();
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
    320
  );

  // 4. World renderers
  const island = createIslandScene(scene);
  const buildings = createBuildingsManager(scene);
  const npcs = createNPCsManager(scene);
  const worldMap = createWorldMapScene();
  let viewMode = "city"; // 'city' | 'map'

  // 5. UI (menu hidden by default; opens on building tap) & optional multiplayer net client
  let senateUI = null;
  const hud = createHud(store, {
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
      senateUI.close();
      viewMode = viewMode === "city" ? "map" : "city";
      worldMap.sync(store.getState());
      return viewMode;
    },
    onOpenSocial: () => senateUI.openSocial("alliance"),
    onOpenReports: () => senateUI.openReports(),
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

  senateUI = createSenateUI(store, {
    onClose: () => buildings.setSelected(null),
    showToast: hud.showToast,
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
        if (mapKind === "village") senateUI.openVillage(mapId);
        else if (mapKind === "aiCity" || mapKind === "rivalPlayer") senateUI.openAiCity(mapId);
        else if (mapKind === "colonySpot") senateUI.openColonySpot(mapId);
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
    const hits = raycaster.intersectObjects(buildings.getInteractiveMeshes(), false);
    if (hits.length > 0) {
      const buildingId = hits[0].object.userData.buildingId;
      if (buildingId) {
        audio.playTap();
        buildings.setSelected(buildingId);
        senateUI.openBuilding(buildingId);
      }
    } else {
      buildings.setSelected(null);
    }
  }

  // 7. Mobile-first touch & mouse camera controls
  const cameraCtrl = createCameraController(camera, canvas, {
    onTap: handleCanvasTap,
  });

  // Sync initial visuals & HUD from state
  const initialState = store.getState();
  buildings.sync(initialState);
  npcs.sync(initialState);
  worldMap.sync(initialState);
  hud.render(initialState);

  // React to state milestones (completed upgrades, quest unlocks, actions)
  store.subscribe((state, event) => {
    buildings.sync(state);
    npcs.sync(state);
    worldMap.sync(state);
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
  window.addEventListener("resize", () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(window.innerWidth, window.innerHeight);
  });

  // Expose lightweight debug hook for automated testing / multiplayer inspection
  window.__CROTOPIA__ = {
    store,
    openBuilding: (id) => {
      buildings.setSelected(id);
      senateUI.openBuilding(id);
    },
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
    openVillage: (id) => senateUI.openVillage(id),
    openAiCity: (id) => senateUI.openAiCity(id),
    openReports: () => senateUI.openReports(),
    openSocial: () => senateUI.openSocial("alliance"),
    openMarket: () => senateUI.openMarket("trade"),
    closePopup: () => senateUI.close(),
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

  // First-time tutorial (skipped automatically on returning visits or ?notut=1)
  if (!new URLSearchParams(window.location.search).has("notut")) {
    maybeShowTutorial();
  }

  // 8. Main animation & simulation loop
  const clock = new THREE.Clock();
  let lastUiRefresh = 0;

  function animate() {
    requestAnimationFrame(animate);
    const dt = Math.min(clock.getDelta(), 0.05);
    const elapsed = clock.elapsedTime;

    cameraCtrl.update(dt);
    island.update(elapsed);
    buildings.update(elapsed);
    npcs.update(dt);

    const now = Date.now();
    if (now - lastUiRefresh >= 250) {
      store.tick(now);
      lastUiRefresh = now;
    }

    if (viewMode === "map") {
      worldMap.update(elapsed, camera, store.getState());
      renderer.render(worldMap.scene, camera);
    } else {
      renderer.render(scene, camera);
    }
  }

  animate();
}

boot();
