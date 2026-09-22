export const EFFECT_POWER_TYPES = Object.freeze({
  EFFECT: "effect",
  SPELL: "spell"
});

export function normalizeEffectPower(power = null) {
  const type = power?.type === EFFECT_POWER_TYPES.SPELL
    ? EFFECT_POWER_TYPES.SPELL
    : EFFECT_POWER_TYPES.EFFECT;

  const rawValue = Number(power?.value ?? 1);
  const value = Number.isInteger(rawValue) && rawValue >= 0 ? rawValue : 1;

  return { type, value };
}

export function validateEffectPowerValue(type, value) {
  const normalizedType = type === EFFECT_POWER_TYPES.SPELL
    ? EFFECT_POWER_TYPES.SPELL
    : EFFECT_POWER_TYPES.EFFECT;
  const number = Number(value);

  if (!Number.isInteger(number) || number < 0) {
    throw new TypeError("Effect power must be a non-negative integer.");
  }
  if (normalizedType === EFFECT_POWER_TYPES.SPELL && number > 10) {
    throw new RangeError("Spell rank must be between 0 and 10.");
  }

  return { type: normalizedType, value: number };
}
