import { formatIslandEffects } from "../game/data/islands.js";
import { TRAINING_OUTPOST_ID, TRAINING_STAGES, ATTACK_TYPE_META, getCurrentTrainingStage, getUnitCounterProfile, analyzeGarrison, buildAvailableRecommended } from "../game/training.js";
import {
  BUILDING_DEFS,
  BUILDING_ORDER,
  GOD_DEFS,
  GOD_ORDER,
  MYTH_UNIT_DEFS,
  LAND_UNIT_ORDER,
  NAVAL_UNIT_ORDER,
  RESEARCH_DEFS,
  RESEARCH_ORDER,
  RESEARCH_BRANCHES,
  UNIT_DEFS,
  canAfford,
  checkBuildingRequirements,
  getCaveCap,
  getEffectiveLevel,
  getFavorRatePerMin,
  getPopulationStats,
  getRecruitCost,
  getRecruitTimeSec,
  getResearchPoints,
  getShipTimeSec,
  getTotalArmyCount,
  getUpgradeCost,
} from "../game/production.js";
import { canChooseStartingIsland, MAX_BUILD_QUEUE, MAX_RECRUIT_QUEUE, canUpgradeVillage, getVillageDelivery, countTakenOverVillages, controlsVillage, getActiveCity, ownsCityOnIsland, villageClaimCost, villageUnlockCost, countUnlockedVillagesOnIsland, villageOwnerLabel } from "../game/state.js";
import { VILLAGE_MAX_LEVEL, VILLAGE_CLAIM, getVillageLevelDef, getVillageUpgradeCost , getVillageTradeRatio, VILLAGES_PER_ISLAND } from "../game/data/villages.js";
import { getAllQuests } from "../game/quests.js";
import { computeTravelSec } from "../game/combat.js";
import { computeRankings } from "../game/rankings.js";
import { WONDER_CONFIG, WONDER_DEFS, getWonderStageCost } from "../game/data/wonders.js";
import { getBuildingEra } from "../game/data/buildings.js";
import { getUnitThumbnail } from "../render/units.js";
import { getWonderStandings, canDonateToWonder, getWonderUnlockProgress } from "../game/wonders.js";

function formatDuration(sec) {
  if (sec < 60) return `${sec}s`;
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return s ? `${m}m ${s}s` : `${m}m`;
}

function formatLeft(ms) {
  return formatDuration(Math.max(0, Math.ceil(ms / 1000)));
}

/**
 * Controls the contextual popup modals (hidden by default):
 * - Single building popup
 * - Barracks recruitment & unit roster popup
 * - Full Senate upgrade panel
 */
