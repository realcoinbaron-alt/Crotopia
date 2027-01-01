/**
 * Pure starter training campaign data table ("Bandit Hold" near the home island).
 * 9 progressively harder battles that teach unit attack/defense counters step by step.
 * Zero DOM / Three.js dependencies.
 */

export const TRAINING_OUTPOST_ID = "ai_bandit_hold";

export const ATTACK_TYPE_META = {
  blunt:    { id: "blunt",    label: "Blunt",    icon: "🔨", color: "#c97b2b" },
  sharp:    { id: "sharp",    label: "Sharp",    icon: "🗡️", color: "#b84038" },
  distance: { id: "distance", label: "Distance", icon: "🏹", color: "#2e78b8" },
  naval:    { id: "naval",    label: "Naval",    icon: "⚓", color: "#1d6c8a" },
};

export const TRAINING_STAGES = [
  {
    stage: 1,
    title: "First Skirmish",
    wallLevel: 0,
    garrison: { swordsman: 4 },
    hint: "Swordsmen have strong Blunt (22) & Sharp (20) defense, but weak Distance defense (6). Attack with Slingers!",
    recommended: { slinger: 4 },
    reward: { wood: 250, stone: 200, silver: 180 },
    lesson: "Distance units crush Swordsmen! Always check enemy weak defenses before marching.",
  },
  {
    stage: 2,
    title: "Shield Wall",
    wallLevel: 0,
    garrison: { swordsman: 10, archer: 3 },
    hint: "Swordsmen fold to Distance fire (6 def). Bring a strong volley of Slingers to break the line.",
    recommended: { slinger: 10, swordsman: 2 },
    reward: { wood: 400, stone: 350, silver: 300 },
    lesson: "Slingers shred heavy shield walls — mass your best counter type!",
  },
  {
    stage: 3,
    title: "Slinger Ambush",
    wallLevel: 0,
    garrison: { slinger: 12 },
    hint: "Slingers hit hard on offense (23), but have fragile defense (7/8/2). Strike first and they collapse!",
    recommended: { slinger: 8 },
    reward: { wood: 450, stone: 400, silver: 400, units: { slinger: 6 } },
    lesson: "Slingers are glass cannons — fierce attackers, terrible defenders!",
  },
  {
    stage: 4,
    title: "Archer Ridge",
    wallLevel: 0,
    garrison: { archer: 14 },
    hint: "Archers shrug off Sharp spears (25 def), but melt against Blunt attacks (7 def). Send Horsemen or Swordsmen!",
    recommended: { horseman: 4 },
    reward: { wood: 550, stone: 500, silver: 500, units: { hoplite: 6 } },
    lesson: "Blunt attackers break Archer lines — avoid charging Sharp Hoplites into Archers!",
  },
  {
    stage: 5,
    title: "Phalanx Line",
    wallLevel: 1,
    garrison: { hoplite: 12, swordsman: 4 },
    hint: "Hoplites resist Blunt (18), but are exposed to Distance volleys (7 def). Rain stones with Slingers!",
    recommended: { slinger: 14 },
    reward: { wood: 700, stone: 650, silver: 600, units: { horseman: 3 } },
    lesson: "Distance volleys punish slow Hoplite phalanxes!",
  },
  {
    stage: 6,
    title: "Raider Cavalry",
    wallLevel: 1,
    garrison: { horseman: 8 },
    hint: "Horsemen pack massive Blunt offense (55), but have almost zero Sharp defense (1!). Counter with Hoplites!",
    recommended: { hoplite: 10 },
    reward: { wood: 850, stone: 800, silver: 800, units: { hoplite: 10 }, reputation: 4 },
    lesson: "Hoplites skewer Horsemen — Sharp spears hard-counter cavalry!",
  },
  {
    stage: 7,
    title: "Combined Garrison",
    wallLevel: 1,
    garrison: { swordsman: 12, archer: 8, hoplite: 6 },
    hint: "Mixed garrison: pair Slingers (to crush Swordsmen & Hoplites) with Horsemen (to break Archers).",
    recommended: { slinger: 16, horseman: 5 },
    reward: { wood: 1100, stone: 1000, silver: 1000, units: { slinger: 10, horseman: 3 }, reputation: 6 },
    lesson: "Combined-arms armies beat mixed garrisons with far fewer losses!",
  },
  {
    stage: 8,
    title: "Chariot Vanguard",
    wallLevel: 2,
    garrison: { chariot: 6, horseman: 8 },
    hint: "Chariots resist Blunt (76) & Distance (56), but have weak Sharp defense (16) — just like Horsemen (1). Mass Hoplites!",
    recommended: { hoplite: 24 },
    reward: { wood: 1500, stone: 1400, silver: 1400, units: { chariot: 3 }, reputation: 10 },
    lesson: "Sharp spears pierce heavy Chariot armor!",
  },
  {
    stage: 9,
    title: "Warlord's Hold",
    wallLevel: 3,
    garrison: { swordsman: 18, archer: 10, hoplite: 10, horseman: 6, chariot: 4 },
    hint: "Final test: bring Slingers, Hoplites, Horsemen, and Catapults to shatter the Lv.3 wall.",
    recommended: { slinger: 22, hoplite: 18, horseman: 8, catapult: 2 },
    reward: { wood: 2500, stone: 2500, silver: 2500, units: { chariot: 4, catapult: 1 }, reputation: 18 },
    lesson: "Campaign complete! You've mastered unit counters and are ready to conquer the Aegean!",
  },
];
