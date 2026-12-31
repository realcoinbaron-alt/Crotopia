/**
 * Pure Aegean World Map state generator & helpers.
 * Zero DOM / Three.js dependencies — runs identically on Node server & browser.
 */

export const ISLAND_DEFS = [
  { id: "isl_delos", name: "Delos", x: 0, z: 0, radius: 7.5 },
  { id: "isl_naxos", name: "Naxos", x: 22, z: 6, radius: 8.2 },
  { id: "isl_paros", name: "Paros", x: -20, z: 10, radius: 7.2 },
  { id: "isl_mykonos", name: "Mykonos", x: 14, z: -18, radius: 6.8 },
  { id: "isl_santorini", name: "Santorini", x: -6, z: 26, radius: 7.6 },
  { id: "isl_rhodes", name: "Rhodes", x: 34, z: 26, radius: 8.5 },
  { id: "isl_lesbos", name: "Lesbos", x: -26, z: -18, radius: 7.8 },
  { id: "isl_chios", name: "Chios", x: -34, z: -2, radius: 7.0 },
  { id: "isl_samos", name: "Samos", x: 36, z: -14, radius: 7.4 },
];

export function createInitialWorld(now = Date.now()) {
  const islands = ISLAND_DEFS.map((isl) => ({ ...isl }));

  const villages = [
    { id: "v_delos_1", islandId: "isl_delos", name: "Olympos Hamlet", x: -3.8, z: -3.2, mood: 90, level: 1, cooldownUntil: 0 },
    { id: "v_delos_2", islandId: "isl_delos", name: "Kynthos Groves", x: 4.1, z: -2.4, mood: 85, level: 1, cooldownUntil: 0 },
    { id: "v_delos_3", islandId: "isl_delos", name: "Aegean Fishery", x: 0.4, z: 4.2, mood: 95, level: 2, cooldownUntil: 0 },
    { id: "v_naxos_1", islandId: "isl_naxos", name: "Apollonas Village", x: 20.0, z: 3.2, mood: 80, level: 2, cooldownUntil: 0 },
    { id: "v_naxos_2", islandId: "isl_naxos", name: "Filoti Orchards", x: 24.8, z: 8.4, mood: 88, level: 1, cooldownUntil: 0 },
    { id: "v_paros_1", islandId: "isl_paros", name: "Naoussa Quay", x: -22.5, z: 8.0, mood: 85, level: 2, cooldownUntil: 0 },
    { id: "v_mykonos_1", islandId: "isl_mykonos", name: "Ano Mera", x: 15.8, z: -16.2, mood: 90, level: 1, cooldownUntil: 0 },
    { id: "v_santorini_1", islandId: "isl_santorini", name: "Oia Cliffs", x: -7.5, z: 24.2, mood: 85, level: 2, cooldownUntil: 0 },
  ];

  const aiCities = {
    ai_sparta: {
      id: "ai_sparta",
      name: "New Sparta",
      owner: "Leonidas (AI)",
      allianceId: "al_spartan",
      islandId: "isl_delos",
      x: 3.2,
      z: 2.8,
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
  };

  const colonySpots = [
    { id: "spot_santorini", islandId: "isl_santorini", name: "Santorini Bay", x: -4.2, z: 27.5, claimedBy: null },
    { id: "spot_chios", islandId: "isl_chios", name: "Chios Harbor", x: -33.2, z: -1.5, claimedBy: null },
    { id: "spot_samos", islandId: "isl_samos", name: "Samos Cove", x: 35.5, z: -13.0, claimedBy: null },
  ];

  return {
    islands,
    villages,
    aiCities,
    colonySpots,
  };
}

export function getDistance(a, b) {
  return Math.hypot((a.x || 0) - (b.x || 0), (a.z || 0) - (b.z || 0));
}
