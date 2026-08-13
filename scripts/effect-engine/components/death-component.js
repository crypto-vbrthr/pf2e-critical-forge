function error(code, messageKey, data = {}) {
  return { code, messageKey, data };
}

const DEATH_CATEGORIES = new Set(["direct", "death-effect"]);

export const deathComponent = {
  type: "death",

  validate(component) {
    const errors = [];
    const warnings = [];
    const category = String(component.category ?? "direct").trim();

    if (!DEATH_CATEGORIES.has(category)) {
      errors.push(error(
        "DEATH_CATEGORY_INVALID",
        "Validation.Components.Death.CategoryInvalid",
        { category }
      ));
    }

    if (Object.hasOwn(component, "duration") && component.duration != null) {
      warnings.push(error(
        "DEATH_DURATION_IGNORED",
        "Validation.Components.Death.DurationIgnored"
      ));
    }

    return { errors, warnings };
  },

  async compile(component) {
    return {
      kind: "death",
      execution: "instant",
      category: String(component.category ?? "direct").trim() || "direct",
      rules: []
    };
  },

  describe(component) {
    return String(component.category ?? "direct").trim() === "death-effect"
      ? "death effect"
      : "direct death";
  }
};
