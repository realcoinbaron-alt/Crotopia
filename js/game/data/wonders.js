/**
 * Pure Endgame Data Table: Wonders of the World (Grepolis-style).
 * Configurable unlock conditions, 7 classic Wonders, stage costs & durations.
 */

export const WONDER_CONFIG = {
  unlockAfterMs: 7 * 24 * 60 * 60 * 1000, // 7 days from world start
  unlockAlliancePoints: 12000,             // OR once any alliance reaches 12,000 pts
  wondersToWin: 4,                        // First alliance to complete 4 of 7 wins
  maxStage: 5,                            // 5 construction stages per Wonder
  aiTickIntervalMs: 30 * 60 * 1000,       // Deterministic AI wonder pace (30 min)
  aiMaxCatchupSteps: 2000,
};

export const WONDER_DEFS = [
  {
    id: "lighthouse",
    name: "Lighthouse of Alexandria",
    icon: "🗼",
    islandId: "isl_delos",
    bonus: "+10% naval speed",
    desc: "A towering marble Pharos whose golden beacon guides fleets across the Aegean.",
  },
  {
    id: "pyramid",
    name: "Great Pyramid of Giza",
    icon: "🔺",
    islandId: "isl_crete",
    bonus: "+15% warehouse capacity",
    desc: "A monumental limestone pyramid rising high above the southern sea.",
  },
  {
    id: "gardens",
    name: "Hanging Gardens",
    icon: "🌿",
    islandId: "isl_rhodes",
    bonus: "+10% resource production",
    desc: "Lush tiered sandstone terraces overflowing with Mediterranean palms and vines.",
  },
  {
    id: "zeus",
    name: "Statue of Zeus",
    icon: "⚡",
    islandId: "isl_naxos",
    bonus: "+12% favor generation",
    desc: "A towering ivory-and-gold colossus of the king of Olympus.",
  },
  {
    id: "artemis",
    name: "Temple of Artemis",
    icon: "🏛️",
    islandId: "isl_samos",
    bonus: "+10% mythical strength",
    desc: "An immense marble colonnade dedicated to the goddess of the hunt.",
  },
  {
    id: "mausoleum",
    name: "Mausoleum at Halicarnassus",
    icon: "⚱️",
    islandId: "isl_lesbos",
    bonus: "-10% unit recruitment cost",
    desc: "A stepped marble tomb crowned with a golden four-horse chariot.",
  },
  {
    id: "colossus",
    name: "Colossus of Rhodes",
    icon: "🗽",
    islandId: "isl_santorini",
    bonus: "+12% city defense",
    desc: "A gleaming bronze titan straddling the harbor with a blazing torch.",
  },
];

export const WONDER_BY_ID = Object.fromEntries(WONDER_DEFS.map((w) => [w.id, w]));

export function getWonderStageCost(nextStage) {
  const s = Math.max(1, Math.min(WONDER_CONFIG.maxStage, nextStage));
  const base = 180 * s * s;
  return { wood: base, stone: Math.round(base * 1.15), silver: Math.round(base * 0.85) };
}

export function getWonderStageDurationSec(nextStage) {
  const s = Math.max(1, Math.min(WONDER_CONFIG.maxStage, nextStage));
  return 20 + s * 15; // 35s .. 95s per stage
}
