import {
  BUILDING_DEFS,
  BUILDING_ORDER,
  canAfford,
  getEffectiveLevel,
  getPopulationStats,
  getUpgradeCost,
} from "../game/production.js";
import { MAX_BUILD_QUEUE } from "../game/state.js";

function formatDuration(sec) {
  if (sec < 60) return `${sec}s`;
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return s ? `${m}m ${s}s` : `${m}m`;
}

function formatLeft(ms) {
  const sec = Math.max(0, Math.ceil(ms / 1000));
  return formatDuration(sec);
}

/**
 * Controls the popup modal (hidden by default):
 * - Single building detail popup when tapping Timber Camp, Quarry, Farm, Temple, Barracks, Harbor
 * - Full Senate Upgrade Panel when tapping Senate (or clicking "Open Senate" from a building popup)
 */
export function createSenateUI(store, { onClose, showToast } = {}) {
  const backdrop = document.getElementById("popup-backdrop");
  const card = document.getElementById("popup-card");

  let activeMode = null; // null | { kind: 'building', buildingId } | { kind: 'senate' }

  function close() {
    activeMode = null;
    backdrop.classList.add("hidden");
    card.innerHTML = "";
    if (typeof onClose === "function") onClose();
  }

  function openBuilding(buildingId) {
    if (buildingId === "senate") {
      openSenate();
      return;
    }
    activeMode = { kind: "building", buildingId };
    backdrop.classList.remove("hidden");
    render(store.getState());
  }

  function openSenate() {
    activeMode = { kind: "senate" };
    backdrop.classList.remove("hidden");
    render(store.getState());
  }

  function renderCostChips(state, cost, popFree) {
    const wOk = state.resources.wood >= cost.wood;
    const sOk = state.resources.stone >= cost.stone;
    const gOk = state.resources.silver >= cost.silver;
    const pOk = popFree >= cost.pop;

    return `
      <div class="cost-row">
        <span class="cost-chip ${wOk ? "sufficient" : "insufficient"}">🪵 ${cost.wood}</span>
        <span class="cost-chip ${sOk ? "sufficient" : "insufficient"}">🪨 ${cost.stone}</span>
        <span class="cost-chip ${gOk ? "sufficient" : "insufficient"}">🪙 ${cost.silver}</span>
        ${
          cost.pop > 0
            ? `<span class="cost-chip ${pOk ? "sufficient" : "insufficient"}">👥 ${cost.pop}</span>`
            : ""
        }
        <span class="cost-chip">⏱ ${formatDuration(cost.durationSec)}</span>
      </div>
    `;
  }

  function renderQueueSection(state, now) {
    if (state.buildQueue.length === 0) return "";
    const itemsHtml = state.buildQueue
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
                <button class="btn-cancel" data-cancel-idx="${idx}">Cancel</button>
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
        <div class="section-label">Construction Queue (${state.buildQueue.length}/${MAX_BUILD_QUEUE})</div>
        ${itemsHtml}
      </div>
    `;
  }

  function renderBuildingView(state, buildingId, now) {
    const def = BUILDING_DEFS[buildingId];
    if (!def) return;
    const curLvl = state.buildings[buildingId]?.level ?? 0;
    const effLvl = getEffectiveLevel(state, buildingId);
    const nextLvl = effLvl + 1;
    const isMax = nextLvl > def.maxLevel;
    const cost = isMax ? null : getUpgradeCost(state, buildingId, nextLvl);
    const pop = getPopulationStats(state);
    const queueFull = state.buildQueue.length >= MAX_BUILD_QUEUE;
    const affordable =
      !isMax && !queueFull && canAfford(state.resources, cost) && pop.free >= cost.pop;

    card.innerHTML = `
      <div class="popup-header">
        <div class="popup-title-wrap">
          <span class="popup-icon">${def.icon}</span>
          <div>
            <h2 class="popup-title">${def.name}</h2>
            <div class="popup-subtitle">Level ${curLvl}${effLvl > curLvl ? ` (upgrading → ${effLvl})` : ""}</div>
          </div>
        </div>
        <button class="btn-close" data-close="true" aria-label="Close">✕</button>
      </div>
      <div class="popup-body">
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
        ${renderQueueSection(state, now)}
        ${
          isMax
            ? ""
            : `
          <div>
            <div class="section-label" style="margin-bottom:6px">
              ${curLvl === 0 ? "Construction Cost" : `Upgrade to Level ${nextLvl}`}
            </div>
            ${renderCostChips(state, cost, pop.free)}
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
      </div>
    `;
  }

  function renderSenateView(state, now) {
    const senateLvl = state.buildings.senate?.level ?? 1;
    const pop = getPopulationStats(state);
    const queueFull = state.buildQueue.length >= MAX_BUILD_QUEUE;

    const rowsHtml = BUILDING_ORDER.map((id) => {
      const def = BUILDING_DEFS[id];
      const curLvl = state.buildings[id]?.level ?? 0;
      const effLvl = getEffectiveLevel(state, id);
      const nextLvl = effLvl + 1;
      const isMax = nextLvl > def.maxLevel;
      const cost = isMax ? null : getUpgradeCost(state, id, nextLvl);
      const canDo =
        !isMax && !queueFull && canAfford(state.resources, cost) && pop.free >= cost.pop;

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
                : `<button class="btn-upgrade-sm" data-upgrade="${id}" ${canDo ? "" : "disabled"}>
                    ${curLvl === 0 ? "Build" : `Lv. ${nextLvl}`}
                  </button>`
            }
          </div>
          ${isMax ? "" : `<div class="senate-row-bottom">${renderCostChips(state, cost, pop.free)}</div>`}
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
        ${renderQueueSection(state, now)}
        <div class="section-label">Island Buildings</div>
        <div class="senate-list">${rowsHtml}</div>
      </div>
    `;
  }

  function render(state, now = Date.now()) {
    if (!activeMode) return;
    if (activeMode.kind === "senate") {
      renderSenateView(state, now);
    } else {
      renderBuildingView(state, activeMode.buildingId, now);
    }
  }

  backdrop.addEventListener("click", (e) => {
    if (e.target === backdrop) close();
  });

  card.addEventListener("click", (e) => {
    if (e.target.closest("[data-close]")) {
      close();
      return;
    }
    if (e.target.closest("[data-open-senate]")) {
      openSenate();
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
    const cancelBtn = e.target.closest("[data-cancel-idx]");
    if (cancelBtn) {
      const idx = Number(cancelBtn.getAttribute("data-cancel-idx"));
      const res = store.dispatch({ type: "cancelUpgrade", index: idx });
      if (res.ok) {
        showToast?.("Upgrade cancelled (80% refunded)");
        render(store.getState());
      }
    }
  });

  window.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && activeMode) close();
  });

  return {
    openBuilding,
    openSenate,
    close,
    render,
    isOpen: () => activeMode !== null,
  };
}