export function createSenateUI(store, { onClose, showToast, onGuideQuest, onSelectRankTarget, onMovementStarted } = {}) {
  const backdrop = document.getElementById("popup-backdrop");
  const card = document.getElementById("popup-card");

  let activeMode = null;
  let activeGuideSelector = null;
  let raidDraft = {}; // unitId -> count // null | { kind: 'building', buildingId } | { kind: 'barracks', tab: 'recruit' | 'upgrade' } | { kind: 'senate' }

  function close() {
    activeMode = null;
    backdrop.classList.add("hidden");
    card.innerHTML = "";
    onClose?.();
  }

  function openBuilding(buildingId) {
    if (buildingId === "senate") {
      openSenate();
      return;
    }
    if (buildingId === "barracks") {
      openBarracks("recruit");
      return;
    }
    if (buildingId === "harbor") {
      openHarbor("ships");
      return;
    }
    if (buildingId === "academy") {
      openAcademy("tech");
      return;
    }
    if (buildingId === "temple") {
      openTemple("worship");
      return;
    }
    if (buildingId === "marketplace") {
      openMarket("trade");
      return;
    }
    activeMode = { kind: "building", buildingId };
    backdrop.classList.remove("hidden");
    render(store.getState());
  }

  function openBarracks(tab = "recruit") {
    activeMode = { kind: "barracks", tab };
    backdrop.classList.remove("hidden");
    render(store.getState());
  }

  function openHarbor(tab = "ships") {
    activeMode = { kind: "harbor", tab };
    backdrop.classList.remove("hidden");
    render(store.getState());
  }

  function openAcademy(tab = "tech") {
    activeMode = { kind: "academy", tab };
    backdrop.classList.remove("hidden");
    render(store.getState());
  }

  function openTemple(tab = "worship") {
    activeMode = { kind: "temple", tab };
    backdrop.classList.remove("hidden");
    render(store.getState());
  }

  function openVillage(villageId, sub = "main") {
    activeMode = { kind: "village", villageId, sub };
    if (sub === "raid") {
      const city = getActiveCity(store.getState());
      raidDraft = {};
      for (const id of LAND_UNIT_ORDER) {
        if ((city.units[id] || 0) > 0) raidDraft[id] = city.units[id];
      }
    }
    backdrop.classList.remove("hidden");
    render(store.getState());
  }

  function openWonders(focusWonderId = null) {
    activeMode = { kind: "wonders", focusWonderId };
    backdrop.classList.remove("hidden");
    render(store.getState(), Date.now(), { force: true });
  }

  function openRankings(tab = "players") {
    activeMode = { kind: "rankings", tab };
    backdrop.classList.remove("hidden");
    render(store.getState(), Date.now(), { force: true });
  }

  function openQuestList() {
    activeMode = { kind: "quests" };
    backdrop.classList.remove("hidden");
    render(store.getState());
  }

  function openRaidResult(report) {
    activeMode = { kind: "raidResult", report };
    backdrop.classList.remove("hidden");
    render(store.getState());
  }

  function setGuideSelector(sel) {
    activeGuideSelector = sel || null;
    if (activeMode) render(store.getState());
  }

  function openIsland(islandId) {
    activeMode = { kind: "island", islandId };
    backdrop.classList.remove("hidden");
    render(store.getState());
  }

  function openVillageSpot(spotId) {
    activeMode = { kind: "villageSpot", spotId };
    backdrop.classList.remove("hidden");
    render(store.getState());
  }

  function openColonySpot(spotId) {
    activeMode = { kind: "colonySpot", spotId };
    backdrop.classList.remove("hidden");
    render(store.getState());
  }

  function openAiCity(aiId) {
    activeMode = { kind: "aiCity", aiId };
    backdrop.classList.remove("hidden");
    render(store.getState());
  }

  function openMarket(tab = "trade") {
    activeMode = { kind: "market", tab };
    backdrop.classList.remove("hidden");
    render(store.getState());
  }

  function openSocial(tab = "alliance") {
    activeMode = { kind: "social", tab };
    backdrop.classList.remove("hidden");
    render(store.getState(), Date.now(), { force: true });
  }

  function openReports() {
    store.dispatch({ type: "markReportsRead" });
    activeMode = { kind: "reports" };
    backdrop.classList.remove("hidden");
    render(store.getState());
  }

  function openSenate() {
    activeMode = { kind: "senate" };
    backdrop.classList.remove("hidden");
    render(store.getState());
  }

  function unitThumbHtml(unitId, fallbackIcon) {
    const src = getUnitThumbnail(unitId);
    if (src) return `<img class="unit-thumb" src="${src}" alt="${unitId}" width="42" height="42">`;
    return `<span class="unit-thumb-fallback">${fallbackIcon || "⚔️"}</span>`;
  }

  function renderCostChips(city, cost, popFree, durationSec = cost.durationSec) {
    const wOk = city.resources.wood >= cost.wood;
    const sOk = city.resources.stone >= cost.stone;
    const gOk = city.resources.silver >= cost.silver;
    const pOk = popFree >= (cost.pop || 0);

    return `
      <div class="cost-row">
        ${cost.wood > 0 ? `<span class="cost-chip ${wOk ? "sufficient" : "insufficient"}">🪵 ${cost.wood}</span>` : ""}
        ${cost.stone > 0 ? `<span class="cost-chip ${sOk ? "sufficient" : "insufficient"}">🪨 ${cost.stone}</span>` : ""}
        ${cost.silver > 0 ? `<span class="cost-chip ${gOk ? "sufficient" : "insufficient"}">🪙 ${cost.silver}</span>` : ""}
        ${cost.pop > 0 ? `<span class="cost-chip ${pOk ? "sufficient" : "insufficient"}">👥 ${cost.pop}</span>` : ""}
        ${durationSec ? `<span class="cost-chip">⏱ ${formatDuration(durationSec)}</span>` : ""}
      </div>
    `;
  }

  function renderBuildQueueSection(city, now) {
    if (city.buildQueue.length === 0) return "";
    const itemsHtml = city.buildQueue
      .map((item, idx) => {
        const def = BUILDING_DEFS[item.buildingId];
        const totalMs = item.durationSec * 1000;
        const elapsed = Math.max(0, now - item.startedAt);
        const pct = idx === 0 ? Math.min(100, Math.round((elapsed / totalMs) * 100)) : 0;
        const status = idx === 0 ? formatLeft(item.finishesAt - now) : "Queued";
        return `
          <div class="queue-item">
            <div class="queue-item-top">
              <span>${def.icon} ${def.name} → Lv. ${item.targetLevel}</span>
              <span>
                ${status}
                <button class="btn-cancel" data-cancel-build="${idx}">Cancel</button>
              </span>
            </div>
            <div class="progress-track">
              <div class="progress-fill" style="width:${pct}%"></div>
            </div>
          </div>
        `;
      })
      .join("");

    return `
      <div class="queue-section">
        <div class="section-label">Construction Queue (${city.buildQueue.length}/${MAX_BUILD_QUEUE})</div>
        ${itemsHtml}
      </div>
    `;
  }

  function renderRecruitQueueSection(city, now) {
    if (city.recruitQueue.length === 0) return "";
    const itemsHtml = city.recruitQueue
      .map((item, idx) => {
        const uDef = UNIT_DEFS[item.unitId];
        const unitMs = item.unitTimeSec * 1000;
        const elapsed = Math.max(0, unitMs - Math.max(0, item.nextUnitAt - now));
        const pct = idx === 0 ? Math.min(100, Math.round((elapsed / unitMs) * 100)) : 0;
        const status = idx === 0 ? `Next: ${formatLeft(item.nextUnitAt - now)}` : "Queued";
        return `
          <div class="queue-item">
            <div class="queue-item-top">
              <span>${uDef.icon} ${uDef.name} ×${item.remaining}</span>
              <span>
                ${status}
                <button class="btn-cancel" data-cancel-recruit="${idx}">Cancel</button>
              </span>
            </div>
            <div class="progress-track">
              <div class="progress-fill" style="width:${pct}%"></div>
            </div>
          </div>
        `;
      })
      .join("");

    return `
      <div class="queue-section">
        <div class="section-label">Training Queue (${city.recruitQueue.length}/${MAX_RECRUIT_QUEUE})</div>
        ${itemsHtml}
      </div>
    `;
  }

  function renderBuildingBody(city, buildingId, now) {
    const def = BUILDING_DEFS[buildingId];
    const curLvl = city.buildings[buildingId]?.level ?? 0;
    const effLvl = getEffectiveLevel(city, buildingId);
    const nextLvl = effLvl + 1;
    const isMax = nextLvl > def.maxLevel;
    const cost = isMax ? null : getUpgradeCost(city, buildingId, nextLvl);
    const pop = getPopulationStats(city, store.getState());
    const req = checkBuildingRequirements(city, buildingId);
    const queueFull = city.buildQueue.length >= MAX_BUILD_QUEUE;
    const affordable =
      !isMax && req.met && !queueFull && canAfford(city.resources, cost) && pop.free >= cost.pop;

    return `
      <p class="building-desc">${def.description}</p>
      <div class="stat-grid">
        <div class="stat-box">
          <div class="stat-label">Current Effect</div>
          <div class="stat-value">${def.effectSummary(curLvl)}</div>
        </div>
        <div class="stat-box">
          <div class="stat-label">${isMax ? "Status" : `At Level ${nextLvl}`}</div>
          <div class="stat-value">${isMax ? "Max Level" : def.effectSummary(nextLvl)}</div>
        </div>
      </div>
      ${
        buildingId === "cave" && curLvl > 0
          ? `<div class="queue-section">
              <div class="section-label">Hidden Vault: 🪙 ${city.caveSilver || 0} / ${getCaveCap(city) === Infinity ? "∞" : getCaveCap(city)}</div>
              <div class="popup-actions">
                <button class="btn-train" data-store-cave="100">Hide +100 🪙</button>
                <button class="btn-train" data-store-cave="500">Hide +500 🪙</button>
              </div>
            </div>`
          : ""
      }
      ${
        !req.met
          ? `<div class="badge-locked">Requires: ${req.missing.map((m) => `${m.name} Lv.${m.need}`).join(", ")}</div>`
          : ""
      }
      ${renderBuildQueueSection(city, now)}
      ${
        isMax
          ? ""
          : `
        <div>
          <div class="section-label" style="margin-bottom:6px">
            ${curLvl === 0 ? "Construction Cost" : `Upgrade to Level ${nextLvl}`}
          </div>
          ${renderCostChips(city, cost, pop.free)}
        </div>
      `
      }
      <div class="popup-actions">
        ${
          isMax
            ? ""
            : `<button class="btn-primary" data-upgrade="${buildingId}" ${affordable ? "" : "disabled"}>
                ${
                  queueFull
                    ? "Queue Full"
                    : curLvl === 0
                    ? `Build ${def.name} (Lv. 1)`
                    : `Upgrade to Lv. ${nextLvl}`
                }
              </button>`
        }
        <button class="btn-secondary" data-open-senate="true">🏛️ Senate</button>
      </div>
    `;
  }

  function renderBuildingView(city, buildingId, now) {
    const def = BUILDING_DEFS[buildingId];
    if (!def) return;
    const curLvl = city.buildings[buildingId]?.level ?? 0;
    const effLvl = getEffectiveLevel(city, buildingId);
    card.innerHTML = `
      <div class="popup-header">
        <div class="popup-title-wrap">
          <span class="popup-icon">${def.icon}</span>
          <div>
            <h2 class="popup-title">${def.name}</h2>
            <div class="popup-subtitle">Level ${curLvl} / ${def.maxLevel} · ${getBuildingEra(curLvl).name}${effLvl > curLvl ? ` (upgrading → ${effLvl})` : ""}</div>
          </div>
        </div>
        <button class="btn-close" data-close="true" aria-label="Close">✕</button>
      </div>
      <div class="popup-body">
        ${renderBuildingBody(city, buildingId, now)}
      </div>
    `;
  }

  function unitCounterBadgesHtml(unitId) {
    const p = getUnitCounterProfile(unitId);
    if (!p) return "";
    const sMeta = ATTACK_TYPE_META[p.strongDef];
    const wMeta = ATTACK_TYPE_META[p.weakDef];
    return `<div class="counter-badges">
      <span class="ctr-chip ctr-atk">${p.attackMeta.icon} ${p.attackMeta.label} ${p.attack}</span>
      <span class="ctr-chip ctr-strong">🛡️ Strong vs ${sMeta.icon}${sMeta.label} (${p.defense[p.strongDef]})</span>
      <span class="ctr-chip ctr-weak">⚠️ Weak vs ${wMeta.icon}${wMeta.label} (${p.defense[p.weakDef]})</span>
    </div>`;
  }

  function renderBarracksView(city, tab, now) {
    const curLvl = city.buildings.barracks?.level ?? 0;
    const pop = getPopulationStats(city, store.getState());
    const totalArmy = getTotalArmyCount(city, "land");
    const queueFull = city.recruitQueue.length >= MAX_RECRUIT_QUEUE;

    const rosterHtml = LAND_UNIT_ORDER.map((id) => {
      const u = UNIT_DEFS[id];
      const owned = city.units[id] || 0;
      return `<span class="roster-chip">${u.icon} ${u.name}: <strong>${owned}</strong></span>`;
    }).join("");

    const unitsHtml = LAND_UNIT_ORDER.map((id) => {
      const u = UNIT_DEFS[id];
      const owned = city.units[id] || 0;
      const unlocked = curLvl >= u.minBarracks;
      const timeSec = getRecruitTimeSec(city, id);
      const cost1 = getRecruitCost(id, 1);
      const cost5 = getRecruitCost(id, 5);
      const can1 = unlocked && !queueFull && canAfford(city.resources, cost1) && pop.free >= cost1.pop;
      const can5 = unlocked && !queueFull && canAfford(city.resources, cost5) && pop.free >= cost5.pop;

      return `
        <div class="unit-card">
          <div class="unit-card-top">
            <div>
              <div class="senate-row-name unit-name-row">${unitThumbHtml(id, u.icon)}<span>${u.name} <span class="senate-row-lvl">(Owned: ${owned})</span></span></div>
              ${unitCounterBadgesHtml(id)}
              <div class="unit-stats-line">
                <span>DEF 🔨${u.defense.blunt} · 🗡️${u.defense.sharp} · 🏹${u.defense.distance}</span>
                <span>SPD ${u.speed} · Loot ${u.loot}</span>
              </div>
            </div>
            <div class="unit-actions">
              ${
                unlocked
                  ? `
                    <button class="btn-train" data-recruit="${id}" data-count="1" ${can1 ? "" : "disabled"}>+1</button>
                    <button class="btn-train" data-recruit="${id}" data-count="5" ${can5 ? "" : "disabled"}>+5</button>
                  `
                  : `<span class="badge-locked">Barracks Lv.${u.minBarracks}</span>`
              }
            </div>
          </div>
          ${renderCostChips(city, cost1, pop.free, timeSec)}
        </div>
      `;
    }).join("");

    card.innerHTML = `
      <div class="popup-header">
        <div class="popup-title-wrap">
          <span class="popup-icon">🛡️</span>
          <div>
            <h2 class="popup-title">Barracks &amp; Army Roster</h2>
            <div class="popup-subtitle">Level ${curLvl} · ${totalArmy} land troops · ${pop.free} free pop</div>
          </div>
        </div>
        <button class="btn-close" data-close="true" aria-label="Close">✕</button>
      </div>
      <div class="popup-body">
        <div class="tab-bar">
          <button class="tab-btn ${tab === "recruit" ? "active" : ""}" data-barracks-tab="recruit">⚔️ Recruit &amp; Roster</button>
          <button class="tab-btn ${tab === "upgrade" ? "active" : ""}" data-barracks-tab="upgrade">🔨 Upgrade Barracks</button>
        </div>
        ${
          tab === "upgrade"
            ? renderBuildingBody(city, "barracks", now)
            : `
              <div>
                <div class="section-label" style="margin-bottom:6px">Current Garrison</div>
                <div class="roster-strip">${rosterHtml}</div>
              </div>
              ${renderRecruitQueueSection(city, now)}
              <div class="section-label">Recruit Land Units</div>
              <div class="senate-list">${unitsHtml}</div>
            `
        }
      </div>
    `;
  }

  function renderNavalQueueSection(city, now) {
    if (!city.navalQueue || city.navalQueue.length === 0) return "";
    const itemsHtml = city.navalQueue
      .map((item, idx) => {
        const uDef = UNIT_DEFS[item.unitId];
        const unitMs = item.unitTimeSec * 1000;
        const elapsed = Math.max(0, unitMs - Math.max(0, item.nextUnitAt - now));
        const pct = idx === 0 ? Math.min(100, Math.round((elapsed / unitMs) * 100)) : 0;
        const status = idx === 0 ? `Next: ${formatLeft(item.nextUnitAt - now)}` : "Queued";
        return `
          <div class="queue-item">
            <div class="queue-item-top">
              <span>${uDef.icon} ${uDef.name} ×${item.remaining}</span>
              <span>
                ${status}
                <button class="btn-cancel" data-cancel-ship="${idx}">Cancel</button>
              </span>
            </div>
            <div class="progress-track">
              <div class="progress-fill" style="width:${pct}%"></div>
            </div>
          </div>
        `;
      })
      .join("");
    return `
      <div class="queue-section">
        <div class="section-label">Shipyard Queue (${city.navalQueue.length}/${MAX_RECRUIT_QUEUE})</div>
        ${itemsHtml}
      </div>
    `;
  }

  function renderHarborView(city, tab, now) {
    const curLvl = city.buildings.harbor?.level ?? 0;
    const pop = getPopulationStats(city, store.getState());
    const totalNavy = getTotalArmyCount(city, "naval");
    const queueFull = (city.navalQueue?.length || 0) >= MAX_RECRUIT_QUEUE;

    const rosterHtml = NAVAL_UNIT_ORDER.map((id) => {
      const u = UNIT_DEFS[id];
      const owned = city.units[id] || 0;
      return `<span class="roster-chip">${u.icon} ${u.name}: <strong>${owned}</strong></span>`;
    }).join("");

    const shipsHtml = NAVAL_UNIT_ORDER.map((id) => {
      const u = UNIT_DEFS[id];
      const owned = city.units[id] || 0;
      const unlocked = curLvl >= u.minHarbor;
      const timeSec = getShipTimeSec(city, id);
      const cost1 = getRecruitCost(id, 1);
      const cost3 = getRecruitCost(id, 3);
      const can1 = unlocked && !queueFull && canAfford(city.resources, cost1) && pop.free >= cost1.pop;
      const can3 = unlocked && !queueFull && canAfford(city.resources, cost3) && pop.free >= cost3.pop;

      return `
        <div class="unit-card">
          <div class="unit-card-top">
            <div>
              <div class="senate-row-name unit-name-row">${unitThumbHtml(id, u.icon)}<span>${u.name} <span class="senate-row-lvl">(Fleet: ${owned})</span></span></div>
              <div class="unit-stats-line">
                <span>ATK ${u.attack} · DEF ${u.defense.naval}</span>
                <span>SPD ${u.speed}${u.capacity ? ` · Carries ${u.capacity} troops` : ""}</span>
              </div>
            </div>
            <div class="unit-actions">
              ${
                unlocked
                  ? `
                    <button class="btn-train" data-build-ship="${id}" data-count="1" ${can1 ? "" : "disabled"}>+1</button>
                    <button class="btn-train" data-build-ship="${id}" data-count="3" ${can3 ? "" : "disabled"}>+3</button>
                  `
                  : `<span class="badge-locked">Harbor Lv.${u.minHarbor}</span>`
              }
            </div>
          </div>
          ${renderCostChips(city, cost1, pop.free, timeSec)}
        </div>
      `;
    }).join("");

    card.innerHTML = `
      <div class="popup-header">
        <div class="popup-title-wrap">
          <span class="popup-icon">⚓</span>
          <div>
            <h2 class="popup-title">Harbor &amp; Navy Shipyard</h2>
            <div class="popup-subtitle">Level ${curLvl} · ${totalNavy} ships · ${pop.free} free pop</div>
          </div>
        </div>
        <button class="btn-close" data-close="true" aria-label="Close">✕</button>
      </div>
      <div class="popup-body">
        <div class="tab-bar">
          <button class="tab-btn ${tab === "ships" ? "active" : ""}" data-harbor-tab="ships">⛵ Build Fleet</button>
          <button class="tab-btn ${tab === "upgrade" ? "active" : ""}" data-harbor-tab="upgrade">🔨 Upgrade Harbor</button>
        </div>
        ${
          tab === "upgrade"
            ? renderBuildingBody(city, "harbor", now)
            : `
              <div>
                <div class="section-label" style="margin-bottom:6px">Docked Fleet</div>
                <div class="roster-strip">${rosterHtml}</div>
              </div>
              ${renderNavalQueueSection(city, now)}
              <div class="section-label">Construct Vessels</div>
              <div class="senate-list">${shipsHtml}</div>
            `
        }
      </div>
    `;
  }

  function renderAcademyView(city, tab, now) {
    const curLvl = city.buildings.academy?.level ?? 0;
    const rp = getResearchPoints(city);
    const qHtml =
      city.researchQueue.length > 0
        ? `<div class="queue-section">
            <div class="section-label">Active Research (${city.researchQueue.length}/2)</div>
            ${city.researchQueue
              .map((q, idx) => {
                const d = RESEARCH_DEFS[q.techId];
                const pct = idx === 0 ? Math.min(100, Math.round(((now - q.startedAt) / (q.durationSec * 1000)) * 100)) : 0;
                return `<div class="queue-item">
                  <div class="queue-item-top"><span>${d.icon} ${d.name}</span><span>${idx === 0 ? formatLeft(q.finishesAt - now) : "Queued"}</span></div>
                  <div class="progress-track"><div class="progress-fill" style="width:${pct}%"></div></div>
                </div>`;
              })
              .join("")}
          </div>`
        : "";

    const techsHtml = `<div class="tech-tree">` + RESEARCH_BRANCHES.map((br) => {
      const ids = RESEARCH_ORDER.filter((id) => RESEARCH_DEFS[id].branch === br.id);
      return `<div class="tech-branch"><div class="tech-branch-title">${br.icon} ${br.name}</div>` + ids.map((id) => {
        const t = RESEARCH_DEFS[id];
        const done = Boolean(city.researched[id]);
        const queued = city.researchQueue.some((q) => q.techId === id);
        const unlocked = curLvl >= t.minAcademy;
        const missing = (t.requires || []).filter((r) => !city.researched[r]);
        const canDo = !done && !queued && unlocked && missing.length === 0 && rp.free >= t.rpCost && canAfford(city.resources, t.cost) && city.researchQueue.length < 2;
        const reqText = (t.requires || []).length ? `<div class="tech-req">Needs: ${t.requires.map((r) => (city.researched[r] ? "✅ " : "🔒 ") + RESEARCH_DEFS[r].name).join(", ")}</div>` : "";
        return `<div class="tech-node ${done ? "done" : unlocked && !missing.length ? "open" : "locked"}">
          <div class="tech-node-name">${t.icon} ${t.name}</div>
          <div class="tech-node-desc">${t.description}</div>
          <div class="tech-node-meta">Academy Lv.${t.minAcademy} · ${t.rpCost} RP</div>
          ${reqText}
          ${done ? `<span class="roster-chip">✅ Done</span>` : queued ? `<span class="roster-chip">⏳ Studying</span>` : !unlocked ? `<span class="badge-locked">Academy Lv.${t.minAcademy}</span>` : missing.length ? `<span class="badge-locked">Needs ${RESEARCH_DEFS[missing[0]].name}</span>` : `<button class="btn-train" data-research="${id}" ${canDo ? "" : "disabled"}>Research</button>`}
          ${done ? "" : renderCostChips(city, t.cost, 999, t.durationSec)}
        </div>`;
      }).join(`<div class="tech-link">│</div>`) + `</div>`;
    }).join("") + `</div>`;

    card.innerHTML = `
      <div class="popup-header">
        <div class="popup-title-wrap">
          <span class="popup-icon">📜</span>
          <div>
            <h2 class="popup-title">Academy &amp; Research</h2>
            <div class="popup-subtitle">Level ${curLvl} · ${rp.free}/${rp.total} Research Points free</div>
          </div>
        </div>
        <button class="btn-close" data-close="true" aria-label="Close">✕</button>
      </div>
      <div class="popup-body">
        <div class="tab-bar">
          <button class="tab-btn ${tab === "tech" ? "active" : ""}" data-academy-tab="tech">📜 Tech Tree</button>
          <button class="tab-btn ${tab === "upgrade" ? "active" : ""}" data-academy-tab="upgrade">🔨 Upgrade Academy</button>
        </div>
        ${tab === "upgrade" ? renderBuildingBody(city, "academy", now) : `${qHtml}<div class="senate-list">${techsHtml}</div>`}
      </div>
    `;
  }

  function renderTempleView(city, tab, now) {
    const curLvl = city.buildings.temple?.level ?? 0;
    const patron = city.god ? GOD_DEFS[city.god] : null;
    const favor = Math.floor(city.favor || 0);
    const rate = getFavorRatePerMin(city);
    const pop = getPopulationStats(city, store.getState());

    const godsGrid = GOD_ORDER.map((id) => {
      const g = GOD_DEFS[id];
      const active = city.god === id;
      return `
        <div class="unit-card">
          <div class="unit-card-top">
            <div>
              <div class="senate-row-name">${g.icon} ${g.name} <span class="senate-row-lvl">${g.title}</span></div>
              <div class="senate-row-effect">${g.description}</div>
            </div>
            <button class="btn-train" data-choose-god="${id}" ${active ? "disabled" : ""}>
              ${active ? "Worshipped" : "Worship"}
            </button>
          </div>
        </div>
      `;
    }).join("");

    let spellsHtml = "";
    if (patron) {
      const myth = MYTH_UNIT_DEFS[patron.mythUnit];
      const canMyth =
        favor >= myth.favorCost && canAfford(city.resources, myth.cost) && pop.free >= myth.pop;
      spellsHtml = `
        <div class="section-label">Divine Spells of ${patron.name}</div>
        <div class="senate-list">
          ${patron.spells
            .map((sp) => {
              const canCast = favor >= sp.favorCost;
              return `
                <div class="unit-card">
                  <div class="unit-card-top">
                    <div>
                      <div class="senate-row-name">${sp.icon} ${sp.name} <span class="senate-row-lvl">(⚡ ${sp.favorCost} Favor)</span></div>
                      <div class="senate-row-effect">${sp.description}</div>
                    </div>
                    <button class="btn-train" data-cast-spell="${sp.id}" ${canCast ? "" : "disabled"}>Cast</button>
                  </div>
                </div>
              `;
            })
            .join("")}
        </div>
        <div class="section-label">Mythical Unit</div>
        <div class="unit-card">
          <div class="unit-card-top">
            <div>
              <div class="senate-row-name">${myth.icon} ${myth.name} <span class="senate-row-lvl">(Owned: ${city.units[myth.id] || 0})</span></div>
              <div class="senate-row-effect">${myth.description}</div>
              <div class="unit-stats-line"><span>ATK ${myth.attack}</span><span>⚡ ${myth.favorCost} Favor</span><span>👥 ${myth.pop}</span></div>
            </div>
            <button class="btn-train" data-recruit-myth="${myth.id}" ${canMyth ? "" : "disabled"}>Summon</button>
          </div>
          ${renderCostChips(city, myth.cost, pop.free, myth.trainTimeSec)}
        </div>
      `;
    }

    card.innerHTML = `
      <div class="popup-header">
        <div class="popup-title-wrap">
          <span class="popup-icon">${patron ? patron.icon : "⚡"}</span>
          <div>
            <h2 class="popup-title">Temple of Olympus</h2>
            <div class="popup-subtitle">Level ${curLvl} · ${patron ? `${patron.name} · ⚡ ${favor}/500 (+${rate}/m)` : "Choose a Patron God"}</div>
          </div>
        </div>
        <button class="btn-close" data-close="true" aria-label="Close">✕</button>
      </div>
      <div class="popup-body">
        <div class="tab-bar">
          <button class="tab-btn ${tab === "worship" ? "active" : ""}" data-temple-tab="worship">⚡ Gods &amp; Spells</button>
          <button class="tab-btn ${tab === "upgrade" ? "active" : ""}" data-temple-tab="upgrade">🔨 Upgrade Temple</button>
        </div>
        ${
          tab === "upgrade"
            ? renderBuildingBody(city, "temple", now)
            : `${spellsHtml}<div class="section-label">Pantheon</div><div class="senate-list">${godsGrid}</div>`
        }
      </div>
    `;
  }



  const RES_META = {
    wood: { icon: "🪵", label: "Wood" },
    stone: { icon: "🪨", label: "Stone" },
    silver: { icon: "🪙", label: "Silver" },
  };
  function formatVillageTrade(v) {
    const tr = v.trade || { give: "wood", receive: "stone" };
    const ratio = getVillageTradeRatio(v);
    const g = RES_META[tr.give] || RES_META.wood;
    const r = RES_META[tr.receive] || RES_META.stone;
    return { give: tr.give, receive: tr.receive, ratio, giveIcon: g.icon, giveLabel: g.label, recIcon: r.icon, recLabel: r.label, receivePer100: Math.round(100 * ratio) };
  }

  function villageUpgradeHtml(state, v, now) {
    const cur = getVillageLevelDef(v.level);
    const next = getVillageUpgradeCost(v.level);
    const allowed = canUpgradeVillage(state, v);
    const delivery = getVillageDelivery(state, v, getActiveCity(state));
    const city = delivery.city;
    const demandNow = Math.round(35 * v.level * cur.demandMult);
    const benefits = `Demand ${demandNow} of each resource · Trade 100 → ${Math.round(100 * cur.tradeRatio)} · Storage ${cur.storage} · Mood +${cur.moodPerMin}/min`;
    let action = "";
    if (v.upgrade) {
      const left = Math.max(0, Math.ceil((v.upgrade.arrivesAt - now) / 1000));
      action = `<p class="building-desc">Supplies are on the way. Level ${v.upgrade.targetLevel} arrives in ${left}s.</p>`;
    } else if (!next) {
      action = `<p class="building-desc">This village is fully upgraded.</p>`;
    } else {
      const afford = canAfford(city.resources, next.cost);
      const nb = getVillageLevelDef(v.level + 1);
      action = `
        <div class="senate-row-effect">Next: Lv.${v.level + 1} · 🪵${next.cost.wood} 🪨${next.cost.stone} 🪙${next.cost.silver} · ${formatDuration(next.durationSec + delivery.travelSec)} delivery</div>
        <div class="senate-row-effect">Then: Demand ${Math.round(35 * (v.level + 1) * nb.demandMult)} · Trade 100 → ${Math.round(100 * nb.tradeRatio)} · Storage ${nb.storage} · Mood +${nb.moodPerMin}/min</div>
        <div class="popup-actions">
          <button class="btn-primary" data-village-upgrade="${v.id}" ${allowed && afford ? "" : "disabled"}>⬆️ Upgrade to Lv.${v.level + 1}</button>
        </div>
        ${allowed ? "" : `<p class="building-desc">You can only upgrade a village you control.</p>`}
      `;
    }
    return `
      <div class="unit-card">
        <div class="senate-row-name">Level ${v.level} / ${VILLAGE_MAX_LEVEL}</div>
        <div class="senate-row-effect">${benefits}</div>
        ${action}
      </div>`;
  }

  function reputationNote(state, cost) {
    const have = Math.floor(Math.max(0, Number(state.reputation) || 0));
    if (have >= cost) return `<p class="building-desc">Reputation ${have} / ${cost}.</p>`;
    return `<p class="building-desc">Not enough reputation (${have}/${cost}). Earn reputation by defeating enemy troops.</p>`;
  }

  function villageControlHtml(state, v) {
    const city = getActiveCity(state);
    const unlockedOnIsland = countUnlockedVillagesOnIsland(state, v.islandId);
    const tr = formatVillageTrade(v);
    const delivery = getVillageDelivery(state, v, city);
    const island = (state.world?.islands || []).find((i) => i.id === v.islandId);
    const tradeCard =
      '<div class="unit-card" style="border-color:rgba(245,200,110,0.45);background:rgba(245,200,110,0.08)">' +
      '<div class="senate-row-name">⚖️ Unique Village Trade</div>' +
      '<div class="senate-row-effect">Give <strong>100 ' + tr.giveIcon + ' ' + tr.giveLabel + '</strong> → Receive <strong>' + tr.receivePer100 + ' ' + tr.recIcon + ' ' + tr.recLabel + '</strong> (ratio 1:' + tr.ratio.toFixed(2) + ')</div>' +
      '</div>';

    let deliveryCard = "";
    if (delivery.remote) {
      const pending = (state.movements || []).filter((m) => m.kind === "villageDelivery" && m.villageId === v.id);
      deliveryCard =
        '<div class="unit-card"><div class="senate-row-name">⛵ Sea delivery · ' + (island ? island.name : "Other island") + '</div>' +
        '<div class="senate-row-effect">Served by your nearest city, <strong>' + (delivery.city?.name || "your city") + '</strong>. ' +
        'Tribute arrives in ' + formatDuration(delivery.travelSec) + '; traded goods return in ' + formatDuration(delivery.travelSec * 2) + '.</div>' +
        pending.map((m) => '<div class="senate-row-effect">🚢 ' + (m.purpose === "trade" ? "Trade goods" : "Tribute") + ' arriving in ' + formatLeft(Math.max(0, m.arrivesAt - Date.now())) + '</div>').join("") +
        '</div>';
    }

    if (controlsVillage(state, v)) {
      const label = state.takenOverVillages?.[v.id]
        ? "✅ Taken over by you"
        : "✅ Unlocked by you (" + unlockedOnIsland + "/" + VILLAGES_PER_ISLAND + " on this island)";
      return tradeCard + '<div class="senate-row-effect" style="margin-top:4px">' + label + '</div>' + deliveryCard;
    }

    const local = ownsCityOnIsland(state, v.islandId);
    if (!local) {
      const repCost = villageClaimCost(state);
      const haveRep = Math.max(0, Number(state.reputation) || 0);
      const defended = (v.defenders || 0) > 0;
      const heldByOther = Boolean(v.takenOverBy && String(v.takenOverBy).startsWith("player:"));
      const canTakeover = !defended && !heldByOther && haveRep >= repCost;
      const count = countTakenOverVillages(state);
      return tradeCard +
        '<div class="unit-card"><div class="senate-row-name">🏛️ Reputation Take-Over</div>' +
        '<div class="senate-row-effect">You have no city on ' + (island ? island.name : "this island") + '. Reputation takes over villages on other islands.</div>' +
        (heldByOther
          ? '<p class="building-desc">' + villageOwnerLabel(state, { ...v, owner: v.takenOverBy }) + ' has already taken over this village.</p>'
          : '<p class="building-desc">' + (defended
            ? '🛡️ Protected by ' + v.defenders + ' defenders. Win a raid to clear them before taking over.'
            : '✅ Unprotected. You can take over this village now.') + '</p>') +
        reputationNote(state, repCost) +
        '<div class="senate-row-effect">You have taken over ' + count + ' remote village' + (count === 1 ? '' : 's') + '. Each further take-over costs ' + VILLAGE_CLAIM.perControlled + ' more reputation.</div>' +
        '<div class="popup-actions"><button class="btn-primary" data-village-takeover="' + v.id + '" ' + (canTakeover ? '' : 'disabled') + '>Take over (' + repCost + ' reputation)</button></div>' +
        '</div>' + deliveryCard;
    }

    const uCost = villageUnlockCost(state, v.islandId);
    const affordRes = uCost.isFree || canAfford(city.resources, uCost);
    const haveRep = Math.max(0, Number(state.reputation) || 0);
    const affordRep = uCost.reputation <= 0 || haveRep >= uCost.reputation;
    const canUnlock = local && affordRes && affordRep;
    const costLabel = uCost.isFree
      ? "FREE (1st village on island)"
      : "🪵" + uCost.wood + " 🪨" + uCost.stone + " 🪙" + uCost.silver + (uCost.reputation > 0 ? " + " + uCost.reputation + " Rep" : "");

    return tradeCard +
      '<div class="unit-card"><div class="senate-row-name">🔒 Unlock Village (' + unlockedOnIsland + '/' + VILLAGES_PER_ISLAND + ' on this island)</div>' +
      '<div class="senate-row-effect">Cost: <strong>' + costLabel + '</strong></div>' +
      '<div class="senate-row-effect">Villages on islands where you have a city unlock with resources only.</div>' +
      '<div class="popup-actions"><button class="btn-primary" data-unlock-village="' + v.id + '" ' + (canUnlock ? '' : 'disabled') + '>' +
      (uCost.isFree ? "✨ Unlock Village (FREE)" : "🏗️ Unlock Village (" + costLabel + ")") +
      '</button></div></div>';
  }

  function renderVillageSpotView(state, spotId) {
    const spot = state.world?.villageSpots?.find((s) => s.id === spotId);
    if (!spot) return;
    const cost = villageClaimCost(state);
    const have = Math.max(0, Number(state.reputation) || 0);
    const local = ownsCityOnIsland(state, spot.islandId);
    const taken = Boolean(spot.claimedBy);
    const can = !taken && local && have >= cost;
    card.innerHTML = `
      <div class="popup-header">
        <div class="popup-title-wrap">
          <span class="popup-icon">🏕️</span>
          <div>
            <h2 class="popup-title">${spot.name}</h2>
            <div class="popup-subtitle">${taken ? "Village founded here" : "Empty village spot"}</div>
          </div>
        </div>
        <button class="btn-close" data-close="true" aria-label="Close">✕</button>
      </div>
      <div class="popup-body">
        <p class="building-desc">Unlock existing farming villages with resources on islands where you have a city.</p>
        ${local ? "" : `<p class="building-desc">You can only found a village on an island where you own a city.</p>`}
        ${reputationNote(state, cost)}
        <div class="popup-actions">
          <button class="btn-primary" data-found-village="${spot.id}" ${can ? "" : "disabled"}>Found village (${cost} reputation)</button>
        </div>
      </div>`;
  }

  function renderVillageView(state, villageId, sub, now) {
    const v = state.world?.villages?.find((x) => x.id === villageId);
    if (!v) return;
    const city = getActiveCity(state);
    const onCd = v.cooldownUntil > now;
    const cdText = onCd ? `Ready in ${formatLeft(v.cooldownUntil - now)}` : "Ready";

    if (sub === "raid") {
      const availLand = LAND_UNIT_ORDER.filter((id) => (city.units[id] || 0) > 0);
      const totalSelected = Object.values(raidDraft).reduce((a, b) => a + b, 0);
      const travelSec = Math.max(6, Math.min(14, computeTravelSec(city, v, raidDraft)));
      const rows = availLand.length === 0
        ? `<p class="building-desc">No land troops available! Recruit Swordsmen or Hoplites at your Barracks first.</p>`
        : availLand
            .map((id) => {
              const u = UNIT_DEFS[id];
              const max = city.units[id] || 0;
              const cur = Math.min(max, raidDraft[id] || 0);
              return `
                <div class="unit-card">
                  <div class="unit-card-top">
                    <div>
                      <div class="senate-row-name">${u.icon} ${u.name}</div>
                      <div class="senate-row-effect">Available: ${max} · ATK ${u.attack} · Loot ${u.loot}</div>
                    </div>
                    <div class="unit-actions">
                      <button class="btn-train" data-raid-adj="${id}:-1">−</button>
                      <strong style="min-width:26px;text-align:center">${cur}</strong>
                      <button class="btn-train" data-raid-adj="${id}:1">+</button>
                    </div>
                  </div>
                </div>
              `;
            })
            .join("");

      card.innerHTML = `
        <div class="popup-header">
          <div class="popup-title-wrap">
            <span class="popup-icon">⚔️</span>
            <div>
              <h2 class="popup-title">Raid ${v.name}</h2>
              <div class="popup-subtitle">⏱ Travel: ${travelSec}s each way · ${totalSelected} troops selected</div>
            </div>
          </div>
          <button class="btn-close" data-close="true" aria-label="Close">✕</button>
        </div>
        <div class="popup-body">
          <div class="senate-list">${rows}</div>
          <div class="popup-actions">
            <button class="btn-secondary" data-back-village="${v.id}">← Back</button>
            <button class="btn-primary" data-launch-vraid="${v.id}" ${totalSelected > 0 ? "" : "disabled"}>⚔️ Attack Now (${travelSec}s)</button>
          </div>
        </div>
      `;
      return;
    }

    card.innerHTML = `
      <div class="popup-header">
        <div class="popup-title-wrap">
          <span class="popup-icon">🏘️</span>
          <div>
            <h2 class="popup-title">${v.name}</h2>
            <div class="popup-subtitle">Farming Village Lv.${v.level} · Mood ${Math.round(v.mood)}% · ${cdText}</div>
          </div>
        </div>
        <button class="btn-close" data-close="true" aria-label="Close">✕</button>
      </div>
      <div class="popup-body">
        ${villageControlHtml(state, v)}
        ${controlsVillage(state, v) ? `
        <p class="building-desc">Demand tribute, raid for plunder, trade goods, or send resources to upgrade this village.</p>
        ${villageUpgradeHtml(state, v, now)}
        <div class="popup-actions">
          <button class="btn-primary" data-village-demand="${v.id}" ${onCd ? "disabled" : ""}>🌾 Demand</button>
          <button class="btn-primary" data-open-raid="${v.id}" style="background:linear-gradient(180deg,#d9534f,#a8322e);color:#fff">⚔️ Raid</button>
        </div>
        ${(() => {
          const tr = formatVillageTrade(v);
          return `
            <div class="section-label">Unique Trade (100 ${tr.giveIcon} → ${tr.receivePer100} ${tr.recIcon})</div>
            <div class="popup-actions">
              <button class="btn-primary" data-vtrade="${v.id}:${tr.give}:${tr.receive}">⚖️ Trade 100 ${tr.giveIcon} ${tr.giveLabel} → ${tr.receivePer100} ${tr.recIcon} ${tr.recLabel}</button>
            </div>`;
        })()}` : `
        <p class="building-desc">${(ownsCityOnIsland(state, v.islandId) ? "Unlock this village above to demand tribute, trade its unique resource offer, and upgrade it — or raid it for plunder." : "Once taken over, this village gives you tribute, its unique trade, and upgrades by sea delivery. Raid it to clear defenders or take plunder.")}</p>
        <div class="popup-actions">
          <button class="btn-primary" data-open-raid="${v.id}" style="background:linear-gradient(180deg,#d9534f,#a8322e);color:#fff">⚔️ Raid</button>
        </div>`}
      </div>
    `;
  }

  function renderQuestListView(state) {
    const all = getAllQuests(state);
    const doneCount = all.filter((q) => q.claimed).length;
    const rows = all
      .map(
        (q) => `
        <div class="unit-card">
          <div class="unit-card-top">
            <div>
              <div class="senate-row-name">${q.claimed ? "✅" : q.completed ? "✨" : "📜"} ${q.title}</div>
              <div class="senate-row-effect">${q.description}</div>
              <div class="senate-row-lvl">${q.progress} · 🪵${q.reward.wood} 🪨${q.reward.stone} 🪙${q.reward.silver}</div>
            </div>
            <div class="unit-actions">
              ${
                q.claimed
                  ? `<span class="roster-chip">Done</span>`
                  : q.completed
                  ? `<button class="btn-claim" data-claim-q="${q.id}">Claim</button>`
                  : `<button class="btn-train" data-guide-q="${q.id}">🎯 Guide</button>`
              }
            </div>
          </div>
        </div>
      `
      )
      .join("");

    card.innerHTML = `
      <div class="popup-header">
        <div class="popup-title-wrap">
          <span class="popup-icon">📋</span>
          <div>
            <h2 class="popup-title">Crotopia Quests</h2>
            <div class="popup-subtitle">${doneCount} / ${all.length} completed · Tap Guide to learn</div>
          </div>
        </div>
        <button class="btn-close" data-close="true" aria-label="Close">✕</button>
      </div>
      <div class="popup-body">${islandTraitHtml(state, isl.id)}<div class="colony-picker-tabs"><button class="btn-secondary" data-colony-picker="${canChooseStartingIsland(state) ? "start" : "colony"}">🏝️ Compare islands to settle</button></div><div class="senate-list">${rows}</div></div>
    `;
  }

  function renderRankingsView(state, tab) {
    const data = computeRankings(state, state.world?.rankings || null);
    const tabs = [
      { id: "players", icon: "👤", label: "Players" },
      { id: "alliances", icon: "🤝", label: "Alliances" },
      { id: "attackers", icon: "⚔️", label: "Attackers" },
      { id: "defenders", icon: "🛡️", label: "Defenders" },
      { id: "season", icon: "📅", label: "Weekly" },
      { id: "wonders", icon: "🏛️", label: "Wonders" },
    ];
    const tabHtml = tabs.map((t) =>
      '<button class="tab-btn ' + (tab === t.id ? "active" : "") + '" data-rank-tab="' + t.id +
      '" aria-pressed="' + (tab === t.id) + '"><span aria-hidden="true">' + t.icon + '</span><span>' + t.label + '</span></button>'
    ).join("");

    if (tab === "wonders") {
      renderWondersView(state, null, Date.now(), tabHtml);
      return;
    }
    const list = data[tab] || data.players;
    const visibleList = list.slice(0, 20).map((row, idx) => ({ row, rank: idx + 1 }));
    if (!visibleList.some((x) => x.row.isSelf)) {
      const selfIdx = list.findIndex((r) => r.isSelf);
      if (selfIdx >= 0) visibleList.push({ row: list[selfIdx], rank: selfIdx + 1 });
    }
    const rowsHtml = visibleList
      .map(({ row, rank }) => {
        const idx = rank - 1;
        const medal = idx === 0 ? "🥇" : idx === 1 ? "🥈" : idx === 2 ? "🥉" : `#${idx + 1}`;
        const val =
          tab === "attackers"
            ? `${row.attackPoints} FP`
            : tab === "defenders"
            ? `${row.defensePoints} FP`
            : tab === "season"
            ? `${row.seasonPoints} SP`
            : `${row.points} pts`;
        const repText = tab === "players" && row.reputation ? ` · 🌿 ${row.reputation}` : "";
        const sub =
          tab === "alliances"
            ? `${row.members} member${row.members === 1 ? "" : "s"} · ${row.cities} cit${row.cities === 1 ? "y" : "ies"}`
            : `${row.alliance !== "—" ? row.alliance + " · " : ""}${row.cities} cit${row.cities === 1 ? "y" : "ies"}${row.isRealPlayer ? " · Player" : " · AI"}`;
        return `
          <button class="rank-row ${row.isSelf ? "rank-row-self" : ""}" data-rank-jump="${row.targetCityId}:${row.x}:${row.z}">
            <span class="rank-pos">${medal}</span>
            <div class="rank-main">
              <div class="rank-name">${row.name}${row.isSelf ? " (You)" : ""}</div>
              <div class="rank-sub">${sub}${repText}</div>
            </div>
            <span class="rank-pts">${val}</span>
          </button>
        `;
      })
      .join("");

    card.innerHTML = `
      <div class="popup-header">
        <div class="popup-title-wrap">
          <span class="popup-icon">🏆</span>
          <div>
            <h2 class="popup-title">Crotopia Rankings</h2>
            <div class="popup-subtitle">${tab === "season" ? "Weekly Season 1 Leaderboard" : "Tap any row to view on World Map"}</div>
          </div>
        </div>
        <button class="btn-close" data-close="true" aria-label="Close">✕</button>
      </div>
      <div class="popup-body">
        <div class="tab-bar rank-tabs">${tabHtml}</div>
        <div class="senate-list">${rowsHtml || '<p class="building-desc">No rankings yet.</p>'}</div>
      </div>
    `;
  }

  function escapeWonderText(value) {
    return String(value ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  }

  function renderWondersView(state, focusWonderId, now, rankTabHtml = null) {
    const wState = state.wonders;
    const unlocked = !!wState?.unlocked;
    const winner = unlocked ? wState?.winner : null;
    const standings = unlocked ? getWonderStandings(state) : [];
    const tabs = rankTabHtml ? '<div class="tab-bar rank-tabs">' + rankTabHtml + "</div>" : "";

    if (!unlocked) {
      const p = getWonderUnlockProgress(state, now);
      const totalMin = Math.ceil(p.remainingMs / 60000);
      const days = Math.floor(totalMin / 1440);
      const hours = Math.floor((totalMin % 1440) / 60);
      const mins = totalMin % 60;
      const countdown = days > 0 ? days + "d " + hours + "h" : hours > 0 ? hours + "h " + mins + "m" : mins + "m";
      const pct = Math.min(100, Math.floor((p.topAlliancePoints / p.requiredPoints) * 100));
      const wonders = WONDER_DEFS.map((def) => {
        const isl = (state.world?.islands || []).find((i) => i.id === def.islandId);
        return '<div class="unit-card"><div class="senate-row-name">' + def.icon + " " + def.name +
          '</div><div class="senate-row-effect">' + (isl?.name || def.islandId) + " · Locked</div></div>";
      }).join("");
      card.innerHTML = [
        '<div class="popup-header"><div class="popup-title-wrap"><span class="popup-icon">🔒</span><div>',
        '<h2 class="popup-title">Wonders of the World</h2><div class="popup-subtitle">Age of Wonders locked</div>',
        '</div></div></div><button class="btn-close" data-close="true" aria-label="Close">✕</button></div>',
        '<div class="popup-body">', tabs,
        '<div class="unit-card wonder-lock" data-wonders-locked="true">',
        '<div class="senate-row-name">Unlocks in ' + countdown + "</div>",
        '<div class="building-desc">Wonders unlock after ' + Math.round(WONDER_CONFIG.unlockAfterMs / 86400000) +
          " days, or sooner if any alliance reaches " + p.requiredPoints.toLocaleString("en-US") + " points.</div>",
        '<div class="senate-row-lvl">Top alliance' + (p.topAllianceName ? " (" + escapeWonderText(p.topAllianceName) + ")" : "") +
          ": " + p.topAlliancePoints.toLocaleString("en-US") + " / " + p.requiredPoints.toLocaleString("en-US") + " points</div>",
        '<progress class="wonder-progress" max="100" value="' + pct + '" aria-label="Alliance points toward unlock"></progress>',
        '<div class="building-desc">No alliance can build Wonders until they unlock.</div>',
        "</div>",
        '<div class="section-label">The 7 Wonders</div><div class="senate-list">' + wonders + "</div></div>",
      ].join("");
      return;
    }

    const victoryHtml = winner
      ? '<div class="unit-card" style="border:2px solid #f7cf52;background:rgba(212,162,67,0.2)">' +
        '<div class="senate-row-name">👑 WORLD VICTORY — ' + escapeWonderText(winner.allianceName) + "!</div>" +
        '<div class="senate-row-effect">Completed ' + winner.wondersCompleted + " / " + WONDER_CONFIG.wondersToWin +
        " Wonders of the World and entered the Hall of Fame!</div></div>"
      : "";

    const hofHtml = (wState?.hallOfFame || []).length
      ? '<div class="section-label">🏛️ Hall of Fame</div><div class="senate-list">' + wState.hallOfFame.map((h) =>
          '<div class="unit-card"><div class="senate-row-name">👑 ' + escapeWonderText(h.allianceName) + " — " + escapeWonderText(h.worldName) +
          '</div><div class="senate-row-effect">' + h.wondersCompleted + " Wonders Completed</div></div>").join("") + "</div>"
      : "";

    // Include the player's alliance before its first donation so the live race is complete.
    const race = [...standings];
    const mine = state.social?.alliances?.[state.social?.playerAllianceId];
    if (mine && !race.some((r) => r.id === mine.id)) {
      race.push({ id: mine.id, name: mine.name, completed: 0, totalStages: 0, isSelf: true });
    }
    for (const row of race) {
      row.funding = Object.values(wState.sites).some((s) => s.ownerAllianceId === row.id &&
        (s.buildEndsAt || Object.values(s.donated || {}).some((n) => n > 0)));
    }
    const standingsHtml = race.length
      ? race.map((st, idx) =>
          '<div class="rank-row ' + (st.isSelf ? "rank-row-self" : "") + '"><span class="rank-pos">#' + (idx + 1) +
          '</span><div class="rank-main"><div class="rank-name">' + escapeWonderText(st.name) + (st.isSelf ? " (You)" : "") +
          '</div><div class="rank-sub">' + st.totalStages + (st.totalStages === 1 ? " stage built" : " stages built") + (st.funding ? " · contributing" : "") +
          '</div></div><span class="rank-pts">' + st.completed + " / " + WONDER_CONFIG.wondersToWin + " 🏆</span></div>"
        ).join("")
      : '<p class="building-desc">The race is open. No alliance has started a Wonder yet.</p>';

    const ordered = [...WONDER_DEFS].sort((a, b) => Number(b.id === focusWonderId) - Number(a.id === focusWonderId));
    const sitesHtml = ordered.map((def) => {
      const site = wState.sites[def.id];
      const done = site.stage >= WONDER_CONFIG.maxStage;
      const building = !!site.buildEndsAt && site.buildEndsAt > now;
      const cost = getWonderStageCost(site.stage + 1);
      const check = canDonateToWonder(state, def.id, now, state.world?.alliedWonderIslands || []);
      const isl = (state.world?.islands || []).find((i) => i.id === def.islandId);
      const isFocused = focusWonderId === def.id;
      const progress = done
        ? "✅ Completed (" + def.bonus + ")"
        : building
        ? "🔨 Building stage " + (site.stage + 1) + " · " + formatLeft(site.buildEndsAt - now)
        : winner
        ? "Race finished"
        : '<span class="wonder-costs"><span>🪵 ' + site.donated.wood + "/" + cost.wood + '</span><span>🪨 ' +
          site.donated.stone + "/" + cost.stone + '</span><span>🪙 ' + site.donated.silver + "/" + cost.silver + "</span></span>";
      return '<div class="unit-card" data-wonder-id="' + def.id + '" style="' + (isFocused ? "border:2px solid #f7cf52" : "") + '">' +
        '<div class="senate-row-name">' + def.icon + " " + def.name + "</div>" +
        '<div class="senate-row-effect">' + (isl?.name || def.islandId) + " · Stage " + site.stage + "/" + WONDER_CONFIG.maxStage +
        " · " + escapeWonderText(site.ownerAllianceName || "Unclaimed") + "</div>" +
        '<div class="senate-row-lvl">' + progress + "</div>" +
        (!done && !building && !winner && !check.ok ? '<div class="senate-row-effect">🔒 ' + escapeWonderText(check.error) + "</div>" : "") +
        '<div class="wonder-actions">' +
        (!done && !building && check.ok ? '<button class="btn-train wonder-donate" data-donate-wonder="' + def.id + '">Donate resources</button>' : "") +
        (isl ? '<button class="btn-train" data-rank-jump="wonder:' + isl.x + ":" + isl.z + '" aria-label="Show ' + def.name + ' on world map">🗺️ Map</button>' : "") +
        "</div></div>";
    }).join("");

    const city = getActiveCity(state);
    const debugHtml = wState.debug
      ? '<div class="unit-card wonder-debug" data-wonders-debug="true"><div class="senate-row-name">🧪 Debug mode</div>' +
        '<div class="building-desc">Separate test world. Your normal save is unchanged. ' +
        escapeWonderText(city.name) + " has 🪵 " + Math.floor(city.resources.wood).toLocaleString("en-US") +
        " · 🪨 " + Math.floor(city.resources.stone).toLocaleString("en-US") +
        " · 🪙 " + Math.floor(city.resources.silver).toLocaleString("en-US") + ".</div></div>"
      : "";

    card.innerHTML =
      '<div class="popup-header"><div class="popup-title-wrap"><span class="popup-icon">🏛️</span><div>' +
      '<h2 class="popup-title">Wonders of the World</h2><div class="popup-subtitle">' +
      (winner ? "World completed" : "✨ Age of Wonders Active · First to " + WONDER_CONFIG.wondersToWin + " wins!") +
      '</div></div></div><button class="btn-close" data-close="true" aria-label="Close">✕</button></div>' +
      '<div class="popup-body">' + tabs + debugHtml + victoryHtml +
      '<div class="section-label">Alliance Wonder Race</div><div class="senate-list">' + standingsHtml + "</div>" +
      '<div class="section-label">The 7 Wonders</div><div class="senate-list">' + sitesHtml + "</div>" +
      hofHtml + "</div>";
  }

  function renderRaidResultView(report) {
    if (!report) return;
    card.innerHTML = `
      <div class="popup-header">
        <div class="popup-title-wrap">
          <span class="popup-icon">${report.attackerWon ? "🏆" : "💀"}</span>
          <div>
            <h2 class="popup-title">${report.attackerWon ? "Raid Victory!" : "Raid Repelled"}</h2>
            <div class="popup-subtitle">${report.attackerName} vs ${report.defenderName} · Luck ${report.luckPct >= 0 ? "+" : ""}${report.luckPct}%</div>
          </div>
        </div>
        <button class="btn-close" data-close="true" aria-label="Close">✕</button>
      </div>
      <div class="popup-body">
        <div class="stat-grid">
          <div class="stat-box"><div class="stat-label">Plundered Loot</div><div class="stat-value">🪵${report.loot.wood} 🪨${report.loot.stone} 🪙${report.loot.silver}</div></div>
          <div class="stat-box"><div class="stat-label">Survivors Returning</div><div class="stat-value">${Object.values(report.survivors || {}).reduce((a, b) => a + b, 0)} troops</div></div>
          ${report.reputationGained ? `<div class="stat-box"><div class="stat-label">Reputation</div><div class="stat-value">+${report.reputationGained} reputation</div></div>` : ""}
        </div>
        <div class="popup-actions">
          <button class="btn-primary" data-close="true">Awesome!</button>
          <button class="btn-secondary" data-open-reports="true">📜 All Reports</button>
        </div>
      </div>
    `;
  }

  function renderTrainingAttackView(state) {
    const city = getActiveCity(state);
    const stage = getCurrentTrainingStage(state);
    const doneCount = state.training?.completed?.length || 0;
    const lastLesson = state.training?.lastLesson;

    if (!stage) {
      card.innerHTML = `
        <div class="popup-header">
          <div class="popup-title-wrap">
            <span class="popup-icon">🏆</span>
            <div>
              <h2 class="popup-title">Bandit Hold — Mastered!</h2>
              <div class="popup-subtitle">All ${TRAINING_STAGES.length} training battles complete</div>
            </div>
          </div>
          <button class="btn-close" data-close="true" aria-label="Close">✕</button>
        </div>
        <div class="popup-body">
          <div class="training-lesson">💡 ${lastLesson || "You have mastered unit counters! Conquer rival Polis across the Aegean."}</div>
        </div>
      `;
      return;
    }

    const analysis = analyzeGarrison(stage.garrison);
    const weakMeta = ATTACK_TYPE_META[analysis.weakestType];
    const strongMeta = ATTACK_TYPE_META[analysis.strongestType];
    const garrisonList = Object.entries(stage.garrison)
      .filter(([, c]) => c > 0)
      .map(([id, c]) => {
        const u = UNIT_DEFS[id];
        const p = getUnitCounterProfile(id);
        return `<div class="garrison-row">
          <span><b>${c} ${u.icon} ${u.name}</b></span>
          <span class="garrison-defs">DEF 🔨${p.defense.blunt} 🗡️${p.defense.sharp} 🏹${p.defense.distance} · <b class="weak-txt">Weak: ${ATTACK_TYPE_META[p.weakDef].icon}${ATTACK_TYPE_META[p.weakDef].label}</b></span>
        </div>`;
      }).join("");

    const garrisonSummary = Object.entries(stage.garrison)
      .filter(([, c]) => c > 0)
      .map(([id, c]) => `${c} ${c === 1 ? UNIT_DEFS[id].name : UNIT_DEFS[id].name.replace(/man$/, "men") + (UNIT_DEFS[id].name.endsWith("man") ? "" : "s")}`)
      .join(", ");

    const recSummary = Object.entries(stage.recommended || {})
      .map(([id, c]) => `${c} ${UNIT_DEFS[id].icon} ${UNIT_DEFS[id].name}`)
      .join(", ");

    const rw = stage.reward || {};
    const rewardParts = [];
    if (rw.wood) rewardParts.push(`🪵${rw.wood}`);
    if (rw.stone) rewardParts.push(`🪨${rw.stone}`);
    if (rw.silver) rewardParts.push(`🪙${rw.silver}`);
    if (rw.units) {
      for (const [u, c] of Object.entries(rw.units)) rewardParts.push(`+${c} ${UNIT_DEFS[u].icon} ${UNIT_DEFS[u].name}`);
    }
    if (rw.reputation) rewardParts.push(`+${rw.reputation} Rep`);

    const availRec = buildAvailableRecommended(stage, city.units);
    const pickerHtml = LAND_UNIT_ORDER.map((id) => {
      const u = UNIT_DEFS[id];
      const owned = city.units[id] || 0;
      const p = getUnitCounterProfile(id);
      const isCounter = p.attackType === analysis.weakestType;
      const defVal = availRec[id] || 0;
      return `<div class="train-unit-row ${isCounter ? "is-counter" : ""}">
        <div class="train-unit-info">
          <div class="train-unit-name">${u.icon} ${u.name} <span class="senate-row-lvl">(Have ${owned})</span> ${isCounter ? '<span class="ctr-chip ctr-strong">★ Counter</span>' : ""}</div>
          <div class="train-unit-meta">${p.attackMeta.icon} ${p.attackMeta.label} ATK ${p.attack} · 🛡️ ${ATTACK_TYPE_META[p.strongDef].icon}${p.defense[p.strongDef]} · ⚠️ ${ATTACK_TYPE_META[p.weakDef].icon}${p.defense[p.weakDef]}</div>
        </div>
        <input class="train-qty" type="number" min="0" max="${owned}" value="${defVal}" data-train-unit="${id}" ${owned <= 0 ? "disabled" : ""} />
      </div>`;
    }).join("");

    card.innerHTML = `
      <div class="popup-header">
        <div class="popup-title-wrap">
          <span class="popup-icon">⛺</span>
          <div>
            <h2 class="popup-title">Bandit Hold — Battle ${stage.stage}/${TRAINING_STAGES.length}</h2>
            <div class="popup-subtitle">${stage.title} · Wall Lv.${stage.wallLevel} · ${doneCount}/${TRAINING_STAGES.length} won</div>
          </div>
        </div>
        <button class="btn-close" data-close="true" aria-label="Close">✕</button>
      </div>
      <div class="popup-body">
        ${lastLesson ? `<div class="training-lesson">💡 ${lastLesson}</div>` : ""}
        <div class="training-box">
          <div class="section-label">Enemy Garrison: ${garrisonSummary}</div>
          ${garrisonList}
          <div class="training-hint">
            <b>Matchup Hint:</b> Weakest vs <b>${weakMeta.icon} ${weakMeta.label}</b> (def ${analysis.defenseTotals[analysis.weakestType]}), strongest vs ${strongMeta.icon} ${strongMeta.label} (${analysis.defenseTotals[analysis.strongestType]}).<br/>
            ${stage.hint}
          </div>
          <div class="training-rec">
            <b>Recommended Army:</b> ${recSummary}
            <button class="btn-secondary" style="padding:3px 8px;font-size:11px;margin-left:6px" data-fill-recommended="true">⚡ Fill</button>
          </div>
          <div class="training-reward"><b>Victory Reward:</b> ${rewardParts.join(" · ")}</div>
        </div>
        <div class="section-label" style="margin:6px 0 4px">Select Your Attacking Army</div>
        <div class="train-picker">${pickerHtml}</div>
        <div class="popup-actions" style="margin-top:8px">
          <button class="btn-primary" data-training-attack="true">⚔️ Launch Training Attack (~2m)</button>
        </div>
      </div>
    `;
  }

  function renderAiCityView(state, aiId) {
    if (aiId === TRAINING_OUTPOST_ID) { renderTrainingAttackView(state); return; }
    const ai = state.world?.aiCities?.[aiId] || state.world?.playerCities?.[aiId];
    const isHuman = Boolean(state.world?.playerCities?.[aiId]);
    if (!ai) return;
    const city = getActiveCity(state);
    const sameIsland = city.islandId === ai.islandId;
    card.innerHTML = `
      <div class="popup-header">
        <div class="popup-title-wrap">
          <span class="popup-icon">🏰</span>
          <div>
            <h2 class="popup-title">${ai.name}</h2>
            <div class="popup-subtitle">${ai.owner} · ${ai.points} pts · Wall Lv.${ai.wallLevel}</div>
          </div>
        </div>
        <button class="btn-close" data-close="true" aria-label="Close">✕</button>
      </div>
      <div class="popup-body">
        ${islandTraitHtml(store.getState(), ai.islandId)}
        <div class="stat-grid">
          <div class="stat-box"><div class="stat-label">Route</div><div class="stat-value">${sameIsland ? "Land (Same Island)" : "Sea (Requires Transports)"}</div></div>
          <div class="stat-box"><div class="stat-label">Status</div><div class="stat-value">${isHuman ? "Live Player Polis" : `${Object.values(ai.units || {}).reduce((a, b) => a + b, 0)} garrison`}</div></div>
        </div>
        <div id="ai-city-actions" class="popup-actions">
          <button class="btn-primary" data-attack-all="${ai.id}">⚔️ Attack</button>
          <button class="btn-secondary" data-support-target="${ai.id}">🛡️ Support</button>
          ${isHuman ? `<button class="btn-secondary" data-pvp-trade="${ai.id}">⚖️ Send 50 Wood</button><button class="btn-secondary" data-conquer-ai="${ai.id}">👑 Conquer</button>` : `<button class="btn-secondary" data-conquer-ai="${ai.id}">👑 Conquer</button>`}
          <div class="spy-box" style="flex-basis:100%;margin-top:6px">
            <label style="font-size:12px">🕵️ Spy silver (Cave: 🪙 ${city.caveSilver || 0})</label>
            <input id="spy-silver" type="number" min="50" step="50" value="300" style="width:80px" />
            <button class="btn-secondary" data-spy-target="${ai.id}">🕵️ Send Spy</button>
          </div>
        </div>
      </div>
    `;
  }

  function renderReportsView(state, now) {
    const mvs = state.movements || [];
    const sups = state.stationedSupport || [];
    const reps = state.reports || [];
    const supHtml =
      sups.length === 0
        ? ""
        : `<div class="queue-section">
            <div class="section-label">Stationed Support (${sups.length})</div>
            ${sups
              .map((s) => {
                const cnt = Object.values(s.units || {}).reduce((a, b) => a + b, 0);
                return `<div class="queue-item-top">
                  <span>🛡️ ${cnt} troops in ${s.targetName}</span>
                  <button class="btn-cancel" data-recall-support="${s.id}">↩️ Recall</button>
                </div>`;
              })
              .join("")}
          </div>`;
    const mvHtml =
      mvs.length === 0
        ? ""
        : `<div class="queue-section">
            <div class="section-label">Active Movements (${mvs.length})</div>
            ${mvs
              .map((m) => {
                const left = formatLeft((m.returning ? m.returnsAt : m.arrivesAt) - now);
                return `<div class="queue-item-top">
                  <span>${m.returning ? "↩️ Returning" : "⚔️ Marching"}: ${m.fromName} → ${m.toName}</span>
                  <span>${left}</span>
                </div>`;
              })
              .join("")}
          </div>`;

    const repHtml =
      reps.length === 0
        ? `<p class="building-desc">No battle reports yet. Open the World Map and attack an AI city!</p>`
        : reps
            .map(
              (r) => r.isSpyReport ? `
              <div class="unit-card spy-report">
                <div class="unit-card-top"><div class="senate-row-name">${r.success ? "🕵️ Espionage succeeded" : "🚨 Espionage failed"}: ${r.defenderName}</div><span class="senate-row-lvl">${r.chance}% chance</span></div>
                <div class="senate-row-effect">
                  Spent 🪙 ${r.spent} vs Cave 🪙 ${r.defenderCaveSilver}.
                  ${r.success ? `<div><b>Troops:</b> ${Object.entries(r.units || {}).filter(([, c]) => c > 0).map(([u, c]) => `${c} ${UNIT_DEFS[u]?.name || u}`).join(", ") || "none"}</div>
                  <div><b>Buildings:</b> ${Object.entries(r.buildings || {}).map(([b, l]) => `${b} ${l}`).join(", ")}</div>
                  <div><b>Resources:</b> 🪵${r.resources.wood} 🪨${r.resources.stone} 🪙${r.resources.silver}</div>` : `<div>Your spy was caught. The defender has been alerted.</div>`}
                </div>
              </div>` : `
              <div class="unit-card">
                <div class="unit-card-top">
                  <div class="senate-row-name">${r.attackerWon ? "🏆 Victory" : "💀 Defeat"}: ${r.attackerName} vs ${r.defenderName}</div>
                  <span class="senate-row-lvl">Luck ${r.luckPct >= 0 ? "+" : ""}${r.luckPct}%</span>
                </div>
                <div class="senate-row-effect">
                  ${r.navalBlocked ? "Naval assault repelled at harbor. " : ""}
                  ${r.wallDamaged ? `Wall damaged -${r.wallDamaged} lvls. ` : ""}
                  Loot: 🪵${r.loot.wood} 🪨${r.loot.stone} 🪙${r.loot.silver}
                  ${r.reputationGained ? `<div>+${r.reputationGained} reputation</div>` : ""}${r.lesson ? `<div class="training-lesson" style="margin-top:4px">💡 ${r.lesson}</div>` : ""}
                </div>
              </div>
            `
            )
            .join("");

    card.innerHTML = `
      <div class="popup-header">
        <div class="popup-title-wrap">
          <span class="popup-icon">📜</span>
          <div>
            <h2 class="popup-title">Battle Reports &amp; Movements</h2>
            <div class="popup-subtitle">${reps.length} reports · ${mvs.length} marching</div>
          </div>
        </div>
        <button class="btn-close" data-close="true" aria-label="Close">✕</button>
      </div>
      <div class="popup-body">
        ${mvHtml}
        ${supHtml}
        <div class="senate-list">${repHtml}</div>
      </div>
    `;
  }

  function renderMarketView(city, tab, now) {
    const lvl = city.buildings.marketplace?.level ?? 0;
    const cap = lvl * 500;
    card.innerHTML = `
      <div class="popup-header">
        <div class="popup-title-wrap">
          <span class="popup-icon">⚖️</span>
          <div>
            <h2 class="popup-title">Marketplace Agora</h2>
            <div class="popup-subtitle">Level ${lvl} · Trade Capacity ${cap}</div>
          </div>
        </div>
        <button class="btn-close" data-close="true" aria-label="Close">✕</button>
      </div>
      <div class="popup-body">
        <div class="tab-bar">
          <button class="tab-btn ${tab === "trade" ? "active" : ""}" data-market-tab="trade">⚖️ Trade Goods</button>
          <button class="tab-btn ${tab === "upgrade" ? "active" : ""}" data-market-tab="upgrade">🔨 Upgrade</button>
        </div>
        ${
          tab === "upgrade"
            ? renderBuildingBody(city, "marketplace", now)
            : lvl < 1
            ? `<p class="building-desc">Construct the Marketplace (Upgrade tab) to exchange resources with Aegean merchants.</p>`
            : `
              <p class="building-desc">Exchange surplus resources 1:1 with neighboring Aegean merchants (up to ${cap} per trade).</p>
              <div class="senate-list">
                <div class="unit-card"><div class="unit-card-top"><span>🪵 150 Wood → 🪨 150 Stone</span><button class="btn-train" data-mtrade="wood:stone:150">Trade</button></div></div>
                <div class="unit-card"><div class="unit-card-top"><span>🪨 150 Stone → 🪙 150 Silver</span><button class="btn-train" data-mtrade="stone:silver:150">Trade</button></div></div>
                <div class="unit-card"><div class="unit-card-top"><span>🪙 150 Silver → 🪵 150 Wood</span><button class="btn-train" data-mtrade="silver:wood:150">Trade</button></div></div>
              </div>
            `
        }
      </div>
    `;
  }

  function renderSocialView(state, tab) {
    const soc = state.social;
    const myAl = soc.playerAllianceId ? soc.alliances[soc.playerAllianceId] : null;
    const alList = Object.values(soc.alliances)
      .map(
        (al) => `
        <div class="unit-card">
          <div class="unit-card-top">
            <div>
              <div class="senate-row-name">[${al.tag}] ${al.name}</div>
              <div class="senate-row-effect">${al.members.length} members · ${al.points} pts</div>
            </div>
            ${
              soc.playerAllianceId === al.id
                ? `<button class="btn-cancel" data-leave-al="true">Leave</button>`
                : `<button class="btn-train" data-join-al="${al.id}">Join</button>`
            }
          </div>
        </div>
      `
      )
      .join("");

    const chatHtml = soc.allianceChat
      .slice(-10)
      .map((m) => `<div class="senate-row-effect"><strong>${m.from}:</strong> ${m.text}</div>`)
      .join("");

    const msgHtml = soc.messages
      .slice(0, 10)
      .map(
        (m) => `<div class="unit-card"><div class="senate-row-name">${m.from} → ${m.to}</div><div class="senate-row-effect">${m.text}</div></div>`
      )
      .join("");

    card.innerHTML = `
      <div class="popup-header">
        <div class="popup-title-wrap">
          <span class="popup-icon">🤝</span>
          <div>
            <h2 class="popup-title">Alliance &amp; Diplomacy</h2>
            <div class="popup-subtitle">${myAl ? `[${myAl.tag}] ${myAl.name}` : "No Alliance"}</div>
          </div>
        </div>
        <button class="btn-close" data-close="true" aria-label="Close">✕</button>
      </div>
      <div class="popup-body">
        <div class="tab-bar">
          <button class="tab-btn ${tab === "alliance" ? "active" : ""}" data-social-tab="alliance">🤝 Alliances</button>
          <button class="tab-btn ${tab === "chat" ? "active" : ""}" data-social-tab="chat">💬 Chat</button>
          <button class="tab-btn ${tab === "mail" ? "active" : ""}" data-social-tab="mail">✉️ Mail</button>
        </div>
        ${
          tab === "alliance"
            ? `
              <div class="popup-actions">
                <input id="al-name-input" type="text" autocomplete="off" enterkeyhint="done" placeholder="New alliance name..." style="flex:1;padding:8px 10px;border-radius:8px;border:1px solid #c89d4c" />
                <button class="btn-train" data-create-al="true">Found</button>
              </div>
              <div class="senate-list">${alList}</div>
            `
            : tab === "chat"
            ? `
              <div class="queue-section" style="max-height:220px;overflow-y:auto">${chatHtml}</div>
              <div class="popup-actions">
                <input id="chat-input" type="text" autocomplete="off" enterkeyhint="send" placeholder="Message alliance..." style="flex:1;padding:8px 10px;border-radius:8px;border:1px solid #c89d4c" />
                <button class="btn-train" data-send-chat="true">Send</button>
              </div>
            `
            : `
              <div class="popup-actions">
                <input id="pm-to-input" type="text" autocomplete="off" enterkeyhint="next" placeholder="To (e.g. Pericles)" style="width:38%;padding:8px;border-radius:8px;border:1px solid #c89d4c" />
                <input id="pm-text-input" type="text" autocomplete="off" enterkeyhint="send" placeholder="Message..." style="flex:1;padding:8px;border-radius:8px;border:1px solid #c89d4c" />
                <button class="btn-train" data-send-pm="true">Send</button>
              </div>
              <div class="senate-list">${msgHtml}</div>
            `
        }
      </div>
    `;
  }

  function islandTraitHtml(state, islandId, compact = false) {
    const isl = state.world?.islands?.find((i) => i.id === islandId);
    const tr = isl?.trait;
    if (!tr) return "";
    const effects = formatIslandEffects(tr);
    return "<div class='island-trait-card" + (compact ? " compact" : "") + "' data-island-trait='" + tr.archetype + "'>" +
      "<div class='island-trait-title'>" + tr.icon + " " + tr.name + "<span>" + isl.name + "</span></div>" +
      "<div class='island-trait-effects'>" + effects + "</div>" +
      (compact ? "" : "<div class='island-trait-desc'>" + tr.description + "</div>") +
      "</div>";
  }

  function openColonyPicker(mode = "colony") {
    activeMode = { kind: "colonyPicker", mode };
    backdrop.classList.remove("hidden");
    render(store.getState());
  }

  function renderColonyPicker(state, mode) {
    const active = getActiveCity(state);
    const canStart = canChooseStartingIsland(state);
    const starting = mode === "start" && canStart;
    const islands = [...(state.world?.islands || [])];
    if (!starting) islands.sort((a, b) => Math.hypot(a.x - active.x, a.z - active.z) - Math.hypot(b.x - active.x, b.z - active.z));
    const rows = islands.map((isl) => {
      const free = state.world.colonySpots.filter((s) => s.islandId === isl.id && !s.claimedBy);
      const current = starting && active.islandId === isl.id;
      const action = starting
        ? "<button class='btn-train' data-choose-start='" + isl.id + "' " + (!free.length && !current ? "disabled" : "") + ">" + (current ? "Keep current island" : free.length ? "Start here" : "No free spots") + "</button>"
        : "<button class='btn-train' data-picker-spot='" + (free[0]?.id || "") + "' " + (!free.length ? "disabled" : "") + ">" + (free.length ? "Choose coastal site" : "No free spots") + "</button>";
      return "<div class='unit-card colony-picker-card'>" + islandTraitHtml(state, isl.id, true) +
        "<div class='unit-card-top'><span class='unit-stats-line'>" + free.length + " free coastal sites</span>" + action + "</div></div>";
    }).join("");
    card.innerHTML = "<div class='popup-header'><div class='popup-title-wrap'><span class='popup-icon'>🏝️</span><div><h2 class='popup-title'>" +
      (starting ? "Choose Starting Island" : "Choose an Island to Colonize") +
      "</h2><div class='popup-subtitle'>Compare island strengths and weaknesses</div></div></div><button class='btn-close' data-close='true' aria-label='Close'>✕</button></div>" +
      "<div class='popup-body'><p class='building-desc'>" +
      (starting ? "Every city on an island receives that island's trait. Choose your starting island before you begin building or unlocking villages." : "Foundation requires a Colony Ship. Each island gives all of its cities the trait shown below.") +
      "</p>" +
      (canStart ? "<div class='colony-picker-tabs'><button class='btn-secondary' data-colony-picker='start' " + (starting ? "disabled" : "") + ">Starting island</button><button class='btn-secondary' data-colony-picker='colony' " + (!starting ? "disabled" : "") + ">Colonies</button></div>" : "") +
      "<div class='senate-list'>" + rows + "</div></div>";
  }

  function renderIslandView(state, islandId) {
    const isl = state.world?.islands?.find((i) => i.id === islandId);
    if (!isl) return;
    const pCities = Object.values(state.cities).filter((c) => c.islandId === islandId);
    const aiCities = Object.values(state.world.aiCities || {}).filter((c) => c.islandId === islandId);
    const rpCities = Object.values(state.world.playerCities || {}).filter((c) => c.islandId === islandId);
    const villages = (state.world.villages || []).filter((v) => v.islandId === islandId);
    const spots = (state.world.colonySpots || []).filter((s) => s.islandId === islandId && !s.claimedBy);

    const rows = [
      ...pCities.map((c) => `<div class="unit-card"><div class="unit-card-top"><span class="senate-row-name">🏛️ ${c.name} (Yours)</span><button class="btn-train" data-switch-city="${c.id}">Enter</button></div></div>`),
      ...rpCities.map((c) => `<div class="unit-card"><div class="unit-card-top"><span class="senate-row-name">👑 ${c.name} (${c.owner})</span><button class="btn-train" data-inspect-ai="${c.id}">Inspect</button></div></div>`),
      ...aiCities.map((c) => `<div class="unit-card"><div class="unit-card-top"><span class="senate-row-name">🏰 ${c.name} (${c.points} pts)</span><button class="btn-train" data-inspect-ai="${c.id}">Inspect</button></div></div>`),
      ...villages.map((v) => `<div class="unit-card"><div class="unit-card-top"><span class="senate-row-name">🏘️ ${v.name} (Mood ${Math.round(v.mood)}%)</span><button class="btn-train" data-inspect-v="${v.id}">Open</button></div></div>`),
      ...spots.map((s) => `<div class="unit-card"><div class="unit-card-top"><span class="senate-row-name">⚓ ${s.name}</span><button class="btn-train" data-inspect-spot="${s.id}">Colonize</button></div></div>`),
    ].join("") || `<p class="building-desc">Uninhabited Aegean island.</p>`;

    card.innerHTML = `
      <div class="popup-header">
        <div class="popup-title-wrap">
          <span class="popup-icon">🏝️</span>
          <div>
            <h2 class="popup-title">Island of ${isl.name}</h2>
            <div class="popup-subtitle">Coords (${isl.x}, ${isl.z}) · ${pCities.length + aiCities.length + rpCities.length} cities · ${villages.length} villages</div>
          </div>
        </div>
        <button class="btn-close" data-close="true" aria-label="Close">✕</button>
      </div>
      <div class="popup-body"><div class="senate-list">${rows}</div></div>
    `;
  }

  function renderColonySpotView(state, spotId) {
    const spot = state.world?.colonySpots?.find((s) => s.id === spotId);
    if (!spot) return;
    const city = getActiveCity(state);
    const hasShip = (city.units.colony_ship || 0) >= 1;
    card.innerHTML = `
      <div class="popup-header">
        <div class="popup-title-wrap">
          <span class="popup-icon">👑</span>
          <div>
            <h2 class="popup-title">${spot.name}</h2>
            <div class="popup-subtitle">Unclaimed Colony Site</div>
          </div>
        </div>
        <button class="btn-close" data-close="true" aria-label="Close">✕</button>
      </div>
      <div class="popup-body">
        ${islandTraitHtml(state, spot.islandId)}
        <p class="building-desc">Send a Colony Ship from your Harbor to found a brand-new Polis on this island and expand your empire.</p>
        <div class="colony-picker-tabs"><button class="btn-secondary" data-colony-picker="colony">🏝️ Compare other islands</button></div>
        <div class="popup-actions">
          <button class="btn-primary" data-found-spot="${spot.id}" ${hasShip ? "" : "disabled"}>
            ${hasShip ? "👑 Found New City" : "Build a Colony Ship in Harbor first"}
          </button>
        </div>
      </div>
    `;
  }

  function renderSenateView(city, now) {
    const senateLvl = city.buildings.senate?.level ?? 1;
    const pop = getPopulationStats(city, store.getState());
    const queueFull = city.buildQueue.length >= MAX_BUILD_QUEUE;

    const rowsHtml = BUILDING_ORDER.map((id) => {
      const def = BUILDING_DEFS[id];
      const curLvl = city.buildings[id]?.level ?? 0;
      const effLvl = getEffectiveLevel(city, id);
      const nextLvl = effLvl + 1;
      const isMax = nextLvl > def.maxLevel;
      const cost = isMax ? null : getUpgradeCost(city, id, nextLvl);
      const req = checkBuildingRequirements(city, id);
      const canDo =
        !isMax && req.met && !queueFull && canAfford(city.resources, cost) && pop.free >= cost.pop;

      return `
        <div class="senate-row">
          <div class="senate-row-top">
            <div class="senate-row-info">
              <span style="font-size:20px">${def.icon}</span>
              <div>
                <div class="senate-row-name">
                  ${def.name}
                  <span class="senate-row-lvl">Lv. ${curLvl}${effLvl > curLvl ? `→${effLvl}` : ""}</span>
                </div>
                <div class="senate-row-effect">${def.effectSummary(curLvl)}</div>
              </div>
            </div>
            ${
              isMax
                ? `<span class="senate-row-lvl">MAX</span>`
                : !req.met
                ? `<span class="badge-locked">${req.missing.map((m) => `${m.name} ${m.need}`).join(", ")}</span>`
                : `<button class="btn-upgrade-sm" data-upgrade="${id}" ${canDo ? "" : "disabled"}>
                    ${curLvl === 0 ? "Build" : `Lv. ${nextLvl}`}
                  </button>`
            }
          </div>
          ${isMax ? "" : `<div class="senate-row-bottom">${renderCostChips(city, cost, pop.free)}</div>`}
        </div>
      `;
    }).join("");

    card.innerHTML = `
      <div class="popup-header">
        <div class="popup-title-wrap">
          <span class="popup-icon">🏛️</span>
          <div>
            <h2 class="popup-title">Crotopia Senate</h2>
            <div class="popup-subtitle">Level ${senateLvl} · ${BUILDING_DEFS.senate.effectSummary(senateLvl)}</div>
          </div>
        </div>
        <button class="btn-close" data-close="true" aria-label="Close">✕</button>
      </div>
      <div class="popup-body">
        ${islandTraitHtml(store.getState(), city.islandId)}
        <div class="colony-picker-tabs"><button class="btn-secondary" data-colony-picker="${canChooseStartingIsland(store.getState()) ? "start" : "colony"}">🏝️ ${canChooseStartingIsland(store.getState()) ? "Choose starting island" : "Compare islands to colonize"}</button></div>
        ${(() => {
          const allCities = Object.values(store.getState().cities);
          if (allCities.length <= 1) return "";
          return `<div class="queue-section">
            <div class="section-label">Your Empire Cities (${allCities.length})</div>
            <div class="roster-strip">
              ${allCities.map((c) => `<button class="btn-train" data-switch-city="${c.id}" ${c.id === city.id ? "disabled" : ""}>🏝️ ${c.name}</button>`).join("")}
            </div>
          </div>`;
        })()}
        ${renderBuildQueueSection(city, now)}
        <div class="section-label">Island Buildings</div>
        <div class="senate-list">${rowsHtml}</div>
      </div>
    `;
  }

  function isTypingInCard() {
    const el = document.activeElement;
    return !!(el && card.contains(el) && (el.tagName === "INPUT" || el.tagName === "TEXTAREA"));
  }

  function render(state, now = Date.now(), { force = false } = {}) {
    if (!activeMode) return;
    // CRITICAL mobile keyboard fix: never destroy a focused input during 250ms tick re-renders!
    if (!force && isTypingInCard()) return;
    const renderKey = JSON.stringify(activeMode);
    const previousBody = card.querySelector(".popup-body");
    const previousScroll = previousBody && render.lastKey === renderKey ? previousBody.scrollTop : 0;
    render.lastKey = renderKey;
    const city = getActiveCity(state);
    if (activeMode.kind === "senate") {
      renderSenateView(city, now);
    } else if (activeMode.kind === "barracks") {
      renderBarracksView(city, activeMode.tab, now);
    } else if (activeMode.kind === "harbor") {
      renderHarborView(city, activeMode.tab, now);
    } else if (activeMode.kind === "academy") {
      renderAcademyView(city, activeMode.tab, now);
    } else if (activeMode.kind === "temple") {
      renderTempleView(city, activeMode.tab, now);
    } else if (activeMode.kind === "village") {
      renderVillageView(state, activeMode.villageId, activeMode.sub || "main", now);
    } else if (activeMode.kind === "quests") {
      renderQuestListView(state);
    } else if (activeMode.kind === "raidResult") {
      renderRaidResultView(activeMode.report);
    } else if (activeMode.kind === "rankings") {
      renderRankingsView(state, activeMode.tab || "players");
    } else if (activeMode.kind === "wonders") {
      renderWondersView(state, activeMode.focusWonderId, now);
    } else if (activeMode.kind === "aiCity") {
      renderAiCityView(state, activeMode.aiId);
    } else if (activeMode.kind === "reports") {
      renderReportsView(state, now);
    } else if (activeMode.kind === "market") {
      renderMarketView(city, activeMode.tab, now);
    } else if (activeMode.kind === "social") {
      renderSocialView(state, activeMode.tab);
    } else if (activeMode.kind === "colonyPicker") {
      renderColonyPicker(state, activeMode.mode);
    } else if (activeMode.kind === "colonySpot") {
      renderColonySpotView(state, activeMode.spotId);
    } else if (activeMode.kind === "villageSpot") {
      renderVillageSpotView(state, activeMode.spotId);
    } else if (activeMode.kind === "island") {
      renderIslandView(state, activeMode.islandId);
    } else {
      renderBuildingView(city, activeMode.buildingId, now);
    }
    if (previousScroll) {
      const body = card.querySelector(".popup-body");
      if (body) body.scrollTop = previousScroll;
    }
    if (activeGuideSelector) {
      const targetEl = card.querySelector(activeGuideSelector);
      if (targetEl) targetEl.classList.add("guide-pulse");
    }
  }

  backdrop.addEventListener("click", (e) => {
    if (e.target === backdrop) close();
  });

  card.addEventListener("click", (e) => {
    const picker = e.target.closest("[data-colony-picker]");
    if (picker) { openColonyPicker(picker.getAttribute("data-colony-picker")); return; }
    const pickerSpot = e.target.closest("[data-picker-spot]");
    if (pickerSpot) { openColonySpot(pickerSpot.getAttribute("data-picker-spot")); return; }
    const start = e.target.closest("[data-choose-start]");
    if (start) {
      const islandId = start.getAttribute("data-choose-start");
      const result = store.dispatch({ type: "chooseStartingIsland", islandId });
      Promise.resolve(result).then((r) => {
        if (r && r.ok === false) showToast?.(r.error || "Could not choose this island");
        else {
          const isl = store.getState().world.islands.find((i) => i.id === islandId);
          showToast?.("Starting island: " + (isl?.name || islandId));
          close();
        }
        if (activeMode) render(store.getState());
      });
      return;
    }
    if (e.target.closest("[data-close]")) {
      close();
      return;
    }
    if (e.target.closest("[data-open-senate]")) {
      openSenate();
      return;
    }
    const tabBtn = e.target.closest("[data-barracks-tab]");
    if (tabBtn) {
      openBarracks(tabBtn.getAttribute("data-barracks-tab"));
      return;
    }
    const mTab = e.target.closest("[data-market-tab]");
    if (mTab) { openMarket(mTab.getAttribute("data-market-tab")); return; }
    const sTab = e.target.closest("[data-social-tab]");
    if (sTab) { openSocial(sTab.getAttribute("data-social-tab")); return; }
    const mt = e.target.closest("[data-mtrade]");
    if (mt) {
      const [give, receive, amt] = mt.getAttribute("data-mtrade").split(":");
      const r = store.dispatch({ type: "marketTrade", give, receive, amount: Number(amt) });
      showToast?.(r.ok ? `⚖️ Traded ${amt} ${give} → ${receive}!` : r.error);
      render(store.getState());
      return;
    }
    if (e.target.closest("[data-create-al]")) {
      const name = document.getElementById("al-name-input")?.value || "";
      const r = store.dispatch({ type: "createAlliance", name, tag: name.slice(0, 3) });
      showToast?.(r.ok ? `🤝 Founded ${r.alliance.name}!` : r.error);
      render(store.getState(), Date.now(), { force: true });
      return;
    }
    const jAl = e.target.closest("[data-join-al]");
    if (jAl) {
      const r = store.dispatch({ type: "joinAlliance", allianceId: jAl.getAttribute("data-join-al") });
      showToast?.(r.ok ? `🤝 Joined ${r.alliance.name}!` : r.error);
      render(store.getState());
      return;
    }
    if (e.target.closest("[data-leave-al]")) {
      store.dispatch({ type: "leaveAlliance" });
      showToast?.("Left alliance");
      render(store.getState());
      return;
    }
    if (e.target.closest("[data-send-chat]")) {
      const text = document.getElementById("chat-input")?.value || "";
      const r = store.dispatch({ type: "sendAllianceChat", text });
      if (!r.ok) showToast?.(r.error);
      render(store.getState(), Date.now(), { force: true });
      return;
    }
    if (e.target.closest("[data-send-pm]")) {
      const to = document.getElementById("pm-to-input")?.value || "";
      const text = document.getElementById("pm-text-input")?.value || "";
      const r = store.dispatch({ type: "sendMessage", to, text });
      showToast?.(r.ok ? `✉️ Sent message to ${to}` : r.error);
      render(store.getState(), Date.now(), { force: true });
      return;
    }
    if (e.target.closest("[data-open-reports]")) {
      openReports();
      return;
    }
    const insAi = e.target.closest("[data-inspect-ai]");
    if (insAi) { openAiCity(insAi.getAttribute("data-inspect-ai")); return; }
    const insV = e.target.closest("[data-inspect-v]");
    if (insV) { openVillage(insV.getAttribute("data-inspect-v")); return; }
    const insSp = e.target.closest("[data-inspect-spot]");
    if (insSp) { openColonySpot(insSp.getAttribute("data-inspect-spot")); return; }
    const swBtn = e.target.closest("[data-switch-city]");
    if (swBtn) {
      const r = store.dispatch({ type: "switchCity", cityId: swBtn.getAttribute("data-switch-city") });
      if (r.ok) showToast?.(`🏝️ Switched to ${r.city.name}`);
      render(store.getState());
      return;
    }
    const foundBtn = e.target.closest("[data-found-spot]");
    if (foundBtn) {
      const r = store.dispatch({ type: "foundCity", spotId: foundBtn.getAttribute("data-found-spot") });
      showToast?.(r.ok ? `👑 Colony Ship sailing! Arrives in ${r.travelSec}s.` : r.error);
      if (r.ok) { close(); onMovementStarted?.(r); }
      if (r.ok) openReports();
      return;
    }
    const spyBtn = e.target.closest("[data-spy-target]");
    if (spyBtn) {
      const silver = Number(document.getElementById("spy-silver")?.value || 0);
      const r = store.dispatch({ type: "spy", targetId: spyBtn.getAttribute("data-spy-target"), silver });
      showToast?.(r.ok ? `🕵️ Spy sent. Report in ${r.travelSec}s.` : r.error);
      if (r.ok) render(store.getState(), Date.now(), { force: true });
      return;
    }
    const conqBtn = e.target.closest("[data-conquer-ai]");
    if (conqBtn) {
      const targetId = conqBtn.getAttribute("data-conquer-ai");
      const city = getActiveCity(store.getState());
      const units = {};
      for (const [id, c] of Object.entries(city.units || {})) {
        if (c > 0 && id !== "colony_ship") units[id] = c;
      }
      const r = store.dispatch({ type: "conquerCity", targetId, units });
      showToast?.(r.ok ? `👑 Conquest fleet sailing! Arrives in ${r.travelSec}s.` : r.error);
      if (r.ok) { close(); onMovementStarted?.(r); }
      if (r.ok) openReports();
      return;
    }
    const pTr = e.target.closest("[data-pvp-trade]");
    if (pTr) {
      const r = store.dispatch({ type: "pvpTrade", targetId: pTr.getAttribute("data-pvp-trade"), resource: "wood", amount: 50 });
      showToast?.(r.ok ? "⚖️ Sent 50 Wood!" : r.error);
      render(store.getState());
      return;
    }
    const supBtn = e.target.closest("[data-support-target]");
    if (supBtn) {
      const targetId = supBtn.getAttribute("data-support-target");
      const city = getActiveCity(store.getState());
      const units = {};
      for (const [id, c] of Object.entries(city.units || {})) {
        if (c > 0 && id !== "colony_ship") units[id] = Math.max(1, Math.floor(c / 2));
      }
      const r = store.dispatch({ type: "sendSupport", targetId, units });
      showToast?.(r.ok ? `🛡️ Support marching! Arrives in ${r.travelSec}s.` : r.error);
      if (r.ok) { close(); onMovementStarted?.(r); }
      if (r.ok) openReports();
      return;
    }
    const recBtn = e.target.closest("[data-recall-support]");
    if (recBtn) {
      const r = store.dispatch({ type: "recallSupport", supportId: recBtn.getAttribute("data-recall-support") });
      showToast?.(r.ok ? `↩️ Recalling support (returns in ${r.travelSec}s)` : r.error);
      render(store.getState());
      return;
    }
    const atkBtn = e.target.closest("[data-attack-all]");
    if (atkBtn) {
      const targetId = atkBtn.getAttribute("data-attack-all");
      const city = getActiveCity(store.getState());
      const units = {};
      for (const [id, c] of Object.entries(city.units || {})) {
        if (c > 0 && id !== "colony_ship") units[id] = c;
      }
      const res = store.dispatch({ type: "sendAttack", targetId, units });
      if (res.ok) {
        showToast?.(`⚔️ Army marching! Arrives in ${res.travelSec}s.`);
        close();
        onMovementStarted?.(res);
        openReports();
      } else {
        showToast?.(res.error);
      }
      return;
    }
    const qClaim = e.target.closest("[data-claim-q]");
    if (qClaim) {
      const r = store.dispatch({ type: "claimQuest", questId: qClaim.getAttribute("data-claim-q") });
      if (r.ok) showToast?.(`✨ Claimed +${r.reward.wood}🪵 +${r.reward.stone}🪨 +${r.reward.silver}🪙!`);
      render(store.getState());
      return;
    }
    const qGuide = e.target.closest("[data-guide-q]");
    if (qGuide) {
      const qid = qGuide.getAttribute("data-guide-q");
      close();
      onGuideQuest?.(qid);
      return;
    }
    const openRaid = e.target.closest("[data-open-raid]");
    if (openRaid) {
      openVillage(openRaid.getAttribute("data-open-raid"), "raid");
      return;
    }
    const backV = e.target.closest("[data-back-village]");
    if (backV) {
      openVillage(backV.getAttribute("data-back-village"), "main");
      return;
    }
    const adj = e.target.closest("[data-raid-adj]");
    if (adj) {
      const [uid, deltaStr] = adj.getAttribute("data-raid-adj").split(":");
      const max = getActiveCity(store.getState()).units[uid] || 0;
      raidDraft[uid] = Math.max(0, Math.min(max, (raidDraft[uid] || 0) + Number(deltaStr)));
      render(store.getState());
      return;
    }
    const launchV = e.target.closest("[data-launch-vraid]");
    if (launchV) {
      const vid = launchV.getAttribute("data-launch-vraid");
      const r = store.dispatch({ type: "raidVillage", villageId: vid, units: raidDraft });
      if (r.ok) {
        showToast?.(`⚔️ Troops marching to raid! Arrives in ${r.travelSec}s.`);
        close();
        onMovementStarted?.(r);
      } else {
        showToast?.(r.error);
      }
      return;
    }
    const donW = e.target.closest("[data-donate-wonder]");
    if (donW) {
      const wid = donW.getAttribute("data-donate-wonder");
      const city = getActiveCity(store.getState());
      const r = store.dispatch({
        type: "donateWonder",
        wonderId: wid,
        wood: Math.floor(city.resources.wood),
        stone: Math.floor(city.resources.stone),
        silver: Math.floor(city.resources.silver),
      });
      if (r.ok) {
        showToast?.(r.startedBuild ? "🏛️ Wonder stage construction started!" : `🏛️ Donated 🪵${r.donated.wood} 🪨${r.donated.stone} 🪙${r.donated.silver}!`);
      } else {
        showToast?.(r.error);
      }
      render(store.getState(), Date.now(), { force: true });
      return;
    }
    const rankTab = e.target.closest("[data-rank-tab]");
    if (rankTab) {
      activeMode = { kind: "rankings", tab: rankTab.getAttribute("data-rank-tab") };
      render(store.getState(), Date.now(), { force: true });
      return;
    }
    const rankJump = e.target.closest("[data-rank-jump]");
    if (rankJump) {
      const [cid, xs, zs] = rankJump.getAttribute("data-rank-jump").split(":");
      close();
      onSelectRankTarget?.({ targetCityId: cid, x: Number(xs) || 0, z: Number(zs) || 0 });
      return;
    }
    const vUnlock = e.target.closest("[data-unlock-village]");
    if (vUnlock) {
      const res = store.dispatch({ type: "unlockVillage", villageId: vUnlock.getAttribute("data-unlock-village") });
      showToast?.(res.ok ? (res.cost?.isFree ? "✨ Unlocked your first village for FREE!" : "🏗️ Village unlocked!") : res.error);
      if (res.ok) onMovementStarted?.(res);
      render(store.getState());
      return;
    }
    const vTake = e.target.closest("[data-village-takeover]");
    if (vTake) {
      const res = store.dispatch({ type: "villageTakeover", villageId: vTake.getAttribute("data-village-takeover") });
      showToast?.(res.ok ? `Village taken over for ${res.cost} reputation` : res.error);
      if (res.ok) onMovementStarted?.(res);
      render(store.getState());
      return;
    }
    const vFound = e.target.closest("[data-found-village]");
    if (vFound) {
      const res = store.dispatch({ type: "foundVillage", spotId: vFound.getAttribute("data-found-village") });
      showToast?.(res.ok ? `Village founded for ${res.cost} reputation` : res.error);
      if (res.ok) {
        close();
        onMovementStarted?.(res);
      } else render(store.getState());
      return;
    }
    const vUp = e.target.closest("[data-village-upgrade]");
    if (vUp) {
      const res = store.dispatch({ type: "villageUpgrade", villageId: vUp.getAttribute("data-village-upgrade") });
      if (!res.ok) showToast?.(res.error || "Could not upgrade village");
      else { showToast?.("Supplies sent to the village"); close(); onMovementStarted?.(res); }
      render();
      return;
    }
    const vDem = e.target.closest("[data-village-demand]");
    if (vDem) {
      const res = store.dispatch({ type: "villageDemand", villageId: vDem.getAttribute("data-village-demand") });
      showToast?.(res.ok ? (res.delayed ? "⛵ Tribute sailing to " + res.movement.toName + " · " + formatDuration(res.travelSec) : "🌾 Demanded +" + res.gain + " wood/stone!") : res.error);
      render(store.getState());
      return;
    }
    const vLoot = e.target.closest("[data-village-loot]");
    if (vLoot) {
      const res = store.dispatch({ type: "villageLoot", villageId: vLoot.getAttribute("data-village-loot") });
      showToast?.(res.ok ? `⚔️ Looted +${res.gain} resources!` : res.error);
      render(store.getState());
      return;
    }
    const vTr = e.target.closest("[data-vtrade]");
    if (vTr) {
      const [villageId, give, receive] = vTr.getAttribute("data-vtrade").split(":");
      const res = store.dispatch({ type: "villageTrade", villageId, give, receive, amount: 100 });
      showToast?.(res.ok ? (res.delayed ? "⛵ Trade goods returning in " + formatDuration(res.travelSec) : "⚖️ Traded 100 " + give + " → " + res.received + " " + receive + "!") : res.error);
      if (res.ok) { close(); onMovementStarted?.(res); }
      render(store.getState());
      return;
    }
    const tTabBtn = e.target.closest("[data-temple-tab]");
    if (tTabBtn) {
      openTemple(tTabBtn.getAttribute("data-temple-tab"));
      return;
    }
    const godBtn = e.target.closest("[data-choose-god]");
    if (godBtn) {
      const godId = godBtn.getAttribute("data-choose-god");
      const cur = getActiveCity(store.getState());
      let confirm = false;
      if (cur.god && cur.god !== godId) {
        confirm = window.confirm(`Switch patron god to ${godId}? You lose all favor, and you cannot switch again for 12 hours. Mythical units of your old god can no longer be recruited.`);
        if (!confirm) return;
      }
      const res = store.dispatch({ type: "chooseGod", godId, confirm });
      if (res.ok) {
        showToast?.(`${res.god.icon} Crotopia now worships ${res.god.name}!`);
        render(store.getState());
      } else {
        showToast?.(res.error);
      }
      return;
    }
    const spellBtn = e.target.closest("[data-cast-spell]");
    if (spellBtn) {
      const spellId = spellBtn.getAttribute("data-cast-spell");
      const res = store.dispatch({ type: "castSpell", spellId });
      if (res.ok) {
        showToast?.(`${res.spell.icon} Cast ${res.spell.name}!`);
        render(store.getState());
      } else {
        showToast?.(res.error);
      }
      return;
    }
    const mythBtn = e.target.closest("[data-recruit-myth]");
    if (mythBtn) {
      const unit = mythBtn.getAttribute("data-recruit-myth");
      const res = store.dispatch({ type: "recruitMyth", unit });
      if (res.ok) {
        const m = MYTH_UNIT_DEFS[unit];
        showToast?.(`${m.icon} Summoning ${m.name}!`);
        render(store.getState());
      } else {
        showToast?.(res.error);
      }
      return;
    }
    const aTabBtn = e.target.closest("[data-academy-tab]");
    if (aTabBtn) {
      openAcademy(aTabBtn.getAttribute("data-academy-tab"));
      return;
    }
    const resBtn = e.target.closest("[data-research]");
    if (resBtn) {
      const techId = resBtn.getAttribute("data-research");
      const res = store.dispatch({ type: "research", techId });
      if (res.ok) {
        const d = RESEARCH_DEFS[techId];
        showToast?.(`${d.icon} Researching ${d.name}!`);
        render(store.getState());
      } else {
        showToast?.(res.error);
      }
      return;
    }
    const hTabBtn = e.target.closest("[data-harbor-tab]");
    if (hTabBtn) {
      openHarbor(hTabBtn.getAttribute("data-harbor-tab"));
      return;
    }
    const shipBtn = e.target.closest("[data-build-ship]");
    if (shipBtn) {
      const unit = shipBtn.getAttribute("data-build-ship");
      const count = Number(shipBtn.getAttribute("data-count") || 1);
      const res = store.dispatch({ type: "buildShip", unit, count });
      if (res.ok) {
        const uDef = UNIT_DEFS[unit];
        showToast?.(`${uDef.icon} Building ${count}× ${uDef.name}!`);
        render(store.getState());
      } else {
        showToast?.(res.error);
      }
      return;
    }
    const cancelShip = e.target.closest("[data-cancel-ship]");
    if (cancelShip) {
      const idx = Number(cancelShip.getAttribute("data-cancel-ship"));
      const res = store.dispatch({ type: "cancelShip", index: idx });
      if (res.ok) {
        showToast?.("Ship order cancelled (80% refunded)");
        render(store.getState());
      }
      return;
    }
    const recruitBtn = e.target.closest("[data-recruit]");
    if (recruitBtn) {
      const unit = recruitBtn.getAttribute("data-recruit");
      const count = Number(recruitBtn.getAttribute("data-count") || 1);
      const res = store.dispatch({ type: "recruit", unit, count });
      if (res.ok) {
        const uDef = UNIT_DEFS[unit];
        showToast?.(`${uDef.icon} Training ${count}× ${uDef.name}!`);
        render(store.getState());
      } else {
        showToast?.(res.error);
      }
      return;
    }
    const upgBtn = e.target.closest("[data-upgrade]");
    if (upgBtn) {
      const building = upgBtn.getAttribute("data-upgrade");
      const res = store.dispatch({ type: "upgrade", building });
      if (res.ok) {
        const def = BUILDING_DEFS[building];
        showToast?.(`${def.icon} ${def.name} Lv.${res.entry.targetLevel} queued!`);
        render(store.getState());
      } else {
        showToast?.(res.error);
      }
      return;
    }
    const cancelBuild = e.target.closest("[data-cancel-build]");
    if (cancelBuild) {
      const idx = Number(cancelBuild.getAttribute("data-cancel-build"));
      const res = store.dispatch({ type: "cancelUpgrade", index: idx });
      if (res.ok) {
        showToast?.("Upgrade cancelled (80% refunded)");
        render(store.getState());
      }
      return;
    }
    const caveBtn = e.target.closest("[data-store-cave]");
    if (caveBtn) {
      const amount = Number(caveBtn.getAttribute("data-store-cave"));
      const res = store.dispatch({ type: "storeCaveSilver", amount });
      if (res.ok) {
        showToast?.(`🕳️ Hid ${res.stored} silver in the Cave!`);
        render(store.getState());
      } else {
        showToast?.(res.error);
      }
      return;
    }
    const cancelRecruit = e.target.closest("[data-cancel-recruit]");
    if (cancelRecruit) {
      const idx = Number(cancelRecruit.getAttribute("data-cancel-recruit"));
      const res = store.dispatch({ type: "cancelRecruit", index: idx });
      if (res.ok) {
        showToast?.("Training cancelled (80% refunded)");
        render(store.getState());
      }
    }
  });

  window.addEventListener("keydown", (e) => {
    const t = e.target;
    if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA")) return;
    if (e.key === "Escape" && activeMode) close();
  });

  return {
    openColonyPicker,
    openBuilding,
    openBarracks,
    openHarbor,
    openAcademy,
    openTemple,
    openVillage,
    openRankings,
    openWonders,
    openQuestList,
    openRaidResult,
    setGuideSelector,
    openAiCity,
    openIsland,
    openColonySpot,
    openVillageSpot,
    openMarket,
    openSocial,
    openReports,
    openSenate,
    close,
    render,
    isOpen: () => activeMode !== null,
  };
}
