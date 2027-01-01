# Crotopia — Mediterranean Island Strategy Game

A mobile-first 3D Greek island strategy game inspired by Grepolis, built with vanilla ES modules and Three.js (zero build step, GitHub Pages-ready) with an optional authoritative Node multiplayer server sharing the exact same pure game logic.

## Live Demo
- **GitHub Pages:** https://realcoinbaron-alt.github.io/Crotopia/

## Implemented Features (Stages 1–11)
1. **Army & Recruitment:** Barracks queue for Swordsmen, Slingers, Archers, Hoplites, Horsemen, Chariots, and Catapults with blunt/sharp/distance combat stats, loot capacity, unit roster UI, and visible patrolling Hoplite NPCs reflecting army size.
2. **Harbor & Navy:** Shipyard queue for Transport Boats, Biremes, Light Ships, Fire Ships, Triremes, and Colony Ships, visibly bobbing in the harbor cove.
3. **13 Greek Polis Buildings:** Senate, Timber Camp, Quarry, Harbor, Farm, Warehouse, Barracks, Temple, Academy, Marketplace, City Wall, Cave (hidden silver vault), and Tower — with prerequisites and procedural Greek 3D meshes.
4. **Academy Research Tree:** 9 technologies using Research Points per Academy level with real gameplay bonuses (Ballistics, Booty, Architecture, Crane, Ceramics, Plow, Phalanx, Shipwright, Conquest).
5. **Olympian Gods & Favor:** Worship Zeus, Poseidon, Hera, Athena, or Hades at the Temple for Favor generation, 15 Divine Spells, and 5 Mythical Units (Minotaur, Hydra, Harpy, Pegasus, Cerberus).
6. **3D Aegean World Map:** Archipelago view with 9 islands, 6 AI rival cities, 8 Farming Villages (Demand, Loot, Trade, and mood recovery), and unclaimed Colony Spots.
7. **Grepolis-Style Combat & AI:** Land and sea battles (with transport capacity checks), attack-type vs. defense-type weighting, City Wall & Tower defense bonuses, Catapult wall damage, deterministic seeded luck, loot, timestamped travel/return movements, Battle Reports inbox, and AI city growth/raids.
8. **Authoritative Multiplayer Backend:** Zero-dependency Node WebSocket server (`server/index.js`) importing the exact same `js/game/*` modules, plus client net layer (`js/net/client.js`) with guest login and automatic local simulation fallback.
9. **Social & Diplomacy:** Alliances (create/join/leave + AI alliances), Alliance Chat, Private Messages, and Marketplace Agora trading.
10. **Conquest & Multi-City Empire:** Colony Ships to found new cities on empty islands or conquer rival AI cities, plus a multi-city switcher.
11. **Polish:** Procedural WebAudio SFX & Aegean lyre ambience, smooth day/night lighting cycle, first-time 3-step tutorial, and mobile-first touch UX.

## Architecture & Multiplayer Safety
- **Pure Simulation (`js/game/*`):** Zero DOM, browser-global, or Three.js dependencies. Runs unchanged in both browser ES modules and Node.js.
- **Data Tables (`js/game/data/*`):** All building, unit, research, and god stats live in centralized tables.
- **Command Pattern + Timestamps:** Every mutation goes through `applyAction(state, action, now)` and timestamp-driven `tickState(state, now)` for accurate offline catch-up.
- **Deterministic Seeded RNG (`js/game/rng.js`):** Combat luck and random spells use a Mulberry32 PRNG seeded in `state.rngSeed`.
- **Versioned Save Schema:** Persisted under `localStorage.crotopia_state` with `migrate()` (including automatic import of legacy `grepolis_polis_state_v1` saves).

## Deploying Updates and Starting Fresh

Before **every commit**, run:

```bash
node scripts/stamp-version.mjs
git add index.html js/version.js version.json
```

The script writes a unique UTC timestamp and the previous commit's short hash, and versions the stylesheet, entry module and all ES module imports. Node and the multiplayer server continue to use the unchanged relative imports. Check consistency with ```node scripts/stamp-version.mjs --check```.

To stamp commits automatically in a local checkout:

```bash
git config core.hooksPath scripts/hooks
```

The game checks ```version.json``` without using the cache and offers an update when a newer build is deployed. Crotopia does not use a service worker.

To delete the game saved in this browser and restart the tutorial, open [Crotopia fresh start](https://realcoinbaron-alt.github.io/Crotopia/?reset=1), or tap the gear button below the sound button and choose **Reset game**. This removes local Crotopia data only and does not delete multiplayer progress stored on a server.

## Running Locally
```bash
# Static client (local single-player simulation)
python3 -m http.server 8000
# Open http://localhost:8000
```

### Running with the Authoritative Multiplayer Server
```bash
# Terminal 1: Start Node authoritative server (zero npm dependencies!)
node server/index.js

# Terminal 2: Serve static client
python3 -m http.server 8000

# Open two browser tabs with guest names:
# http://localhost:8000/?server=ws://localhost:8080&name=CoinBaron
# http://localhost:8000/?server=ws://localhost:8080&name=Athena
```

## Deploying the Multiplayer Server to Render (Free Tier)
1. Push this repository to GitHub.
2. In Render, click **New → Web Service** and connect this repository.
3. Set **Root Directory** to `.` (repo root, so `server/index.js` can import `../js/game/state.js`).
4. Set **Build Command** to `true` (no build dependencies required) and **Start Command** to `node server/index.js`.
5. Once deployed, open your GitHub Pages client with `?server=wss://<your-render-service>.onrender.com&name=YourName`.

## Wonders of the World
Open **🏆 Rankings → Wonders**. The Age of Wonders unlocks after 7 days or when any alliance reaches 12,000 points. Alliances donate resources to wonders on islands where they own a city; the first alliance to complete four wonders wins. These settings are in `js/game/data/wonders.js`.

To try the endgame locally, open the game with `?debug=wonders`. This starts a separate test world and leaves your normal save unchanged. The shortcut is disabled by default and is not available in multiplayer.

## Tests
```bash
node --test tests/game.test.mjs tests/multiplayer.test.mjs tests/wonders.test.mjs
node tests/e2e-mobile.mjs
node tests/e2e-kbd-rankings.mjs
node tests/e2e-wonders.mjs
```
