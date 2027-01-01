/**
 * Short 3-step first-time tutorial overlay (skippable, remembered in localStorage).
 */

const TUT_KEY = "crotopia_tutorial_done";

const STEPS = [
  {
    icon: "🏛️",
    title: "Welcome to Crotopia",
    text: "Tap any Greek building on your island to upgrade it, train Hoplites at the Barracks, build warships at the Harbor, or worship Olympian Gods at the Temple.",
  },
  {
    icon: "👆",
    title: "Smooth Touch & Mouse Controls",
    text: "Drag with 1 finger to pan, pinch to zoom, and twist with 2 fingers to rotate around your island (desktop: drag, scroll wheel, right-drag).",
  },
  {
    icon: "🗺️",
    title: "Conquer the Aegean",
    text: "Tap 🗺️ World in the bottom-left to demand tribute from Farming Villages, launch land & naval raids on rival AI cities, join an Alliance, and found new Polis!",
  },
];

export function maybeShowTutorial() {
  try {
    if (localStorage.getItem(TUT_KEY)) return;
  } catch {
    return;
  }

  let step = 0;
  const backdrop = document.createElement("div");
  backdrop.id = "tutorial-backdrop";
  backdrop.className = "popup-backdrop";
  backdrop.style.zIndex = "50";

  function finish() {
    try {
      localStorage.setItem(TUT_KEY, "1");
    } catch {}
    backdrop.remove();
  }

  function render() {
    const s = STEPS[step];
    const isLast = step === STEPS.length - 1;
    backdrop.innerHTML = `
      <div class="popup-card" style="max-width:400px">
        <div class="popup-header">
          <div class="popup-title-wrap">
            <span class="popup-icon">${s.icon}</span>
            <div>
              <h2 class="popup-title">${s.title}</h2>
              <div class="popup-subtitle">Guide ${step + 1} / ${STEPS.length}</div>
            </div>
          </div>
          <button class="btn-close" data-tut-skip="true" aria-label="Skip">✕</button>
        </div>
        <div class="popup-body">
          <p class="building-desc" style="font-size:14px;color:#231b12">${s.text}</p>
          <div class="popup-actions">
            <button class="btn-secondary" data-tut-skip="true">Skip</button>
            <button class="btn-primary" data-tut-next="true">${isLast ? "Start Playing" : "Next →"}</button>
          </div>
        </div>
      </div>
    `;
  }
  const addIslandChoice = () => {
    if (step !== STEPS.length - 1) return;
    const actions = backdrop.querySelector(".popup-actions");
    if (!actions || actions.querySelector("[data-tut-islands]")) return;
    const b = document.createElement("button");
    b.className = "btn-secondary";
    b.dataset.tutIslands = "true";
    b.textContent = "🏝️ Choose starting island";
    actions.appendChild(b);
  };
  backdrop.addEventListener("click", (e) => {
    if (e.target.closest("[data-tut-next]")) setTimeout(addIslandChoice, 0);
  });
  backdrop.addEventListener("click", (e) => {
    if (e.target.closest("[data-tut-islands]")) {
      finish();
      window.dispatchEvent(new Event("crotopia:choose-starting-island"));
      return;
    }
    if (e.target.closest("[data-tut-skip]")) {
      finish();
    } else if (e.target.closest("[data-tut-next]")) {
      if (step < STEPS.length - 1) {
        step += 1;
        render();
      } else {
        finish();
      }
    }
  });

  render();
  document.getElementById("game-root").appendChild(backdrop);
}
