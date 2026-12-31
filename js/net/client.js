/**
 * Optional Multiplayer WebSocket Client.
 * Activates when ?server=ws://... (or localStorage crotopia_server_url) is provided;
 * otherwise cleanly stays in local simulation mode.
 */

export function createNetClient(store, { onToast, onChat, onPresence } = {}) {
  const params = new URLSearchParams(window.location.search);
  const serverUrl = params.get("server") || localStorage.getItem("crotopia_server_url") || "";
  const guestName =
    params.get("name") ||
    localStorage.getItem("crotopia_player_name") ||
    store.getState().playerName ||
    "Archon";

  if (!serverUrl) {
    return {
      connected: false,
      mode: "local",
      sendAction: null,
      sendChat: () => false,
    };
  }

  let ws = null;
  let connected = false;
  let reqSeq = 0;

  function connect() {
    try {
      ws = new WebSocket(serverUrl);
    } catch {
      onToast?.("⚠️ Could not connect to server — running locally");
      return;
    }

    ws.addEventListener("open", () => {
      connected = true;
      ws.send(JSON.stringify({ type: "login", name: guestName }));
      onToast?.(`🌐 Connected to Crotopia server as ${guestName}`);
    });

    ws.addEventListener("message", (ev) => {
      let msg;
      try {
        msg = JSON.parse(ev.data);
      } catch {
        return;
      }
      if (msg.type === "snapshot" || msg.type === "actionResult") {
        if (msg.state) {
          const cur = store.getState();
          Object.assign(cur, msg.state);
          // Notify subscribers via tick
          store.tick(Date.now());
        }
        if (msg.type === "actionResult" && msg.result && !msg.result.ok) {
          onToast?.(msg.result.error || "Action rejected by server");
        }
      } else if (msg.type === "chat" && msg.message) {
        onChat?.(msg.message);
      } else if (msg.type === "presence") {
        onPresence?.(msg.online || []);
      }
    });

    ws.addEventListener("close", () => {
      connected = false;
    });
  }

  connect();

  return {
    get connected() {
      return connected;
    },
    mode: "remote",
    sendAction(action) {
      if (!connected || !ws) return false;
      ws.send(JSON.stringify({ type: "action", requestId: ++reqSeq, action }));
      return true;
    },
    sendChat(text) {
      if (!connected || !ws) return false;
      ws.send(JSON.stringify({ type: "chat", text }));
      return true;
    },
  };
}
