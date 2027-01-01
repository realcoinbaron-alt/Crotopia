/**
 * Pure Aegean World Map state generator & helpers (14 large Greek islands).
 * Each island has:
 *   - 3-4x larger area with organic coastline contour (bays, headlands, beaches, inland valleys)
 *   - Exactly 6 farming villages placed INLAND, each with 1 unique randomized resource trade
 *   - Exactly 12 coastal city spots evenly placed along the shoreline with pier headings
 * Zero DOM / Three.js dependencies — runs identically on Node server & browser.
 */
import { VILLAGE_TRADE_PAIRS, VILLAGES_PER_ISLAND, CITY_SPOTS_PER_ISLAND } from "./data/villages.js";

export const ISLAND_DEFS = [
  { id: "isl_delos", name: "Delos", x: 0, z: 0, radius: 15.5, peak: 4.8, seed: 11 },
  { id: "isl_naxos", name: "Naxos", x: 48, z: 12, radius: 17.2, peak: 5.6, seed: 23 },
  { id: "isl_paros", name: "Paros", x: -46, z: 18, radius: 15.2, peak: 4.6, seed: 37 },
  { id: "isl_mykonos", name: "Mykonos", x: 32, z: -42, radius: 14.5, peak: 4.3, seed: 41 },
  { id: "isl_santorini", name: "Santorini", x: -12, z: 54, radius: 16.0, peak: 5.4, seed: 53 },
  { id: "isl_rhodes", name: "Rhodes", x: 76, z: 56, radius: 17.6, peak: 5.8, seed: 67 },
  { id: "isl_lesbos", name: "Lesbos", x: -58, z: -40, radius: 16.4, peak: 5.1, seed: 71 },
  { id: "isl_chios", name: "Chios", x: -82, z: -2, radius: 15.0, peak: 4.7, seed: 83 },
  { id: "isl_samos", name: "Samos", x: 80, z: -30, radius: 15.6, peak: 5.0, seed: 97 },
  { id: "isl_syros", name: "Syros", x: -20, z: -36, radius: 13.8, peak: 4.2, seed: 109 },
  { id: "isl_tinos", name: "Tinos", x: 8, z: -72, radius: 14.4, peak: 4.5, seed: 127 },
  { id: "isl_milos", name: "Milos", x: -58, z: 62, radius: 14.8, peak: 4.4, seed: 149 },
  { id: "isl_kos", name: "Kos", x: 96, z: 18, radius: 14.6, peak: 4.5, seed: 163 },
  { id: "isl_crete", name: "Crete", x: 34, z: 88, radius: 19.0, peak: 6.2, seed: 179 },
];

export const REEF_DEFS = [
  { x: 24, z: 24, scale: 2.0 },
  { x: -24, z: 28, scale: 1.8 },
  { x: 22, z: -18, scale: 1.9 },
  { x: -32, z: -10, scale: 1.7 },
  { x: 56, z: -12, scale: 2.1 },
  { x: -64, z: 34, scale: 1.9 },
  { x: 14, z: 54, scale: 1.8 },
  { x: 54, z: 48, scale: 2.0 },
  { x: -8, z: -56, scale: 1.9 },
  { x: 70, z: 6, scale: 1.7 },
];

const VILLAGE_NAME_PREFIXES = [
  "Olympos", "Kynthos", "Inopos", "Filoti", "Apollonas", "Naoussa",
  "Lefkes", "Ano Mera", "Oia", "Pyrgos", "Lindos", "Molyvos",
  "Kampos", "Kokkari", "Vathi", "Plaka", "Phaistos", "Gortyn",
  "Marathi", "Marpissa", "Aliki", "Chora", "Kamares", "Kastro",
];

const VILLAGE_NAME_SUFFIXES = [
  "Hamlet", "Groves", "Orchards", "Terraces", "Springs", "Fields",
  "Meadows", "Vineyards", "Hollow", "Farms", "Pastures", "Vale",
];

const BAY_NAMES = [
  "North Cove", "Sun Bay", "Marble Pier", "East Landing", "Aegean Quay", "Olive Beach",
  "South Haven", "Golden Shore", "West Inlet", "Cypress Point", "Harbor Cove", "Lighthouse Bay",
];

