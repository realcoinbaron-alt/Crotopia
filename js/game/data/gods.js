/**
 * Pure Olympian Gods, Divine Spells, and Mythical Units data table.
 */

export const GOD_ORDER = ["zeus", "poseidon", "hera", "athena", "hades"];

export const GOD_DEFS = {
  zeus: {
    id: "zeus",
    name: "Zeus",
    icon: "⚡",
    title: "King of the Sky",
    description: "Master of thunder and chariots. Grants mighty land & naval battle blessings.",
    mythUnit: "minotaur",
    spells: [
      { id: "divine_sign", name: "Divine Sign", icon: "🛞", favorCost: 50, description: "Bestows 1 Chariot directly to your city.", effect: { kind: "grantUnit", unit: "chariot", count: 1 } },
      { id: "zeus_bolt", name: "Bolt of Olympus", icon: "⚡", favorCost: 75, description: "Shatters mountain veins for +240 Stone & +240 Silver.", effect: { kind: "grantRes", wood: 0, stone: 240, silver: 240 } },
      { id: "fair_wind", name: "Favorable Wind", icon: "🌬️", favorCost: 90, description: "+15% fleet combat power for 10 minutes.", effect: { kind: "buff", buffId: "fair_wind", durationSec: 600 } },
    ],
  },
  poseidon: {
    id: "poseidon",
    name: "Poseidon",
    icon: "🔱",
    title: "Lord of the Seas",
    description: "Ruler of the Aegean waves. Blesses timber harvests and shipyards.",
    mythUnit: "hydra",
    spells: [
      { id: "kings_gift", name: "King's Gift", icon: "🪵", favorCost: 35, description: "Washes +320 Wood ashore into your storehouses.", effect: { kind: "grantRes", wood: 320, stone: 0, silver: 0 } },
      { id: "call_ocean", name: "Call of the Ocean", icon: "⚓", favorCost: 70, description: "Boosts Harbor shipbuilding speed by 40% for 10 minutes.", effect: { kind: "buff", buffId: "call_ocean", durationSec: 600 } },
      { id: "sea_blessing", name: "Aegean Warship", icon: "🚢", favorCost: 110, description: "Summons 1 Light Ship into your harbor cove.", effect: { kind: "grantUnit", unit: "light_ship", count: 1 } },
    ],
  },
  hera: {
    id: "hera",
    name: "Hera",
    icon: "🦚",
    title: "Queen of Olympus",
    description: "Patron of prosperity, harvests, and rapid city growth.",
    mythUnit: "harpy",
    spells: [
      { id: "wedding", name: "Wedding", icon: "💍", favorCost: 40, description: "Celebration grants +150 Wood, +150 Stone, and +150 Silver.", effect: { kind: "grantRes", wood: 150, stone: 150, silver: 150 } },
      { id: "happiness", name: "Happiness", icon: "☀️", favorCost: 85, description: "+50% all resource production for 10 minutes.", effect: { kind: "buff", buffId: "happiness", durationSec: 600 } },
      { id: "pop_growth", name: "Population Growth", icon: "🛡️", favorCost: 75, description: "Speeds up Barracks training by 40% for 10 minutes.", effect: { kind: "buff", buffId: "pop_growth", durationSec: 600 } },
    ],
  },
  athena: {
    id: "athena",
    name: "Athena",
    icon: "🦉",
    title: "Goddess of Wisdom",
    description: "Protector of Greek cities, tactical genius, and heroic warriors.",
    mythUnit: "pegasus",
    spells: [
      { id: "patroness", name: "Patroness", icon: "⚔️", favorCost: 55, description: "Calls 4 random land soldiers to your city banner.", effect: { kind: "randomTroops", count: 4 } },
      { id: "wisdom", name: "Athena's Wisdom", icon: "📜", favorCost: 60, description: "Grants +180 Wood and +240 Silver from trade insight.", effect: { kind: "grantRes", wood: 180, stone: 0, silver: 240 } },
      { id: "heroic_power", name: "Heroic Power", icon: "🦁", favorCost: 95, description: "+15% land army combat power for 10 minutes.", effect: { kind: "buff", buffId: "heroic_power", durationSec: 600 } },
    ],
  },
  hades: {
    id: "hades",
    name: "Hades",
    icon: "💀",
    title: "Lord of the Underworld",
    description: "Keeper of subterranean silver riches and fearsome mythic guardians.",
    mythUnit: "cerberus",
    spells: [
      { id: "treasures", name: "Underworld Treasures", icon: "🪙", favorCost: 40, description: "Unearths +360 Silver directly into your treasury.", effect: { kind: "grantRes", wood: 0, stone: 0, silver: 360 } },
      { id: "plague_tribute", name: "Dark Tribute", icon: "🪨", favorCost: 65, description: "Claims +240 Wood and +240 Stone.", effect: { kind: "grantRes", wood: 240, stone: 240, silver: 0 } },
      { id: "helm_shadow", name: "Helm of Shadow", icon: "🕳️", favorCost: 80, description: "Grants 2 Hoplites and hides +150 Silver in your Cave.", effect: { kind: "helmShadow" } },
    ],
  },
};

