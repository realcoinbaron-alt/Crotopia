/**
 * Pure Aegean World Map state generator & helpers (18 named Greek islands).
 * Zero DOM / Three.js dependencies — runs identically on Node server & browser.
 */

export const ISLAND_DEFS = [
  { id: "isl_delos", name: "Delos", x: 0, z: 0, radius: 7.8, peak: 3.1, seed: 11 },
  { id: "isl_naxos", name: "Naxos", x: 22, z: 6, radius: 8.6, peak: 3.8, seed: 23 },
  { id: "isl_paros", name: "Paros", x: -20, z: 10, radius: 7.4, peak: 2.9, seed: 37 },
  { id: "isl_mykonos", name: "Mykonos", x: 14, z: -18, radius: 6.9, peak: 2.6, seed: 41 },
  { id: "isl_santorini", name: "Santorini", x: -6, z: 26, radius: 7.9, peak: 3.6, seed: 53 },
  { id: "isl_rhodes", name: "Rhodes", x: 34, z: 26, radius: 8.8, peak: 3.9, seed: 67 },
  { id: "isl_lesbos", name: "Lesbos", x: -26, z: -18, radius: 8.0, peak: 3.4, seed: 71 },
  { id: "isl_chios", name: "Chios", x: -35, z: -1, radius: 7.2, peak: 3.0, seed: 83 },
  { id: "isl_samos", name: "Samos", x: 36, z: -14, radius: 7.6, peak: 3.3, seed: 97 },
  // 9 additional Aegean islands so the sea chart feels rich and alive
  { id: "isl_syros", name: "Syros", x: -10, z: -14, radius: 5.8, peak: 2.4, seed: 109 },
  { id: "isl_tinos", name: "Tinos", x: 4, z: -30, radius: 6.4, peak: 2.8, seed: 127 },
  { id: "isl_andros", name: "Andros", x: -15, z: -33, radius: 7.1, peak: 3.2, seed: 139 },
  { id: "isl_milos", name: "Milos", x: -26, z: 27, radius: 6.6, peak: 2.7, seed: 149 },
  { id: "isl_kos", name: "Kos", x: 44, z: 8, radius: 6.8, peak: 2.9, seed: 163 },
  { id: "isl_crete", name: "Crete", x: 14, z: 40, radius: 10.2, peak: 4.5, seed: 179 },
  { id: "isl_lemnos", name: "Lemnos", x: -42, z: -22, radius: 6.7, peak: 2.6, seed: 191 },
  { id: "isl_ikaria", name: "Ikaria", x: 26, z: -32, radius: 6.2, peak: 3.1, seed: 211 },
  { id: "isl_karpathos", name: "Karpathos", x: -40, z: 18, radius: 6.3, peak: 2.9, seed: 223 },
  // Dense inner & mid-Aegean islets so default zoom always frames a rich archipelago
  { id: "isl_rineia", name: "Rineia", x: -10, z: 12, radius: 5.2, peak: 2.2, seed: 233 },
  { id: "isl_antiparos", name: "Antiparos", x: -13, z: 22, radius: 5.0, peak: 2.1, seed: 241 },
  { id: "isl_ios", name: "Ios", x: 10, z: 22, radius: 6.1, peak: 2.7, seed: 251 },
  { id: "isl_amorgos", name: "Amorgos", x: 24, z: 20, radius: 5.9, peak: 2.9, seed: 257 },
  { id: "isl_serifos", name: "Serifos", x: -24, z: -4, radius: 5.4, peak: 2.5, seed: 263 },
  { id: "isl_sifnos", name: "Sifnos", x: -32, z: 12, radius: 5.6, peak: 2.4, seed: 269 },
  { id: "isl_kea", name: "Kea", x: -22, z: -28, radius: 5.5, peak: 2.5, seed: 271 },
  { id: "isl_patmos", name: "Patmos", x: 26, z: -8, radius: 5.3, peak: 2.4, seed: 277 },
  { id: "isl_leros", name: "Leros", x: 35, z: -1, radius: 5.4, peak: 2.5, seed: 281 },
  { id: "isl_folegandros", name: "Folegandros", x: 3, z: 14, radius: 4.8, peak: 2.1, seed: 283 },
];

export const REEF_DEFS = [
  { x: 10, z: 12, scale: 1.3 },
  { x: -11, z: 14, scale: 1.1 },
  { x: 11, z: -6, scale: 1.2 },
  { x: -14, z: -3, scale: 1.0 },
  { x: 25, z: -4, scale: 1.4 },
  { x: -28, z: 14, scale: 1.2 },
  { x: 6, z: 24, scale: 1.1 },
  { x: 24, z: 22, scale: 1.3 },
  { x: -3, z: -24, scale: 1.2 },
  { x: 32, z: 3, scale: 1.0 },
];

