import { BOOSTER_DEFS, getActiveBoosters, getBoosterInventory } from "../game/boosters.js";
import { getActiveStoryEvents } from "../game/stories.js";

function fmtDur(sec) {
  const s = Math.max(0, Math.ceil(sec));
  if (s < 60) return s + "s";
  const m = Math.floor(s / 60);
  if (m < 60) return m + "m";
  const h = Math.floor(m / 60);
  const rem = m % 60;
  return rem ? h + "h " + rem + "m" : h + "h";
}

function fmtMs(ms) {
  return fmtDur(ms / 1000);
}

function esc(s) {
  return String(s ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

/**
 * Mobile-first Story Event illustrated card modal + Booster Inventory modal.
 */
export function createStoriesUI(store, { showToast } = {}) {
  let modal = document.getElementById("story-modal");
  if (!modal) {
    modal = document.createElement("div");
    modal.id = "story-modal";
    modal.className = "modal-backdrop hidden";
    modal.innerHTML = '<div class="modal-sheet story-sheet" id="story-sheet"></div>';
    document.getElementById("game-root").appendChild(modal);
  }
  const sheet = modal.querySelector("#story-sheet");
  let mode = null; // "stories" | "boosters" | null

  function close() {
    mode = null;
    modal.classList.add("hidden");
  }

  modal.addEventListener("click", (e) => {
    if (e.target === modal) close();
  });

  function renderStories() {
    const state = store.getState();
    const now = Date.now();
    const events = getActiveStoryEvents(state);
    const invCount = Object.values(getBoosterInventory(state)).reduce((a, b) => a + b, 0);

    const cardsHtml = events.length
      ? events.map((ev) => {
          const inProg = ev.status === "in_progress";
          const remMs = Math.max(0, (ev.finishesAt || now) - now);
          const optsHtml = inProg
            ? '<div class="story-in-progress">⚔️ Your troops are on this mission — returning in <strong>' + fmtMs(remMs) + "</strong></div>"
            : '<div class="story-options">' +
              ev.options.map((opt) => {
                const bDef = BOOSTER_DEFS[opt.rewardBooster];
                const reqText = opt.kind === "troops"
                  ? "⚔️ Send " + opt.troopsRequired + " troops (" + fmtDur(opt.durationSec) + ")"
                  : opt.kind === "resource"
                    ? "📦 Spend " + opt.resourceAmount + " " + opt.resource
                    : "🏛️ Answer the riddle";
                const rewardText = bDef ? bDef.icon + " " + bDef.name + " (" + (bDef.description || bDef.effectText || bDef.desc || '') + ")" : opt.rewardBooster;
                return `
                  <button class="story-opt-btn" data-action="accept-story" data-event-id="${esc(ev.id)}" data-option-id="${esc(opt.id)}">
                    <div class="story-opt-title">${esc(opt.label)}</div>
                    <div class="story-opt-meta">${esc(reqText)}</div>
                    <div class="story-opt-reward">Reward: ${esc(rewardText)}</div>
                  </button>
                `;
              }).join("") +
              '<button class="story-decline-btn" data-action="decline-story" data-event-id="' + esc(ev.id) + '">Dismiss Event</button>' +
              "</div>";

          return `
            <article class="story-card">
              <div class="story-banner">
                <div class="story-icon">${esc(ev.icon || "📜")}</div>
                <div>
                  <div class="story-island-tag">🏝️ ${esc(ev.islandName)} · Island Chronicle</div>
                  <h3 class="story-title">${esc(ev.title)}</h3>
                </div>
              </div>
              <p class="story-body">${esc(ev.story || ev.prompt || ev.description || ev.body || ev.narrative || ev.text || '')}</p>
              ${optsHtml}
            </article>
          `;
        }).join("")
      : '<div class="story-empty">No active island stories right now. New chronicles arrive every 20 minutes on islands where you hold cities.</div>';

    sheet.innerHTML = `
      <div class="modal-header">
        <div>
          <div class="modal-subtitle">Island Chronicles · ${events.length} Active</div>
          <h2 class="modal-title">📜 Island Stories</h2>
        </div>
        <div style="display:flex;gap:6px;align-items:center">
          <button class="hud-pill" data-action="switch-boosters">⚡ Boosters (${invCount})</button>
          <button class="modal-close" data-action="close" aria-label="Close">✕</button>
        </div>
      </div>
      <div class="modal-body story-body-scroll">
        ${cardsHtml}
      </div>
    `;
  }

  function renderBoosters() {
    const state = store.getState();
    const now = Date.now();
    const active = getActiveBoosters(state, now);
    const inv = getBoosterInventory(state);

    const activeHtml = active.length
      ? '<div class="booster-section-title">Active Now</div><div class="booster-active-list">' +
        active.map((b) => `
          <div class="booster-active-card">
            <span class="booster-emoji">${b.icon}</span>
            <div class="booster-info">
              <div class="booster-name">${esc(b.name)}</div>
              <div class="booster-desc">${esc((b.description || b.effectText || b.desc || ''))}</div>
            </div>
            <div class="booster-timer">${fmtMs(b.remainingMs)}</div>
          </div>
        `).join("") +
        "</div>"
      : '<div class="booster-empty-note">No boosters active right now. Activate one below or earn more from Island Stories!</div>';

    const invRows = Object.values(BOOSTER_DEFS).map((def) => {
      const qty = inv[def.id] || 0;
      const isActive = active.some((a) => a.id === def.id);
      return `
        <div class="booster-inv-card ${qty > 0 ? "has-stock" : ""}">
          <span class="booster-emoji">${def.icon}</span>
          <div class="booster-info">
            <div class="booster-name">${esc(def.name)} <span class="booster-qty">×${qty}</span></div>
            <div class="booster-desc">${esc((def.description || def.effectText || def.desc || ''))} · ${fmtDur(def.durationSec)}</div>
          </div>
          <button class="action-btn ${qty > 0 ? "" : "secondary"}" data-action="activate-booster" data-booster-id="${def.id}" ${qty > 0 ? "" : "disabled"}>
            ${isActive ? "Extend" : "Activate"}
          </button>
        </div>
      `;
    }).join("");

    sheet.innerHTML = `
      <div class="modal-header">
        <div>
          <div class="modal-subtitle">Temporary City & Army Buffs</div>
          <h2 class="modal-title">⚡ Boosters</h2>
        </div>
        <div style="display:flex;gap:6px;align-items:center">
          <button class="hud-pill" data-action="switch-stories">📜 Stories</button>
          <button class="modal-close" data-action="close" aria-label="Close">✕</button>
        </div>
      </div>
      <div class="modal-body story-body-scroll">
        ${activeHtml}
        <div class="booster-section-title">Booster Inventory</div>
        <div class="booster-inv-list">${invRows}</div>
      </div>
    `;
  }

  sheet.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-action]");
    if (!btn) return;
    const act = btn.getAttribute("data-action");
    if (act === "close") return close();
    if (act === "switch-boosters") { mode = "boosters"; return renderBoosters(); }
    if (act === "switch-stories") { mode = "stories"; return renderStories(); }

    if (act === "accept-story") {
      const eventId = btn.getAttribute("data-event-id");
      const optionId = btn.getAttribute("data-option-id");
      const res = store.dispatch({ type: "acceptStoryEvent", eventId, optionId });
      if (!res?.ok) {
        showToast?.(res?.error || "Cannot start story mission");
        return;
      }
      const bDef = BOOSTER_DEFS[res.rewardBooster];
      if (res.immediate) {
        showToast?.("Story complete! Earned " + (bDef ? bDef.icon + " " + bDef.name : "a booster"));
      } else {
        showToast?.("Troops dispatched on story mission!");
      }
      renderStories();
      return;
    }

    if (act === "decline-story") {
      const eventId = btn.getAttribute("data-event-id");
      store.dispatch({ type: "declineStoryEvent", eventId });
      renderStories();
      return;
    }

    if (act === "activate-booster") {
      const boosterId = btn.getAttribute("data-booster-id");
      const res = store.dispatch({ type: "activateBooster", boosterId });
      if (!res?.ok) {
        showToast?.(res?.error || "Could not activate booster");
        return;
      }
      const bDef = BOOSTER_DEFS[boosterId];
      showToast?.((bDef?.icon || "⚡") + " " + (bDef?.name || boosterId) + " activated!");
      renderBoosters();
    }
  });

  function openStories() {
    mode = "stories";
    modal.classList.remove("hidden");
    renderStories();
  }

  function openBoosters() {
    mode = "boosters";
    modal.classList.remove("hidden");
    renderBoosters();
  }

  function render() {
    if (mode === "stories") renderStories();
    else if (mode === "boosters") renderBoosters();
  }

  return { openStories, openBoosters, close, render, isOpen: () => mode !== null };
}
