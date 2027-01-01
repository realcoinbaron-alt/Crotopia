/**
 * Pure timed booster definitions. Boosters are earned from story island events,
 * stored in player inventory, and activated on demand.
 */

export const BOOSTER_ORDER = [
  "build_boost",
  "attack_boost",
  "recruit_boost",
  "production_boost",
  "favor_boost",
];

export const BOOSTER_DEFS = {
  build_boost: {
    id: "build_boost",
    name: "Build Booster",
    icon: "🏗️",
    durationSec: 2 * 3600,
    effectText: "-30% building construction time for 2h",
    multiplier: 0.7,
  },
  attack_boost: {
    id: "attack_boost",
    name: "Attack Booster",
    icon: "⚔️",
    durationSec: 1 * 3600,
    effectText: "+20% land & naval attack power for 1h",
    multiplier: 1.2,
  },
  recruit_boost: {
    id: "recruit_boost",
    name: "Recruit Booster",
    icon: "🛡️",
    durationSec: 2 * 3600,
    effectText: "-25% troop & ship training time for 2h",
    multiplier: 0.75,
  },
  production_boost: {
    id: "production_boost",
    name: "Production Booster",
    icon: "🌾",
    durationSec: 2 * 3600,
    effectText: "+30% wood, stone & silver production for 2h",
    multiplier: 1.3,
  },
  favor_boost: {
    id: "favor_boost",
    name: "Favor Booster",
    icon: "⚡",
    durationSec: 2 * 3600,
    effectText: "+40% divine favor production for 2h",
    multiplier: 1.4,
  },
};
