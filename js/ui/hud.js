import { incomingVisible } from "../game/landmarks.js";
import { formatIslandEffects } from "../game/data/islands.js";
import {
  BUILDING_DEFS,
  UNIT_DEFS,
  getPopulationStats,
  getProductionRates,
  getStorageCap,
  getTotalArmyCount,
} from "../game/production.js";
import { getActiveQuest } from "../game/quests.js";
import { getActiveCity } from "../game/state.js";
import { getActiveBoosters, getBoosterInventory } from "../game/boosters.js";
import { getActiveStoryEvents } from "../game/stories.js";

function formatTimeLeft(ms) {
  const sec = Math.max(0, Math.ceil(ms / 1000));
  if (sec < 60) return `${sec}s`;
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}m ${s}s`;
}

/**
 * Manages the top resource HUD, active quest widget, build/recruit queue pill, army button, and toasts.
 */
export function createHud(store, { onOpenSenate, onOpenBarracks, onOpenHarbor, onToggleMap, onOpenSocial, onOpenReports, onOpenRankings, onGuideQuest, onOpenQuestList, onFocusMovement, onOpenStories, onOpenBoosters } = {}) {
  const elWood = document.getElementById("res-wood");
  const elStone = document.getElementById("res-stone");
  const elSilver = document.getElementById("res-silver");
  const elRateWood = document.getElementById("rate-wood");
  const elRateStone = document.getElementById("rate-stone");
  const elRateSilver = document.getElementById("rate-silver");
  const elPop = document.getElementById("res-pop");
  const elReputation = document.getElementById("res-reputation");
  const elStorage = document.getElementById("res-storage");
  const elQuest = document.getElementById("quest-widget");
  const elQueuePill = document.getElementById("queue-pill");
  const elToasts = document.getElementById("toast-container");

  // Create Army Roster FAB (bottom-right, touch-friendly)
  let elArmyFab = document.getElementById("army-fab");
  if (!elArmyFab) {
    elArmyFab = document.createElement("button");
    elArmyFab.id = "army-fab";
    elArmyFab.className = "army-fab";
    elArmyFab.setAttribute("aria-label", "Open Army & Barracks");
    document.getElementById("game-root").appendChild(elArmyFab);
  }

  let questCollapsed = false;
  let lastQuestSignature = "";

  function showToast(message) {
    const toast = document.createElement("div");
    toast.className = "toast";
    toast.textContent = message;
    elToasts.appendChild(toast);
    setTimeout(() => toast.remove(), 2800);
  }

  function renderQuest(state) {
    const active = getActiveQuest(state);
    const sig = active
      ? `${active.id}:${active.completed}:${active.progress}:${questCollapsed}`
      : "done";
    if (sig === lastQuestSignature) return;
    lastQuestSignature = sig;

    if (!active) {
      elQuest.innerHTML = `
        <div class="quest-card">
          <div class="quest-header">
            <span class="quest-tag">Crotopia · All Quests Complete</span>
          </div>
          <div class="quest-title">Master of the Aegean</div>
        </div>
      `;
      return;
    }

    elQuest.innerHTML = `
      <div class="quest-card ${active.completed ? "quest-ready" : ""} ${questCollapsed ? "quest-collapsed" : ""}" data-role="quest-toggle">
        <div class="quest-header">
          <span class="quest-tag">Crotopia Quest · ${active.progress}</span>
          <span class="quest-tag">${questCollapsed ? "▸" : "▾"}</span>
        </div>
        <div class="quest-title">${active.title}</div>
        ${
          questCollapsed
            ? ""
            : `
          <div class="quest-desc">${active.description}</div>
          <div class="quest-reward-row">
            <span class="quest-rewards">🪵${active.reward.wood} 🪨${active.reward.stone} 🪙${active.reward.silver}</span>
            ${
              active.completed
                ? `<button class="btn-claim" data-claim="${active.id}">Claim</button>`
                : ""
            }
          </div>
          <div class="quest-actions-row">
            <button class="btn-quest-mini" data-guide-quest="${active.id}">🎯 Guide Me</button>
            <button class="btn-quest-mini" data-open-quests="true">📋 Quests</button>
          </div>
        `
        }
      </div>
    `;
  }

  elQuest.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-claim]");
    if (btn) {
      e.stopPropagation();
      const qid = btn.getAttribute("data-claim");
      const res = store.dispatch({ type: "claimQuest", questId: qid });
      if (res.ok) {
        showToast(
          `Quest claimed! +${res.reward.wood}🪵 +${res.reward.stone}🪨 +${res.reward.silver}🪙`
        );
      }
      return;
    }
    const gBtn = e.target.closest("[data-guide-quest]");
    if (gBtn) {
      e.stopPropagation();
      onGuideQuest?.(gBtn.getAttribute("data-guide-quest"));
      return;
    }
    if (e.target.closest("[data-open-quests]")) {
      e.stopPropagation();
      onOpenQuestList?.();
      return;
    }
    if (e.target.closest("[data-role='quest-toggle']")) {
      questCollapsed = !questCollapsed;
      renderQuest(store.getState());
    }
  });

  elQueuePill.addEventListener("click", () => {
    const city = getActiveCity(store.getState());
    if (city.buildQueue.length > 0) onOpenSenate?.();
    else if (city.recruitQueue.length > 0) onOpenBarracks?.();
    else if (city.navalQueue?.length > 0) onOpenHarbor?.();
  });

  let elMapFab = document.getElementById("map-fab");
  if (!elMapFab) {
    elMapFab = document.createElement("button");
    elMapFab.id = "map-fab";
    elMapFab.className = "map-fab";
    elMapFab.textContent = "🗺️ World";
    document.getElementById("game-root").appendChild(elMapFab);
  }
  elMapFab.addEventListener("click", () => {
    onToggleMap?.();
  });

  let elSocialFab = document.getElementById("social-fab");
  if (!elSocialFab) {
    elSocialFab = document.createElement("button");
    elSocialFab.id = "social-fab";
    elSocialFab.className = "map-fab";
    elSocialFab.textContent = "🤝";
    elSocialFab.setAttribute("aria-label", "Alliance & Diplomacy");
    document.getElementById("game-root").appendChild(elSocialFab);
  }
  elSocialFab.addEventListener("click", () => onOpenSocial?.());

  let elRepFab = document.getElementById("reports-fab");
  if (!elRepFab) {
    elRepFab = document.createElement("button");
    elRepFab.id = "reports-fab";
    elRepFab.className = "map-fab";
    elRepFab.textContent = "📜";
    elRepFab.setAttribute("aria-label", "Battle Reports");
    document.getElementById("game-root").appendChild(elRepFab);
  }
  elRepFab.addEventListener("click", () => onOpenReports?.());

  let elRankFab = document.getElementById("rank-fab");
  if (!elRankFab) {
    elRankFab = document.createElement("button");
    elRankFab.id = "rank-fab";
    elRankFab.className = "map-fab";
    elRankFab.textContent = "🏆";
    elRankFab.title = "Rankings / Leaderboards";
    elRankFab.setAttribute("aria-label", "Rankings");
    document.getElementById("game-root").appendChild(elRankFab);
  }
  elRankFab.addEventListener("click", () => onOpenRankings?.());

  let elMoveFab = document.getElementById("movements-fab");
  if (!elMoveFab) {
    elMoveFab = document.createElement("button");
    elMoveFab.id = "movements-fab";
    elMoveFab.className = "map-fab";
    elMoveFab.textContent = "🚩";
    elMoveFab.setAttribute("aria-label", "Movements");
    document.getElementById("game-root").appendChild(elMoveFab);
  }
  const movePanel = document.createElement("div");
  movePanel.id = "movements-panel";
  movePanel.className = "movements-panel hidden";
  document.getElementById("game-root").appendChild(movePanel);
  elMoveFab.addEventListener("click", () => {
    movePanel.classList.toggle("hidden");
    renderMovements(store.getState());
  });
  movePanel.addEventListener("click", (e) => {
    const row = e.target.closest("[data-move-id]");
    if (!row) return;
    movePanel.classList.add("hidden");
    onFocusMovement?.(row.getAttribute("data-move-id"));
  });

  function movementLabel(mv) {
    if (mv.returning) return "Return";
    const names = { attack: "Attack", villageRaid: "Raid", support: "Support", villageTrade: "Trade", villageSupply: "Trade", villageDelivery: "Delivery", foundCity: "Colony", conquest: "Conquest", villageClaim: "Claim", aiAttack: "Incoming", training: "Training", storyMission: "Story", pvpConquest: "Siege" };
    return names[mv.kind] || "March";
  }


  let elBoosterBar = document.getElementById("booster-hud-bar");
  if (!elBoosterBar) {
    elBoosterBar = document.createElement("div");
    elBoosterBar.id = "booster-hud-bar";
    elBoosterBar.className = "booster-hud-bar";
    document.getElementById("game-root").appendChild(elBoosterBar);
  }
  elBoosterBar.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-hud-open]");
    if (!btn) return;
    if (btn.getAttribute("data-hud-open") === "stories") onOpenStories?.();
    if (btn.getAttribute("data-hud-open") === "boosters") onOpenBoosters?.();
  });

  function renderBoosterBar(state, now = Date.now()) {
    const active = getActiveBoosters(state, now);
    const invCount = Object.values(getBoosterInventory(state)).reduce((a, b) => a + b, 0);
    const stories = getActiveStoryEvents(state);
    const offeredCount = stories.filter((s) => s.status === "offered").length;
    const pills = [];
    if (stories.length > 0) {
      pills.push('<button class="hud-pill story-pill" data-hud-open="stories">📜 Story' + (offeredCount ? ' <span class="hud-badge">' + offeredCount + "</span>" : "") + "</button>");
    }
    for (const b of active) {
      const m = Math.max(1, Math.ceil(b.remainingMs / 60000));
      const t = m >= 60 ? Math.floor(m / 60) + "h " + (m % 60) + "m" : m + "m";
      const shortName = b.shortName || b.name.replace(" Booster", "").replace(" Boost", "");
      pills.push('<button class="hud-pill booster-active-pill" data-hud-open="boosters">' + b.icon + " " + shortName + " <strong>" + t + "</strong></button>");
    }
    if (invCount > 0 || active.length === 0) {
      pills.push('<button class="hud-pill booster-inv-pill" data-hud-open="boosters">⚡ Boosters' + (invCount ? ' <span class="hud-badge">' + invCount + "</span>" : "") + "</button>");
    }
    elBoosterBar.innerHTML = pills.join("");
  }

  function renderMovements(state, now = Date.now()) {
    const list = (state.movements || []).filter((mv) => incomingVisible(mv, state.cities[mv.toCityId] || getActiveCity(state), now));
    elMoveFab.textContent = list.length ? `🚩 ${list.length}` : "🚩";
    if (movePanel.classList.contains("hidden")) return;
    if (!list.length) {
      movePanel.innerHTML = `<div class="movements-title">Movements</div><p>No armies are marching.</p>`;
      return;
    }
    movePanel.innerHTML = `<div class="movements-title">Movements</div>` + list.map((mv) => {
      const end = mv.returning ? mv.returnsAt : mv.arrivesAt;
      const left = Math.max(0, Math.ceil(((end || now) - now) / 1000));
      const loot = mv.returning && mv.loot ? ` · loot ${Math.round((mv.loot.wood||0)+(mv.loot.stone||0)+(mv.loot.silver||0))}` : "";
      return `<button class="movement-row" data-move-id="${mv.id}"><strong>${movementLabel(mv)}</strong> ${mv.toName || mv.fromName || ""} · ${left}s${loot}</button>`;
    }).join("");
  }

  elArmyFab.addEventListener("click", () => {
    onOpenBarracks?.();
  });

  // Keep the queue and navigation in separate rows so neither can cover the other.
  const bottomHud = document.createElement("nav");
  bottomHud.id = "bottom-hud";
  bottomHud.className = "bottom-hud";
  bottomHud.setAttribute("aria-label", "City navigation");
  const buttonRow = document.createElement("div");
  buttonRow.className = "bottom-hud-buttons";
  buttonRow.append(elMapFab, elSocialFab, elRepFab, elRankFab, elMoveFab, elArmyFab);
  bottomHud.append(elQueuePill, buttonRow);
  document.getElementById("game-root").appendChild(bottomHud);

  const updateBottomHud = () => {
    const rect = bottomHud.getBoundingClientRect();
    document.documentElement.style.setProperty("--bottom-hud-height", (window.innerHeight - rect.top) + "px");
  };
  if (typeof ResizeObserver !== "undefined") new ResizeObserver(updateBottomHud).observe(bottomHud);
  window.addEventListener("resize", updateBottomHud);
  updateBottomHud();

  function render(state, now = Date.now()) {
    renderMovements(state, now);
    renderBoosterBar(state, now);
    const city = getActiveCity(state);
    const rates = getProductionRates(city);
    const pop = getPopulationStats(city, state);
    const cap = getStorageCap(city);
    const armyCount = getTotalArmyCount(city, "land");
    const navyCount = getTotalArmyCount(city, "naval");

    elWood.textContent = Math.floor(city.resources.wood).toLocaleString();
    elStone.textContent = Math.floor(city.resources.stone).toLocaleString();
    elSilver.textContent = Math.floor(city.resources.silver).toLocaleString();
    if (elReputation) elReputation.textContent = Math.floor(Math.max(0, Number(state.reputation) || 0)).toLocaleString();

    for (const key of ["wood", "stone", "silver"]) {
      const pillEl = document.querySelector('.res-pill[data-res="' + key + '"]');
      const b = rates.breakdown?.[key];
      if (pillEl && b) {
        const tr = rates.island;
        pillEl.title = key[0].toUpperCase() + key.slice(1) + ": " + b.beforeIsland.toFixed(1) + "/min before island trait"
          + (tr ? "\n" + tr.name + " (" + formatIslandEffects(tr) + "): " + (b.islandDelta >= 0 ? "+" : "") + b.islandDelta.toFixed(1) + "/min" : "")
          + "\nTotal: +" + rates.perMin[key] + "/min";
      }
    }

    elRateWood.textContent = `+${rates.perMin.wood}/m`;
    elRateStone.textContent = `+${rates.perMin.stone}/m`;
    elRateSilver.textContent = `+${rates.perMin.silver}/m`;

    elPop.textContent = `${pop.free} free`;
    const pill0 = elPop.closest(".res-pop");
    if (pill0) pill0.title = populationTip(pop);
    elStorage.textContent = `${pop.used}/${pop.max} used · Cap ${cap}`;

    elArmyFab.textContent = `⚔️ ${armyCount} · ⛵ ${navyCount}`;

    renderQuest(state);

    if (city.buildQueue.length > 0) {
      const current = city.buildQueue[0];
      const def = BUILDING_DEFS[current.buildingId];
      const left = formatTimeLeft(current.finishesAt - now);
      elQueuePill.classList.remove("hidden");
      elQueuePill.innerHTML = `
        <span class="queue-dot"></span>
        <span>${def.icon} ${def.name} Lv.${current.targetLevel} · ${left}${
        city.buildQueue.length > 1 ? ` (+${city.buildQueue.length - 1})` : ""
      }</span>
      `;
    } else if (city.recruitQueue.length > 0) {
      const current = city.recruitQueue[0];
      const uDef = UNIT_DEFS[current.unitId];
      const left = formatTimeLeft(current.nextUnitAt - now);
      elQueuePill.classList.remove("hidden");
      elQueuePill.innerHTML = `
        <span class="queue-dot"></span>
        <span>${uDef.icon} ${uDef.name} ×${current.remaining} · ${left}</span>
      `;
    } else if (city.navalQueue?.length > 0) {
      const current = city.navalQueue[0];
      const uDef = UNIT_DEFS[current.unitId];
      const left = formatTimeLeft(current.nextUnitAt - now);
      elQueuePill.classList.remove("hidden");
      elQueuePill.innerHTML = `
        <span class="queue-dot"></span>
        <span>${uDef.icon} ${uDef.name} ×${current.remaining} · ${left}</span>
      `;
    } else {
      elQueuePill.classList.add("hidden");
    }
  }

  for (const key of ["wood", "stone", "silver"]) {
    const pillEl = document.querySelector('.res-pill[data-res="' + key + '"]');
    if (!pillEl) continue;
    pillEl.style.cursor = "pointer";
    pillEl.setAttribute("role", "button");
    pillEl.setAttribute("tabindex", "0");
    const showProduction = () => {
      const existing = document.getElementById("production-breakdown");
      if (existing) {
        existing.remove();
        if (existing.dataset.resource === key) return;
      }
      document.getElementById("pop-breakdown")?.remove();
      const st = store.getState();
      const city = getActiveCity(st);
      const rates = getProductionRates(st);
      const b = rates.breakdown[key];
      const tr = rates.island;
      const tip = document.createElement("div");
      tip.id = "production-breakdown";
      tip.className = "production-breakdown";
      tip.dataset.resource = key;
      tip.setAttribute("role", "tooltip");
      const names = { wood: "🪵 Wood", stone: "🪨 Stone", silver: "🪙 Silver" };
      const n = (v) => (Math.round(v * 10) / 10).toFixed(1);
      tip.innerHTML = "<div class='production-breakdown-header'><strong>" + names[key] + " production</strong><button type='button' aria-label='Close production details'>✕</button></div>"
        + "<div class='production-row'><span>Buildings and city bonuses</span><span>" + n(b.beforeIsland) + "/min</span></div>"
        + (tr ? "<div class='production-row'><span>" + tr.icon + " " + tr.name + " (" + (b.islandPct > 0 ? "+" : "") + b.islandPct + "%)</span><span>" + (b.islandDelta >= 0 ? "+" : "") + n(b.islandDelta) + "/min</span></div>" : "")
        + "<div class='production-row production-total'><span>Total</span><span>+" + rates.perMin[key] + "/min</span></div>"
        + (tr ? "<div style='margin-top:8px;line-height:1.4'>" + tr.name + ": " + formatIslandEffects(tr) + "</div>" : "")
        + "<div style='margin-top:6px;font-size:11px'>City bonuses include Temple (+" + Math.round(rates.templeBonusPct) + "%), research, landmarks and active boosters.</div>";
      document.getElementById("game-root").appendChild(tip);
      tip.addEventListener("click", (e) => { e.stopPropagation(); tip.remove(); });
      setTimeout(() => tip.remove(), 8000);
    };
    pillEl.addEventListener("click", showProduction);
    pillEl.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") { e.preventDefault(); showProduction(); }
    });
  }

  const pill = document.querySelector(".res-pop");
  if (pill) {
    pill.style.cursor = "pointer";
    pill.addEventListener("click", () => {
      const existing = document.getElementById("pop-breakdown");
      if (existing) { existing.remove(); return; }
      const st = store.getState();
      const pop = getPopulationStats(getActiveCity(st), st);
      const b = pop.breakdown || {};
      const tip = document.createElement("div");
      tip.id = "pop-breakdown";
      tip.style.cssText = "position:absolute;top:58px;right:8px;z-index:55;background:#f6ecd4;color:#3b2a17;border:2px solid #b98a3c;border-radius:10px;padding:8px 10px;font-size:12px;max-width:230px;box-shadow:0 4px 14px rgba(0,0,0,.35)";
      tip.innerHTML = `<strong>Citizens</strong><br>Free: <b>${pop.free}</b> · Used: ${pop.used} / ${pop.max}<br>Townsfolk: ${b.townsfolk || 0}<br>Buildings: ${b.buildings || 0}<br>Troops in city: ${b.units || 0}<br>In training: ${b.queued || 0}<br>Marching / away: ${b.away || 0}<br>Landmarks: ${b.landmarks || 0}<br><small>Upgrade the Farm to house more citizens.</small>`;
      document.getElementById("game-root").appendChild(tip);
      setTimeout(() => tip.remove(), 6000);
    });
  }

  return { render, showToast };
}

function populationTip(pop) {
  const b = pop.breakdown || {};
  return `Free citizens ${pop.free} of ${pop.max}. Used ${pop.used}: townsfolk ${b.townsfolk || 0}, buildings ${b.buildings || 0}, troops ${b.units || 0}, training ${b.queued || 0}, away ${b.away || 0}, landmarks ${b.landmarks || 0}. Farm raises the cap.`;
}

