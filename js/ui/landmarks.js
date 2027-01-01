/**
 * Landmark chooser & management sheet (mobile-first).
 */
import { LANDMARK_DEFS, LANDMARK_ORDER, LANDMARK_RULES, getLandmarkCost, validateLandmarkChoice } from "../game/landmarks.js";
import { getActiveCity } from "../game/state.js";

const fmt = (n) => Math.round(n).toLocaleString("en-US");
function dur(sec) {
  const h = Math.floor(sec / 3600);
  const m = Math.round((sec % 3600) / 60);
  return h ? h + "h " + m + "m" : m + "m";
}
function costLine(c) {
  return "🪵 " + fmt(c.wood) + " · 🪨 " + fmt(c.stone) + " · 🪙 " + fmt(c.silver) + " · ⏳ " + dur(c.durationSec);
}

export function createLandmarkUI(store, { showToast } = {}) {
  const root = document.createElement("div");
  root.id = "landmark-sheet";
  root.className = "landmark-sheet hidden";
  document.getElementById("game-root").appendChild(root);
  const style = document.createElement("style");
  style.textContent = `
  .landmark-sheet { position: absolute; inset: 0; z-index: 60; background: rgba(10, 14, 22, 0.62); display: flex; align-items: flex-end; justify-content: center; }
  .landmark-sheet.hidden { display: none; }
  .lm-panel { width: 100%; max-width: 520px; max-height: 88%; overflow-y: auto; background: linear-gradient(#f6ecd4, #e9d8b4); color: #3b2a17; border-radius: 18px 18px 0 0; border: 2px solid #b98a3c; padding: 12px 12px 18px; box-shadow: 0 -6px 24px rgba(0,0,0,.4); font-size: 13px; }
  .lm-head { display: flex; justify-content: space-between; align-items: center; gap: 8px; }
  .lm-head h2 { margin: 0; font-size: 17px; font-family: Georgia, serif; }
  .lm-close { border: none; background: #7a4b22; color: #fff; border-radius: 50%; width: 30px; height: 30px; font-size: 16px; }
  .lm-note { margin: 6px 0 8px; font-size: 12px; color: #5a4326; }
  .lm-card { background: rgba(255,255,255,.55); border: 1px solid #c9a86a; border-radius: 10px; padding: 8px; margin-bottom: 8px; }
  .lm-card.taken { opacity: .55; }
  .lm-title { display: flex; justify-content: space-between; font-weight: bold; font-size: 14px; }
  .lm-cat { font-weight: normal; font-size: 11px; color: #7a5a2a; }
  .lm-eff { margin: 4px 0; padding-left: 16px; }
  .lm-eff li { margin: 1px 0; }
  .lm-cost { font-size: 12px; margin: 3px 0 6px; }
  .lm-btn { border: 1px solid #8a5a1e; background: linear-gradient(#f0c35a, #d39a2e); color: #3a2408; border-radius: 8px; padding: 7px 12px; font-weight: bold; }
  .lm-btn[disabled] { opacity: .5; }
  .lm-btn.danger { background: linear-gradient(#e08a70, #b8503a); color: #fff; }
  .lm-confirm { background: #fff6e0; border: 2px solid #b8503a; border-radius: 10px; padding: 10px; margin-top: 6px; }
  .lm-row { display: flex; gap: 8px; flex-wrap: wrap; margin-top: 6px; }
  `;
  document.head.appendChild(style);

  let slot = 0;
  let pending = null; // { kind, id }
  let open = false;

  function toast(msg) { if (showToast) showToast(msg); }

  function render() {
    if (!open) return;
    const state = store.getState();
    const city = getActiveCity(state);
    const now = Date.now();
    const l = city.landmarks?.[slot] || null;
    const senate = city.buildings?.senate?.level ?? 0;
    let html = '<div class="lm-panel"><div class="lm-head"><h2>' + (l ? LANDMARK_DEFS[l.id].icon + " " + LANDMARK_DEFS[l.id].name : "Landmark plot " + (slot + 1)) + '</h2><button class="lm-close" data-lm="close">✕</button></div>';

    if (l) {
      const def = LANDMARK_DEFS[l.id];
      html += '<p class="lm-note">Level ' + l.level + " / " + LANDMARK_RULES.maxLevel + (l.build ? " · building to Lv." + l.build.targetLevel + " · " + Math.max(0, Math.ceil((l.build.finishesAt - now) / 60000)) + " min left" : "") + "</p>";
      html += '<div style="font-weight:bold;font-size:12px;margin-top:4px">Current (Lv.' + Math.max(1, l.level) + '):</div>';
      html += '<ul class="lm-eff">' + def.effectLines(Math.max(1, l.level)).map((e) => "<li>" + e + "</li>").join("") + "</ul>";
      if (l.level < LANDMARK_RULES.maxLevel) {
        html += '<div style="font-weight:bold;font-size:12px;margin-top:4px;color:#5a4326">Next (Lv.' + (l.level + 1) + '):</div>';
        html += '<ul class="lm-eff" style="color:#4a371e">' + def.effectLines(l.level + 1).map((e) => "<li>" + e + "</li>").join("") + "</ul>";
      }
      if (!l.build && l.level < LANDMARK_RULES.maxLevel) {
        const c = getLandmarkCost(l.id, l.level + 1);
        html += '<div class="lm-cost">Upgrade to Lv.' + (l.level + 1) + ": " + costLine(c) + "</div>";
      }
      html += '<div class="lm-row">';
      if (!l.build && l.level < LANDMARK_RULES.maxLevel) html += '<button class="lm-btn" data-lm="upgrade">Upgrade</button>';
      if (def.id === "theater" && l.level >= 1) html += '<button class="lm-btn" data-lm="festival"' + (city.festivalReadyAt > now ? " disabled" : "") + ">Hold Festival (600 🪙)</button>";
      html += '<button class="lm-btn danger" data-lm="askDemolish">Demolish</button></div>';
      if (pending?.kind === "demolish") {
        html += '<div class="lm-confirm"><strong>Demolish ' + def.name + '?</strong><br>You get back only 50% of the resources spent, and the plot stays closed for 6 hours.<div class="lm-row"><button class="lm-btn danger" data-lm="demolish">Yes, demolish</button><button class="lm-btn" data-lm="cancel">Cancel</button></div></div>';
      }
    } else {
      const owned = (city.landmarks || []).filter(Boolean).map((x) => LANDMARK_DEFS[x.id].name);
      html += '<p class="lm-note"><strong>Choose 2 of 8 landmarks per city.</strong> This city holds ' + owned.length + "/2" + (owned.length ? " (" + owned.join(", ") + ")" : "") + ". The choice is permanent unless you demolish (lose 50% + 6h cooldown).";
      if (senate < LANDMARK_RULES.unlockSenateLevel) html += "<br>🔒 Unlocks at Senate Lv." + LANDMARK_RULES.unlockSenateLevel + " (now Lv." + senate + ").";
      if (city.landmarkCooldownUntil > now) html += "<br>⏳ Plot clearing: " + Math.ceil((city.landmarkCooldownUntil - now) / 60000) + " min left.";
      html += "</p>";
      for (const id of LANDMARK_ORDER) {
        const def = LANDMARK_DEFS[id];
        const err = validateLandmarkChoice(state, city, slot, id, now);
        const c = getLandmarkCost(id, 1);
        const afford = city.resources.wood >= c.wood && city.resources.stone >= c.stone && city.resources.silver >= c.silver;
        html += '<div class="lm-card' + (err && err.includes("already") ? " taken" : "") + '"><div class="lm-title"><span>' + def.icon + " " + def.name + '</span><span class="lm-cat">' + def.category + "</span></div>";
        html += '<ul class="lm-eff">' + def.effectLines(1).map((e) => "<li>" + e + "</li>").join("") + "</ul>";
        html += '<div style="font-size:11px;color:#6b5028;margin-bottom:4px"><b>At Lv.20:</b> ' + def.effectLines(20).map((e) => e.replace(/ \(up to [^)]+\)/g, "")).join(" · ") + '</div>';
        html += '<div class="lm-cost">' + costLine(c) + "</div>";
        if (pending?.kind === "build" && pending.id === id) {
          html += '<div class="lm-confirm"><strong>Build ' + def.name + ' here?</strong><br>This choice is permanent. You can only change it by demolishing, which returns 50% and locks the plot for 6 hours.<div class="lm-row"><button class="lm-btn" data-lm="build" data-id="' + id + '">Confirm: build ' + def.name + '</button><button class="lm-btn" data-lm="cancel">Cancel</button></div></div>';
        } else {
          html += '<button class="lm-btn" data-lm="ask" data-id="' + id + '"' + (err ? " disabled" : "") + ">" + (err ? err : afford ? "Choose " + def.name : "Not enough resources") + "</button>";
        }
        html += "</div>";
      }
    }
    html += "</div>";
    root.innerHTML = html;
  }

  root.addEventListener("click", (e) => {
    if (e.target === root) { close(); return; }
    const b = e.target.closest("[data-lm]");
    if (!b) return;
    const act = b.getAttribute("data-lm");
    const id = b.getAttribute("data-id");
    if (act === "close") return close();
    if (act === "ask") { pending = { kind: "build", id }; return render(); }
    if (act === "askDemolish") { pending = { kind: "demolish" }; return render(); }
    if (act === "cancel") { pending = null; return render(); }
    let res = null;
    if (act === "build") res = store.dispatch({ type: "buildLandmark", slot, landmarkId: id });
    if (act === "upgrade") res = store.dispatch({ type: "upgradeLandmark", slot });
    if (act === "demolish") res = store.dispatch({ type: "demolishLandmark", slot });
    if (act === "festival") res = store.dispatch({ type: "holdFestival" });
    pending = null;
    if (res && !res.ok) toast(res.error || "Action failed");
    else if (res && act === "build") toast("Construction of " + LANDMARK_DEFS[id].name + " has begun");
    else if (res && act === "festival") toast("Festival held! Village mood +" + res.mood);
    render();
  });

  function openSlot(i) { slot = i; pending = null; open = true; root.classList.remove("hidden"); render(); }
  function close() { open = false; pending = null; root.classList.add("hidden"); }
  store.subscribe(() => render());
  return { openSlot, close, isOpen: () => open, refresh: render };
}
