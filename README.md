# Crotopia — Mediterranean Island Strategy Game

A mobile-first 3D Greek island strategy game built with vanilla ES modules and Three.js (no build step required, GitHub Pages-ready).

## Features
- **Mediterranean 3D Island**: Procedural island terrain with mountainside, forests, large farm fields, coastal cove, and animated directional sea waves with shoreline foam.
- **Greek Procedural Buildings**: Senate, Temple, Timber Camp, Quarry, Farm, Barracks, and Harbor with columns, pediments, and terracotta roofs.
- **Pure, Multiplayer-Ready Game Logic**: `js/game/*` is completely decoupled from Three.js, driven by an action/command dispatcher (`dispatch({ type: 'upgrade', building: 'farm' })`), timestamp-based `tick(now)` simulation, and JSON serialization persisted to `localStorage`.
- **Resource Production & Build Queue**: Continuous Wood, Stone, and Silver production scaled by building levels, Population limits, and a live construction queue.
- **Quest Chain**: Guided early-game quests with resource rewards.
- **Mobile-First Touch Controls**: Screen-relative one-finger pan, pinch zoom, and two-finger twist rotation with smooth inertia (plus desktop mouse pan/zoom/right-drag rotate).
- **Living Island NPCs**: Patrolling Hoplite soldiers with crested Greek helmets, plus a farmer, woodchopper, and miner working their stations.

## Project Structure
```
index.html
css/style.css
js/
├── main.js              # Boot, Three.js renderer, scene, game loop
├── game/
│   ├── state.js         # Pure serializable state & action dispatcher
│   ├── production.js    # Resource rates, upgrade costs, storage & pop math
│   └── quests.js        # Quest definitions & evaluation
├── render/
│   ├── island.js        # Terrain, sea wave/foam shader, sky, forest, fields
│   ├── buildings.js     # Procedural Greek buildings & level sync
│   └── npcs.js          # Hoplite soldiers, farmer, woodchopper, miner
├── controls/
│   └── camera.js        # Touch & mouse camera controller with inertia
└── ui/
    ├── hud.js           # Resource bar, active quest widget, toasts
    └── senate.js        # Building popup & Senate upgrade panel
```

## Running Locally
Serve the directory with any static HTTP server (ES modules require HTTP, not `file://`):

```bash
python3 -m http.server 8000
```

Then open [http://localhost:8000](http://localhost:8000) in your browser.

## Deploying to GitHub Pages
This repository includes `.nojekyll` and uses relative paths with a CDN import map for Three.js, so it is ready to serve directly from GitHub Pages (Settings → Pages → Deploy from branch `main` / root).
