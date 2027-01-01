/**
 * Pure training campaign logic & unit counter helpers.
 * Zero DOM / Three.js dependencies.
 */
import { UNIT_DEFS, LAND_UNIT_ORDER } from "./data/units.js";
import { TRAINING_STAGES, TRAINING_OUTPOST_ID, ATTACK_TYPE_META } from "./data/training.js";

export { TRAINING_STAGES, TRAINING_OUTPOST_ID, ATTACK_TYPE_META };

export function createInitialTrainingState() {
  return { stage: 0, completed: [], lastLesson: null };
}

export function ensureTrainingState(state) {
  if (!state.training || typeof state.training !== "object") {
    state.training = createInitialTrainingState();
  }
  state.training.stage = Math.max(0, Math.min(TRAINING_STAGES.length, Math.floor(Number(state.training.stage) || 0)));
  if (!Array.isArray(state.training.completed)) state.training.completed = [];
  return state.training;
}

export function getCurrentTrainingStage(state) {
  const t = ensureTrainingState(state);
  if (t.stage >= TRAINING_STAGES.length) return null;
  return TRAINING_STAGES[t.stage];
}

/**
 * Returns structured counter profile for a land unit:
 * attack type, attack power, strongest defense type, weakest defense type.
 */
export function getUnitCounterProfile(unitId) {
  const d = UNIT_DEFS[unitId];
  if (!d || d.category !== "land") return null;
  const def = d.defense || { blunt: 0, sharp: 0, distance: 0 };
  const types = ["blunt", "sharp", "distance"];
  let strong = types[0];
  let weak = types[0];
  for (const t of types) {
    if ((def[t] || 0) > (def[strong] || 0)) strong = t;
    if ((def[t] || 0) < (def[weak] || 0)) weak = t;
  }
  return {
    unitId,
    attackType: d.attackType,
    attackMeta: ATTACK_TYPE_META[d.attackType] || ATTACK_TYPE_META.blunt,
    attack: d.attack,
    defense: { blunt: def.blunt || 0, sharp: def.sharp || 0, distance: def.distance || 0 },
    strongDef: strong,
    weakDef: weak,
  };
}

/** Summarizes total defense by type for an enemy garrison and identifies its weakest defense type. */
export function analyzeGarrison(garrison) {
  const totals = { blunt: 0, sharp: 0, distance: 0 };
  let totalUnits = 0;
  for (const [id, c] of Object.entries(garrison || {})) {
    const d = UNIT_DEFS[id];
    if (c > 0 && d?.category === "land") {
      totalUnits += c;
      totals.blunt += (d.defense?.blunt || 0) * c;
      totals.sharp += (d.defense?.sharp || 0) * c;
      totals.distance += (d.defense?.distance || 0) * c;
    }
  }
  const order = ["blunt", "sharp", "distance"].sort((a, b) => totals[a] - totals[b]);
  return {
    totalUnits,
    defenseTotals: totals,
    weakestType: order[0],
    strongestType: order[2],
  };
}

/** Picks available units from the player's city that best match the stage's recommended army. */
export function buildAvailableRecommended(stage, cityUnits) {
  const pick = {};
  if (!stage) return pick;
  for (const [id, want] of Object.entries(stage.recommended || {})) {
    const have = Math.floor(Number(cityUnits?.[id]) || 0);
    if (have > 0) pick[id] = Math.min(have, want);
  }
  // If player has none of the recommended unit type, fall back to any available units targeting the weakest defense
  if (Object.values(pick).reduce((a, b) => a + b, 0) === 0) {
    const { weakestType } = analyzeGarrison(stage.garrison);
    const preferred = LAND_UNIT_ORDER.filter((id) => UNIT_DEFS[id]?.attackType === weakestType);
    for (const id of [...preferred, ...LAND_UNIT_ORDER]) {
      const have = Math.floor(Number(cityUnits?.[id]) || 0);
      if (have > 0) {
        pick[id] = have;
        break;
      }
    }
  }
  return pick;
}
