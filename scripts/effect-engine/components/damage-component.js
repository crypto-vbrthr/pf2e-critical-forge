import { isKnownDamageType } from "../catalogs/damage-type-catalog.js";

function error(code, messageKey, data = {}) {
  return { code, messageKey, data };
}

export const damageComponent = {
  type: "damage",

  validate(component) {
    const errors = [];
    const warnings = [];

    if (typeof component.formula !== "string" || !component.formula.trim()) {
      errors.push(error(
        "DAMAGE_FORMULA_MISSING",
        "Validation.Components.Damage.FormulaMissing"
      ));
    }

    if (typeof component.damageType !== "string" || !isKnownDamageType(component.damageType)) {
      errors.push(error(
        "DAMAGE_TYPE_INVALID",
        "Validation.Components.Damage.TypeInvalid",
        { damageType: String(component.damageType ?? "") }
      ));
    }

    if (Object.hasOwn(component, "duration") && component.duration != null) {
      warnings.push(error(
        "DAMAGE_DURATION_IGNORED",
        "Validation.Components.Damage.DurationIgnored"
      ));
    }

    return { errors, warnings };
  },

  async compile(component) {
    return {
      kind: "damage",
      execution: "instant",
      formula: component.formula.trim(),
      damageType: component.damageType,
      rules: []
    };
  },

  describe(component) {
    return `${component.formula} ${component.damageType} damage`;
  }
};
