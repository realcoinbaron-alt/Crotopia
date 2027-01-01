import { BUILD_VERSION } from "../version.js";
import { STATE_VERSION } from "../game/state.js";

export function createSettings({ audio, onAudioChange }) {
  const root = document.getElementById("game-root");
  const button = document.createElement("button");
  button.id = "settings-fab";
  button.className = "map-fab";
  button.type = "button";
  button.textContent = "⚙️";
  button.setAttribute("aria-label", "Settings");
  button.setAttribute("aria-haspopup", "dialog");
  root.appendChild(button);

  let overlay = null;
  function close() {
    overlay?.remove();
    overlay = null;
    button.focus({ preventScroll: true });
  }

  function make(tag, text, className = "") {
    const el = document.createElement(tag);
    if (text) el.textContent = text;
    if (className) el.className = className;
    return el;
  }

  function render(confirm = false) {
    overlay?.remove();
    overlay = make("div", "", "settings-overlay");
    overlay.id = "settings-overlay";
    const panel = make("div", "", "settings-panel");
    panel.setAttribute("role", confirm ? "alertdialog" : "dialog");
    panel.setAttribute("aria-modal", "true");
    panel.setAttribute("aria-labelledby", "settings-title");
    const title = make("h2", confirm ? "Reset game?" : "Settings");
    title.id = "settings-title";
    panel.appendChild(title);

    if (confirm) {
      panel.appendChild(make("p", "This permanently deletes your saved Crotopia game, test worlds and preferences on this device and starts the tutorial again."));
      const confirmButton = make("button", "Delete and start fresh", "settings-button settings-danger");
      confirmButton.id = "confirm-reset";
      confirmButton.addEventListener("click", () => {
        for (const b of panel.querySelectorAll("button")) b.disabled = true;
        confirmButton.textContent = "Resetting…";
        window.CROTOPIA_UPDATE.reset();
      });
      const cancel = make("button", "Cancel", "settings-button");
      cancel.id = "cancel-reset";
      cancel.addEventListener("click", () => render(false));
      panel.append(confirmButton, cancel);
    } else {
      const sound = make("button", "", "settings-button");
      const updateSound = () => { sound.textContent = audio.isMuted() ? "🔇 Sound & music: Off" : "🔊 Sound & music: On"; };
      updateSound();
      sound.addEventListener("click", () => {
        onAudioChange(audio.toggleMute());
        updateSound();
      });
      const reset = make("button", "Reset game", "settings-button settings-danger");
      reset.id = "reset-game";
      reset.addEventListener("click", () => render(true));
      const closeButton = make("button", "Close", "settings-button");
      closeButton.id = "close-settings";
      closeButton.addEventListener("click", close);
      const version = make("div", "Crotopia version " + (window.CROTOPIA_UPDATE?.version || BUILD_VERSION) + " · Save v" + STATE_VERSION, "settings-version");
      version.id = "settings-version";
      panel.append(sound, reset, closeButton, version);
    }

    overlay.appendChild(panel);
    overlay.addEventListener("click", (e) => { if (e.target === overlay) close(); });
    for (const type of ["pointerdown", "touchstart", "wheel"]) {
      overlay.addEventListener(type, (e) => e.stopPropagation(), { passive: true });
    }
    root.appendChild(overlay);
    (panel.querySelector(confirm ? "#cancel-reset" : "#close-settings"))?.focus({ preventScroll: true });
  }

  button.addEventListener("click", () => render(false));
  document.addEventListener("keydown", (e) => {
    if (overlay && e.key === "Escape") close();
  });
}
