import test from "node:test";
import assert from "node:assert/strict";
import { installFoundryMock } from "./helpers/foundry-mock.js";

installFoundryMock();

const { initializeEffectEngine } = await import(
  "../scripts/effect-engine/effect-engine.js"
);
const { analyzeEffectDefinition } = await import(
  "../scripts/effect-engine/validation/validation-engine.js"
);
const { compileEffectDefinition } = await import(
  "../scripts/effect-engine/compiler/effect-compiler.js"
);
const { buildPf2eEffectSources } = await import(
  "../scripts/effect-engine/compiler/pf2e-item-builder.js"
);
const { executeInstantComponents } = await import(
  "../scripts/effect-engine/instant-execution.js"
);
const { createEffectBuilder } = await import(
  "../scripts/effect-engine/builder/effect-builder.js"
);

initializeEffectEngine();

function baseDefinition(component) {
  return {
    schemaVersion: 2,
    id: "instant-death-test",
    name: "Instant Death Test",
    description: "",
    img: "icons/svg/skull.svg",
    duration: { value: 1, unit: "rounds", expiry: "turn-end" },
    components: [component],
    application: {},
    metadata: {}
  };
}

function makeActor({ dead = false, immunities = [] } = {}) {
  const toggles = [];
  const statuses = new Set(dead ? ["dead"] : []);
  const actor = {
    documentName: "Actor",
    uuid: "Actor.target",
    name: "Target",
    isDead: dead,
    statuses,
    attributes: { immunities },
    async toggleStatusEffect(statusId, options) {
      toggles.push({ statusId, options });
      if (options?.active) statuses.add(statusId);
      return true;
    }
  };
  return { actor, toggles };
}

test("death component validates category and ignores duration with a warning", () => {
  const direct = analyzeEffectDefinition(baseDefinition({ type: "death", category: "direct" }));
  assert.equal(direct.valid, true);

  const deathEffect = analyzeEffectDefinition(baseDefinition({ type: "death", category: "death-effect" }));
  assert.equal(deathEffect.valid, true);

  const invalid = analyzeEffectDefinition(baseDefinition({ type: "death", category: "unknown" }));
  assert.equal(invalid.valid, false);
  assert.equal(invalid.errors.some((issue) => issue.code === "DEATH_CATEGORY_INVALID"), true);

  const withDuration = analyzeEffectDefinition(baseDefinition({
    type: "death",
    category: "direct",
    duration: { value: 1, unit: "rounds", expiry: "turn-end" }
  }));
  assert.equal(withDuration.valid, true);
  assert.equal(withDuration.warnings.some((issue) => issue.code === "DEATH_DURATION_IGNORED"), true);
});

test("death compiles as an instant component and creates no PF2e Effect source", async () => {
  const compiled = await compileEffectDefinition(baseDefinition({ type: "death", category: "direct" }));
  assert.equal(compiled.instantComponents.length, 1);
  assert.equal(compiled.persistentComponents.length, 0);
  assert.equal(compiled.instantComponents[0].kind, "death");
  assert.equal(compiled.instantComponents[0].category, "direct");
  assert.equal(compiled.instantComponents[0].duration, null);
  assert.equal(compiled.instantComponents[0].durationSource, "instant");
  assert.deepEqual(buildPf2eEffectSources(compiled), []);
});

test("direct death applies Foundry's dead status as an overlay", async () => {
  const { actor, toggles } = makeActor();
  const results = await executeInstantComponents(
    baseDefinition({ type: "death", category: "direct" }),
    actor
  );

  assert.equal(results.length, 1);
  assert.equal(results[0].kind, "death");
  assert.equal(results[0].applied, true);
  assert.equal(results[0].immune, false);
  assert.deepEqual(toggles, [{
    statusId: "dead",
    options: { active: true, overlay: true }
  }]);
});

test("death execution is idempotent for an already dead Actor", async () => {
  const { actor, toggles } = makeActor({ dead: true });
  const [result] = await executeInstantComponents(
    baseDefinition({ type: "death", category: "direct" }),
    actor
  );

  assert.equal(result.applied, false);
  assert.equal(result.alreadyDead, true);
  assert.equal(toggles.length, 0);
});

test("death-effect category respects a matching PF2e immunity", async () => {
  const immunity = {
    type: "death-effects",
    test(statements) {
      return statements.has("item:type:effect") && statements.has("item:trait:death");
    }
  };
  const { actor, toggles } = makeActor({ immunities: [immunity] });
  const [result] = await executeInstantComponents(
    baseDefinition({ type: "death", category: "death-effect" }),
    actor
  );

  assert.equal(result.applied, false);
  assert.equal(result.immune, true);
  assert.equal(toggles.length, 0);
});

test("direct death deliberately bypasses death-effect immunity", async () => {
  const immunity = { type: "death-effects", test: () => true };
  const { actor, toggles } = makeActor({ immunities: [immunity] });
  const [result] = await executeInstantComponents(
    baseDefinition({ type: "death", category: "direct" }),
    actor
  );

  assert.equal(result.applied, true);
  assert.equal(result.immune, false);
  assert.equal(toggles.length, 1);
});

test("EffectBuilder.addDeath creates immutable normalized death components", () => {
  const definition = createEffectBuilder()
    .setName("Fatal")
    .addDeath({ category: "death-effect" })
    .build();

  assert.deepEqual(definition.components, [{ type: "death", category: "death-effect" }]);
  assert.equal(Object.isFrozen(definition.components[0]), true);
  assert.throws(() => createEffectBuilder().addDeath({ category: "unknown" }), TypeError);
});
