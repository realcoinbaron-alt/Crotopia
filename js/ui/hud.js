import {
  BUILDING_DEFS,
  getPopulationStats,
  getProductionRates,
  getStorageCap,
} from "../game/production.js";
import { getActiveQuest } from "../game/quests.js";

function formatTimeLeft(ms) {
  const sec = Math.max(0, Math.ceil(ms / 1000));
  if (sec < 60) return `${sec}s`;
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}m ${s}s`;
}

/**
 * Manages the top resource HUD, compact active quest widget, build queue pill, and toasts.
 */
export function createHud(store, { onOpenSenate } = {}) {
  const elWood = document.getElementById("res-wood");
  const elStone = document.getElementById("res-stone");
  const elSilver = document.getElementById("res-silver");
  const elRateWood = document.getElementById("rate-wood");
  const elRateStone = document.getElementById("rate-stone");
  const elRateSilver = document.getElementById("rate-silver");
  const elPop = document.getElementById("res-pop");
  const elStorage = document.getElementById("res-storage");
  const elQuest = document.getElementById("quest-widget");
  const elQueuePill = document.getElementById("queue-pill");
  const elToasts = document.getElementById("toast-container");

  let questCollapsed = false;
  let lastQuestSignature = "";

  function showToast(message) {
    const toast = document.createElement("div");
    toast.className = "toast";
    toast.textContent = message;
    elToasts.appendChild(toast);
    setTimeout(() => {
      toast.remove();
    }, 2800);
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
      <div class="quest-card ${active.completed ? "quest-ready" : ""}" data-role="quest-toggle">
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
    if (e.target.closest("[data-role='quest-toggle']")) {
      questCollapsed = !questCollapsed;
      renderQuest(store.getState());
    }
  });

  elQueuePill.addEventListener("click", () => {
    if (typeof onOpenSenate === "function") onOpenSenate();
  });

  function render(state, now = Date.now()) {
    const rates = getProductionRates(state);
    const pop = getPopulationStats(state);
    const cap = getStorageCap(state);

    elWood.textContent = Math.floor(state.resources.wood).toLocaleString();
    elStone.textContent = Math.floor(state.resources.stone).toLocaleString();
    elSilver.textContent = Math.floor(state.resources.silver).toLocaleString();

    elRateWood.textContent = `+${rates.perMin.wood}/m`;
    elRateStone.textContent = `+${rates.perMin.stone}/m`;
    elRateSilver.textContent = `+${rates.perMin.silver}/m`;

    elPop.textContent = `${pop.used}/${pop.max}`;
    elStorage.textContent = `Cap ${cap}`;

    renderQuest(state);

    if (state.buildQueue.length > 0) {
      const current = state.buildQueue[0];
      const def = BUILDING_DEFS[current.buildingId];
      const left = formatTimeLeft(current.finishesAt - now);
      elQueuePill.classList.remove("hidden");
      elQueuePill.innerHTML = `
        <span class="queue-dot"></span>
        <span>${def.icon} ${def.name} Lv.${current.targetLevel} · ${left}${
        state.buildQueue.length > 1 ? ` (+${state.buildQueue.length - 1})` : ""
      }</span>
      `;
    } else {
      elQueuePill.classList.add("hidden");
    }
  }

  return { render, showToast };
}
