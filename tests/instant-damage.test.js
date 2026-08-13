import test from "node:test";
import assert from "node:assert/strict";
import { installFoundryMock } from "./helpers/foundry-mock.js";

installFoundryMock({
  damageTypes: {
    fire: "PF2E.TraitFire",
    poison: "PF2E.TraitPoison"
  }
});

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
const { applyEffectToTargets } = await import(
  "../scripts/effect-engine/effect-application.js"
);
const { createEffectApi } = await import("../scripts/api/effect-api.js");

initializeEffectEngine();

function baseDefinition(components) {
  return {
    schemaVersion: 2,
    id: "instant-damage-test",
    name: "Instant Damage Test",
    description: "",
    img: "icons/svg/blood.svg",
    duration: { value: 1, unit: "rounds", expiry: "turn-end" },
    components,
    application: {},
    metadata: {}
  };
}

class FakeDamageRoll {
  constructor(formula) {
    this.formula = formula;
    this.total = null;
  }

  async evaluate() {
    this.total = 11;
    return this;
  }
}

function makeActor() {
  const applications = [];
  const creations = [];
  const token = {
    documentName: "Token",
    uuid: "Scene.test.Token.target"
  };
  const actor = {
    documentName: "Actor",
    id: "target",
    uuid: "Actor.target",
    name: "Target",
    items: [],
    async getTokenDocument() {
      return token;
    },
    async applyDamage(params) {
      applications.push(params);
      return { applied: params.damage.total };
    },
    async createEmbeddedDocuments(type, sources, options) {
      creations.push({ type, sources, options });
      return sources.map((source, index) => ({ id: `effect-${index}`, ...source }));
    }
  };
  return { actor, token, applications, creations };
}

function installDamageRoll() {
  globalThis.CONFIG.Dice = {
    DamageRoll: FakeDamageRoll,
    rolls: [FakeDamageRoll]
  };
}

test("damage component validates formula, damage type, and ignores duration with a warning", () => {
  const missingFormula = analyzeEffectDefinition(baseDefinition([
    { type: "damage", formula: "", damageType: "fire" }
  ]));
  assert.equal(missingFormula.valid, false);
  assert.equal(missingFormula.errors.some((issue) => issue.code === "DAMAGE_FORMULA_MISSING"), true);

  const invalidType = analyzeEffectDefinition(baseDefinition([
    { type: "damage", formula: "1d6", damageType: "rainbow" }
  ]));
  assert.equal(invalidType.valid, false);
  assert.equal(invalidType.errors.some((issue) => issue.code === "DAMAGE_TYPE_INVALID"), true);

  const withDuration = analyzeEffectDefinition(baseDefinition([
    {
      type: "damage",
      formula: "1d6",
      damageType: "fire",
      duration: { value: 1, unit: "rounds", expiry: "turn-end" }
    }
  ]));
  assert.equal(withDuration.valid, true);
  assert.equal(withDuration.warnings.some((issue) => issue.code === "DAMAGE_DURATION_IGNORED"), true);
});

test("compiler separates instant damage from persistent components", async () => {
  const compiled = await compileEffectDefinition(baseDefinition([
    { type: "damage", formula: "2d6+3", damageType: "fire" },
    { type: "resistance", resistanceType: "fire", value: 5 }
  ]));

  assert.equal(compiled.instantComponents.length, 1);
  assert.equal(compiled.persistentComponents.length, 1);
  assert.equal(compiled.instantComponents[0].kind, "damage");
  assert.equal(compiled.instantComponents[0].execution, "instant");
  assert.equal(compiled.instantComponents[0].duration, null);
  assert.equal(compiled.instantComponents[0].durationSource, "instant");

  const sources = buildPf2eEffectSources(compiled);
  assert.equal(sources.length, 1);
  assert.deepEqual(sources[0].system.rules, [
    { key: "Resistance", type: "fire", value: 5 }
  ]);
});

test("pure instant damage does not create a persistent PF2e Effect source", async () => {
  const compiled = await compileEffectDefinition(baseDefinition([
    { type: "damage", formula: "8", damageType: "poison" }
  ]));

  assert.deepEqual(buildPf2eEffectSources(compiled), []);
});

test("execute rolls typed PF2e damage once per target and delegates application to the Actor", async () => {
  installDamageRoll();
  const { actor, applications } = makeActor();
  const definition = baseDefinition([
    { type: "damage", formula: "2d6+3", damageType: "fire" }
  ]);

  const results = await executeInstantComponents(definition, actor);

  assert.equal(results.length, 1);
  assert.equal(results[0].kind, "damage");
  assert.equal(results[0].formula, "2d6+3");
  assert.equal(results[0].damageType, "fire");
  assert.equal(results[0].total, 11);
  assert.equal(results[0].roll.formula, "(2d6+3)[fire]");
  assert.equal(applications.length, 1);
  assert.equal(applications[0].damage, results[0].roll);
  assert.equal(applications[0].token.uuid, "Scene.test.Token.target");
  assert.equal(applications[0].skipIWR, false);
  assert.deepEqual([...applications[0].rollOptions], []);
});

test("public effects.execute exposes instant execution without creating an Item", async () => {
  installDamageRoll();
  const { actor, applications, creations } = makeActor();
  const api = createEffectApi();
  const results = await api.execute(baseDefinition([
    { type: "damage", formula: "5", damageType: "poison" }
  ]), actor);

  assert.equal(results.length, 1);
  assert.equal(applications.length, 1);
  assert.equal(creations.length, 0);
});

test("effects.apply executes pure instant damage and creates no empty PF2e Effect", async () => {
  installDamageRoll();
  const { actor, applications, creations } = makeActor();
  const created = await applyEffectToTargets(baseDefinition([
    { type: "damage", formula: "1d6", damageType: "poison" }
  ]), actor);

  assert.deepEqual(created, []);
  assert.equal(creations.length, 0);
  assert.equal(applications.length, 1);
});

test("effects.apply can suppress instant execution explicitly", async () => {
  installDamageRoll();
  const { actor, applications } = makeActor();
  await applyEffectToTargets(baseDefinition([
    { type: "damage", formula: "1d6", damageType: "poison" }
  ]), actor, { executeInstant: false });

  assert.equal(applications.length, 0);
});