function seededRng(seed) {
  let s = (seed * 2654435761) >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/**
 * Deterministic organic coastline radius multiplier for an island at polar angle `ang`.
 * Shared between pure world placement (coastal spots & inland villages) and 3D terrain mesh!
 */
export function getIslandCoastRadius(isl, ang) {
  const s = isl.seed || 11;
  const warp =
    1 +
    Math.sin(ang * 2 + s * 0.7) * 0.13 +
    Math.cos(ang * 3 - s * 1.1) * 0.09 +
    Math.sin(ang * 5 + s * 0.4) * 0.04;
  return isl.radius * warp;
}

/**
 * Deterministic island terrain height at local offset (lx, lz) from island center.
 * Produces natural beaches, a buildable coastal shelf, inland valley for 6 villages, and hills/peaks.
 */
export function sampleIslandHeight(isl, lx, lz) {
  const dist = Math.hypot(lx, lz);
  const ang = Math.atan2(lz, lx);
  const coastR = getIslandCoastRadius(isl, ang);
  const t = dist / Math.max(1, coastR);
  if (t >= 1.18) return -3.2;

  const s = isl.seed || 11;
  // Gentle coastal beach shelf around t = 0.78..0.98, rising into inland hills & ridge
  let h = 0;
  if (t < 1.0) {
    const shoreFade = Math.pow(Math.max(0, 1 - t), 0.75);
    const valleyDip = Math.exp(-Math.pow((t - 0.42) / 0.18, 2)) * 0.45;
    const ridge = Math.sin(lx * 0.24 + s) * Math.cos(lz * 0.24 - s * 0.5) * 0.85;
    const peakBoost = Math.exp(-Math.pow(t / 0.28, 2)) * isl.peak * 0.55;
    h = 0.28 + shoreFade * (isl.peak * 0.52) + peakBoost - valleyDip + ridge * Math.max(0, 1 - t * 1.05);
  } else {
    // Shallow turquoise shelf sloping under water
    h = 0.28 - (t - 1.0) * 19.0;
  }
  return h;
}

/** Deterministically builds the 6 inland farming villages for one island, each with 1 unique trade pair. */
export function generateIslandVillages(isl) {
  const rand = seededRng(isl.seed * 97 + 13);
  const pairs = VILLAGE_TRADE_PAIRS.map((p) => ({ ...p }));
  // Deterministic Fisher-Yates shuffle so all 6 trades are unique on the island
  for (let i = pairs.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [pairs[i], pairs[j]] = [pairs[j], pairs[i]];
  }

  const baseAngle = rand() * Math.PI * 2;
  const villages = [];
  for (let i = 0; i < VILLAGES_PER_ISLAND; i++) {
    const ang = baseAngle + (i / VILLAGES_PER_ISLAND) * Math.PI * 2 + (rand() - 0.5) * 0.24;
    const coastR = getIslandCoastRadius(isl, ang);
    // Strictly INLAND (32% to 52% of coastline radius)
    const r = coastR * (0.34 + rand() * 0.16);
    const x = Math.round((isl.x + Math.cos(ang) * r) * 100) / 100;
    const z = Math.round((isl.z + Math.sin(ang) * r) * 100) / 100;
    const pref = VILLAGE_NAME_PREFIXES[(isl.seed + i * 3) % VILLAGE_NAME_PREFIXES.length];
    const suff = VILLAGE_NAME_SUFFIXES[(isl.seed + i * 5) % VILLAGE_NAME_SUFFIXES.length];
    const ratioBonus = Math.round((rand() * 0.1) * 100) / 100; // +0.00..+0.10 variety
    villages.push({
      id: `v_${isl.id.replace("isl_", "")}_${i + 1}`,
      islandId: isl.id,
      slotIndex: i,
      name: `${pref} ${suff}`,
      x,
      z,
      mood: 88 + Math.floor(rand() * 10),
      level: 1,
      cooldownUntil: 0,
      owner: null,
      defenders: isl.id === "isl_delos" ? 0 : 2,
      trade: {
        give: pairs[i].give,
        receive: pairs[i].receive,
        ratioBonus,
      },
      upgrade: null,
    });
  }
  return villages;
}

/** Deterministically builds the 12 coastal city spots around an island's shoreline. */
export function generateIslandCitySpots(isl) {
  const spots = [];
  const startAngle = ((isl.seed % 12) / 12) * Math.PI * 2;
  for (let i = 0; i < CITY_SPOTS_PER_ISLAND; i++) {
    const ang = startAngle + (i / CITY_SPOTS_PER_ISLAND) * Math.PI * 2;
    const coastR = getIslandCoastRadius(isl, ang);
    // Right near the coast (84% of coastline radius) with outward sea angle for the pier
    const r = coastR * 0.84;
    const x = Math.round((isl.x + Math.cos(ang) * r) * 100) / 100;
    const z = Math.round((isl.z + Math.sin(ang) * r) * 100) / 100;
    spots.push({
      id: `spot_${isl.id.replace("isl_", "")}_${i + 1}`,
      islandId: isl.id,
      slotIndex: i,
      name: `${isl.name} ${BAY_NAMES[i % BAY_NAMES.length]}`,
      x,
      z,
      coastAngle: Math.round(ang * 1000) / 1000,
      claimedBy: null,
    });
  }
  return spots;
}

/** Finds the nearest unclaimed coastal spot on an island (or any island if islandId is null). */
export function findNearestEmptySpot(world, islandId, x = 0, z = 0) {
  const spots = (world?.colonySpots || []).filter(
    (s) => !s.claimedBy && (!islandId || s.islandId === islandId)
  );
  if (!spots.length) return null;
  spots.sort((a, b) => Math.hypot(a.x - x, a.z - z) - Math.hypot(b.x - x, b.z - z));
  return spots[0];
}

export function createInitialWorld(now = Date.now()) {
  const islands = ISLAND_DEFS.map((isl) => ({ ...isl }));
  const villages = [];
  const colonySpots = [];

  for (const isl of islands) {
    villages.push(...generateIslandVillages(isl));
    colonySpots.push(...generateIslandCitySpots(isl));
  }

  // Helper to claim a coastal spot for an AI city (returns its x, z, spotId)
  const claimSpotFor = (islandId, slotIdx, ownerId) => {
    const spot = colonySpots.find((s) => s.islandId === islandId && s.slotIndex === slotIdx)
      || colonySpots.find((s) => s.islandId === islandId && !s.claimedBy);
    if (!spot) return { x: 0, z: 0, spotId: null };
    spot.claimedBy = ownerId;
    return { x: spot.x, z: spot.z, spotId: spot.id };
  };

  // Reserve Delos slot 0 for the player's starting city
  const starterSpot = colonySpots.find((s) => s.islandId === "isl_delos" && s.slotIndex === 0);
  if (starterSpot) starterSpot.claimedBy = "self";

  const pBandit = claimSpotFor("isl_delos", 4, "ai_bandit_hold");
  const pSparta = claimSpotFor("isl_delos", 8, "ai_sparta");
  const pCorinth = claimSpotFor("isl_naxos", 2, "ai_corinth");
  const pThebes = claimSpotFor("isl_paros", 3, "ai_thebes");
  const pAthens = claimSpotFor("isl_mykonos", 1, "ai_athens");
  const pRhodes = claimSpotFor("isl_rhodes", 5, "ai_rhodes");
  const pLesbos = claimSpotFor("isl_lesbos", 2, "ai_lesbos");
  const pKnossos = claimSpotFor("isl_crete", 4, "ai_knossos");
  const pTinos = claimSpotFor("isl_tinos", 6, "ai_tinos");

  const aiCities = {
    ai_bandit_hold: {
      id: "ai_bandit_hold",
      name: "Bandit Hold",
      owner: "Training Camp",
      allianceId: null,
      islandId: "isl_delos",
      ...pBandit,
      wallLevel: 0,
      points: 120,
      isTrainingOutpost: true,
      resources: { wood: 250, stone: 200, silver: 180 },
      units: { swordsman: 4 },
      nextAiActionAt: 9e15,
    },
    ai_sparta: {
      id: "ai_sparta",
      name: "New Sparta",
      owner: "Leonidas (AI)",
      allianceId: "al_spartan",
      islandId: "isl_delos",
      ...pSparta,
      wallLevel: 1,
      points: 420,
      resources: { wood: 450, stone: 420, silver: 380 },
      units: { swordsman: 4, slinger: 2, hoplite: 3, bireme: 1 },
      nextAiActionAt: now + 90000,
    },
    ai_corinth: {
      id: "ai_corinth",
      name: "Corinthia",
      owner: "Periander (AI)",
      allianceId: "al_aegean",
      islandId: "isl_naxos",
      ...pCorinth,
      wallLevel: 2,
      points: 680,
      resources: { wood: 650, stone: 600, silver: 550 },
      units: { swordsman: 6, archer: 4, hoplite: 5, bireme: 2, light_ship: 1 },
      nextAiActionAt: now + 120000,
    },
    ai_thebes: {
      id: "ai_thebes",
      name: "Thebes",
      owner: "Epaminondas (AI)",
      allianceId: "al_spartan",
      islandId: "isl_paros",
      ...pThebes,
      wallLevel: 2,
      points: 590,
      resources: { wood: 520, stone: 580, silver: 480 },
      units: { swordsman: 5, hoplite: 6, slinger: 3, bireme: 1 },
      nextAiActionAt: now + 150000,
    },
    ai_athens: {
      id: "ai_athens",
      name: "Athenai",
      owner: "Pericles (AI)",
      allianceId: "al_delian",
      islandId: "isl_mykonos",
      ...pAthens,
      wallLevel: 3,
      points: 890,
      resources: { wood: 820, stone: 790, silver: 910 },
      units: { swordsman: 8, archer: 6, hoplite: 7, bireme: 3, light_ship: 2 },
      nextAiActionAt: now + 180000,
    },
    ai_rhodes: {
      id: "ai_rhodes",
      name: "Colossus Port",
      owner: "Diagoras (AI)",
      allianceId: "al_aegean",
      islandId: "isl_rhodes",
      ...pRhodes,
      wallLevel: 3,
      points: 940,
      resources: { wood: 900, stone: 850, silver: 880 },
      units: { swordsman: 9, slinger: 6, hoplite: 8, trireme: 1, bireme: 2 },
      nextAiActionAt: now + 210000,
    },
    ai_lesbos: {
      id: "ai_lesbos",
      name: "Mytilene",
      owner: "Pittacus (AI)",
      allianceId: "al_delian",
      islandId: "isl_lesbos",
      ...pLesbos,
      wallLevel: 1,
      points: 510,
      resources: { wood: 540, stone: 480, silver: 510 },
      units: { swordsman: 5, archer: 4, hoplite: 4, bireme: 1 },
      nextAiActionAt: now + 170000,
    },
    ai_knossos: {
      id: "ai_knossos",
      name: "Knossos",
      owner: "Minos (AI)",
      allianceId: "al_aegean",
      islandId: "isl_crete",
      ...pKnossos,
      wallLevel: 4,
      points: 1240,
      resources: { wood: 1100, stone: 1050, silver: 1200 },
      units: { swordsman: 10, hoplite: 10, archer: 8, trireme: 2, bireme: 3 },
      nextAiActionAt: now + 230000,
    },
    ai_tinos: {
      id: "ai_tinos",
      name: "Poseidonia",
      owner: "Nereus (AI)",
      allianceId: "al_delian",
      islandId: "isl_tinos",
      ...pTinos,
      wallLevel: 2,
      points: 630,
      resources: { wood: 610, stone: 590, silver: 640 },
      units: { swordsman: 6, slinger: 5, hoplite: 5, bireme: 2 },
      nextAiActionAt: now + 200000,
    },
  };

  return {
    islands,
    villages,
    villageSpots: [], // Legacy empty-spot flow replaced by per-player Grepolis-style village unlocking
    aiCities,
    colonySpots,
  };
}

export function createInitialSocial(now = Date.now()) {
  return {
    playerAllianceId: null,
    alliances: {
      al_delian: {
        id: "al_delian",
        name: "Delian League",
        tag: "DEL",
        description: "Maritime confederation of free Aegean poleis led by Athenai.",
        members: ["Pericles (AI)", "Pittacus (AI)", "Nereus (AI)"],
      },
      al_spartan: {
        id: "al_spartan",
        name: "Peloponnesian Pact",
        tag: "PEL",
        description: "Iron phalanxes of New Sparta and Thebes.",
        members: ["Leonidas (AI)", "Epaminondas (AI)"],
      },
      al_aegean: {
        id: "al_aegean",
        name: "Aegean Traders",
        tag: "AEG",
        description: "Wealthy merchant cities of Corinthia, Rhodes, and Knossos.",
        members: ["Periander (AI)", "Diagoras (AI)", "Minos (AI)"],
      },
    },
    allianceChat: [
      { id: "chat_0", author: "Herald", text: "Join an alliance or found your own to coordinate attacks and support!", at: now },
    ],
    messages: [
      {
        id: "msg_welcome",
        from: "Pericles (AI)",
        subject: "Welcome to the Aegean",
        body: "Greetings, Archon! Unlock the 6 inland farming villages on Delos (your first is free!) and trade with them to grow quickly.",
        at: now,
        read: false,
      },
    ],
  };
}

export function distanceBetween(a, b) {
  return Math.hypot((a.x || 0) - (b.x || 0), (a.z || 0) - (b.z || 0));
}

export function getDistance(a, b) {
  return Math.hypot((a?.x || 0) - (b?.x || 0), (a?.z || 0) - (b?.z || 0));
}
