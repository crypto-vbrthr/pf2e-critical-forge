import { componentRegistry } from "./component-registry.js";
import { validateEffectDefinition } from "./effect-validator.js";
import { EffectValidationError } from "../core/errors.js";
import { normalizeEffectPower } from "./power.js";

export async function compileEffectDefinition(definition, context = {}) {
  const validation = validateEffectDefinition(definition);
  if (!validation.valid) throw new EffectValidationError(validation);

  const cloned = foundry.utils.deepClone(definition);
  cloned.power = normalizeEffectPower(cloned.power);
  const components = [];

  for (const [index, component] of cloned.components.entries()) {
    const handler = componentRegistry.get(component.type);
    components.push(await handler.compile(component, {
      ...context,
      definition: cloned,
      index,
      duration: cloned.duration ?? null
    }));
  }

  const rules = components.flatMap((component) => component.rules ?? []);

  return Object.freeze({
    schemaVersion: cloned.schemaVersion,
    id: cloned.id ?? null,
    name: cloned.name,
    description: cloned.description ?? "",
    img: cloned.img ?? "icons/svg/aura.svg",
    power: foundry.utils.deepFreeze(foundry.utils.deepClone(cloned.power)),
    duration: cloned.duration ?? { value: -1, unit: "unlimited", expiry: null },
    components,
    rules,
    application: cloned.application ?? {},
    metadata: cloned.metadata ?? {},
    validation
  });
}