export function createInitialWorld(now = Date.now()) {
  const islands = ISLAND_DEFS.map((isl) => ({ ...isl }));

  const villages = [
    { id: "v_delos_1", islandId: "isl_delos", name: "Olympos Hamlet", x: -3.6, z: -3.0, mood: 90, level: 1, cooldownUntil: 0, owner: "self", defenders: 0 },
    { id: "v_delos_2", islandId: "isl_delos", name: "Kynthos Groves", x: 3.8, z: -2.2, mood: 85, level: 1, cooldownUntil: 0, owner: "self", defenders: 0 },
    { id: "v_delos_3", islandId: "isl_delos", name: "Aegean Fishery", x: 0.4, z: 4.1, mood: 95, level: 2, cooldownUntil: 0, owner: null, defenders: 0 },
    { id: "v_naxos_1", islandId: "isl_naxos", name: "Apollonas Village", x: 19.6, z: 3.2, mood: 80, level: 2, cooldownUntil: 0, owner: "ai_corinth", defenders: 3 },
    { id: "v_naxos_2", islandId: "isl_naxos", name: "Filoti Orchards", x: 25.0, z: 8.4, mood: 88, level: 1, cooldownUntil: 0, owner: "ai_corinth", defenders: 3 },
    { id: "v_paros_1", islandId: "isl_paros", name: "Naoussa Quay", x: -22.2, z: 8.0, mood: 85, level: 2, cooldownUntil: 0, owner: null, defenders: 2 },
    { id: "v_mykonos_1", islandId: "isl_mykonos", name: "Ano Mera", x: 15.8, z: -16.2, mood: 90, level: 1, cooldownUntil: 0, owner: null, defenders: 2 },
    { id: "v_santorini_1", islandId: "isl_santorini", name: "Oia Cliffs", x: -7.5, z: 24.2, mood: 85, level: 2, cooldownUntil: 0, owner: null, defenders: 2 },
    { id: "v_syros_1", islandId: "isl_syros", name: "Ermoupoli", x: -10.8, z: -12.6, mood: 92, level: 1, cooldownUntil: 0, owner: null, defenders: 2 },
    { id: "v_crete_1", islandId: "isl_crete", name: "Phaistos Farms", x: 10.5, z: 38.5, mood: 88, level: 3, cooldownUntil: 0, owner: "ai_knossos", defenders: 3 },
    { id: "v_kos_1", islandId: "isl_kos", name: "Asklepion", x: 43.2, z: 6.4, mood: 86, level: 2, cooldownUntil: 0, owner: null, defenders: 2 },
    { id: "v_milos_1", islandId: "isl_milos", name: "Plaka Ridge", x: -27.2, z: 25.6, mood: 84, level: 2, cooldownUntil: 0, owner: null, defenders: 2 },
  ];

  const aiCities = {
    ai_sparta: {
      id: "ai_sparta",
      name: "New Sparta",
      owner: "Leonidas (AI)",
      allianceId: "al_spartan",
      islandId: "isl_delos",
      x: 3.1,
      z: 2.7,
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
      x: 22.5,
      z: 5.5,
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
      x: -18.5,
      z: 11.4,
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
      x: 12.6,
      z: -19.2,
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
      x: 33.5,
      z: 25.0,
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
      x: -25.0,
      z: -17.5,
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
      x: 16.5,
      z: 40.5,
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
      x: 4.5,
      z: -29.2,
      wallLevel: 2,
      points: 630,
      resources: { wood: 610, stone: 590, silver: 640 },
      units: { swordsman: 6, slinger: 5, hoplite: 5, bireme: 2 },
      nextAiActionAt: now + 200000,
    },
  };

  const villageSpots = [
    { id: "vspot_delos", islandId: "isl_delos", name: "Delos Meadow", x: -4.6, z: 2.6, claimedBy: null },
    { id: "vspot_naxos", islandId: "isl_naxos", name: "Naxos Terrace", x: 24.2, z: 3.4, claimedBy: null },
    { id: "vspot_paros", islandId: "isl_paros", name: "Paros Hollow", x: -18.2, z: 12.4, claimedBy: null },
    { id: "vspot_syros", islandId: "isl_syros", name: "Syros Slope", x: -8.6, z: -15.4, claimedBy: null },
    { id: "vspot_mykonos", islandId: "isl_mykonos", name: "Mykonos Field", x: 12.2, z: -19.4, claimedBy: null },
  ];

  const colonySpots = [
    { id: "spot_santorini", islandId: "isl_santorini", name: "Santorini Bay", x: -4.2, z: 27.5, claimedBy: null },
    { id: "spot_chios", islandId: "isl_chios", name: "Chios Harbor", x: -34.2, z: -0.5, claimedBy: null },
    { id: "spot_samos", islandId: "isl_samos", name: "Samos Cove", x: 35.5, z: -13.0, claimedBy: null },
    { id: "spot_andros", islandId: "isl_andros", name: "Andros Bay", x: -14.5, z: -32.2, claimedBy: null },
    { id: "spot_ikaria", islandId: "isl_ikaria", name: "Ikaria Haven", x: 25.6, z: -31.0, claimedBy: null },
  ];

  return {
    islands,
    villages,
    aiCities,
    colonySpots,
    villageSpots,
  };
}

export function getDistance(a, b) {
  return Math.hypot((a.x || 0) - (b.x || 0), (a.z || 0) - (b.z || 0));
}