export const MYTH_UNIT_ORDER = ["minotaur", "hydra", "harpy", "pegasus", "cerberus"];

export const MYTH_UNIT_DEFS = {
  minotaur: {
    id: "minotaur",
    name: "Minotaur",
    icon: "🐂",
    category: "land",
    god: "zeus",
    minTemple: 1,
    favorCost: 30,
    cost: { wood: 160, stone: 140, silver: 180 },
    pop: 15,
    trainTimeSec: 22,
    attackType: "blunt",
    attack: 220,
    defense: { blunt: 240, sharp: 140, distance: 190 },
    speed: 10,
    loot: 180,
    description: "Colossal labyrinth beast of Zeus with crushing blunt force.",
  },
  hydra: {
    id: "hydra",
    name: "Hydra",
    icon: "🐉",
    category: "naval",
    god: "poseidon",
    minTemple: 1,
    favorCost: 40,
    cost: { wood: 240, stone: 160, silver: 220 },
    pop: 25,
    trainTimeSec: 28,
    attackType: "naval",
    attack: 420,
    defense: { naval: 420 },
    speed: 8,
    capacity: 0,
    description: "Many-headed sea monster of Poseidon that dominates naval battles.",
  },
  harpy: {
    id: "harpy",
    name: "Harpy",
    icon: "🦅",
    category: "land",
    god: "hera",
    minTemple: 1,
    favorCost: 25,
    cost: { wood: 130, stone: 90, silver: 150 },
    pop: 10,
    trainTimeSec: 16,
    attackType: "blunt",
    attack: 165,
    defense: { blunt: 80, sharp: 60, distance: 90 },
    speed: 28,
    loot: 240,
    description: "Winged raider of Hera with unmatched speed and plunder capacity.",
  },
  pegasus: {
    id: "pegasus",
    name: "Pegasus",
    icon: "🦄",
    category: "land",
    god: "athena",
    minTemple: 1,
    favorCost: 30,
    cost: { wood: 150, stone: 120, silver: 140 },
    pop: 12,
    trainTimeSec: 18,
    attackType: "sharp",
    attack: 110,
    defense: { blunt: 260, sharp: 180, distance: 160 },
    speed: 30,
    loot: 120,
    description: "Swift winged steed of Athena, premier rapid-response city defender.",
  },
  cerberus: {
    id: "cerberus",
    name: "Cerberus",
    icon: "🐺",
    category: "land",
    god: "hades",
    minTemple: 1,
    favorCost: 35,
    cost: { wood: 140, stone: 180, silver: 200 },
    pop: 18,
    trainTimeSec: 24,
    attackType: "blunt",
    attack: 190,
    defense: { blunt: 310, sharp: 280, distance: 320 },
    speed: 8,
    loot: 140,
    description: "Three-headed hound of Hades, nearly impregnable in city defense.",
  },
};

export function findSpell(spellId) {
  for (const g of Object.values(GOD_DEFS)) {
    const sp = g.spells.find((s) => s.id === spellId);
    if (sp) return { god: g, spell: sp };
  }
  return null;
}
