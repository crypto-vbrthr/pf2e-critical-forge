import test from "node:test";
import assert from "node:assert/strict";
import { installFoundryMock } from "./helpers/foundry-mock.js";
import { shakenNerves } from "./fixtures/effects.js";
import { createEffectBuilder } from "../scripts/effect-engine/builder/effect-builder.js";
import { createEffectEditorSession } from "../scripts/effect-forge/effect-editor.js";
import { parseEffectImport, serializeEffectExport } from "../scripts/effect-forge/effect-transfer.js";
import { extractEffectDefinitionFromItem } from "../scripts/effect-engine/item-definition-adapter.js";
import { modifierComponent } from "../scripts/effect-engine/components/modifier-component.js";
import { MODULE_ID } from "../scripts/constants.js";

installFoundryMock();
foundry.utils.randomID = () => crypto.randomUUID();
globalThis.HTMLElement = class {};
globalThis.HTMLFormElement = class extends HTMLElement {};
const api = { selectors: { customValue: "custom" }, builders: { effect: createEffectBuilder } };

function edit(component, selected) {
  const session = createEffectEditorSession({ ...shakenNerves(), components: [component] });
  const root = new HTMLElement();
  root.querySelectorAll = () => [
    { name: "effectName", value: "Aquatic" },
    { name: "durationValue", value: "2" },
    { name: "components.0.selectorChoice", value: component.selector },
    { name: "components.0.value", value: "-2" },
    ...["slashing", "piercing", "bludgeoning"].map(value => ({
      name: "components.0.attackDamageTypes", type: "checkbox", value, checked: selected.includes(value)
    }))
  ];
  session.syncFromForm(root, { api });
  return session.buildDefinition({ api });
}

test("embedded editor, JSON transfer and stored item retain a single filtered modifier", async () => {
  const definition = edit({ type: "modifier", selector: "melee-attack-roll" }, ["slashing", "bludgeoning"]);
  const imported = parseEffectImport(serializeEffectExport(definition)).definition;
  const [modifier] = imported.components;
  assert.deepEqual(modifier.predicate[1].or, ["item:damage:type:bludgeoning", "item:damage:type:slashing"]);
  const { rules } = await modifierComponent.compile(modifier);
  const result = await extractEffectDefinitionFromItem({
    type: "effect", name: "Aquatic", flags: { [MODULE_ID]: { definition: imported } }, system: { rules }
  });
  assert.deepEqual(result.definition.components, definition.components);
  assert.deepEqual(result.unmanagedRules, []);
  assert.deepEqual(edit(modifier, []).components[0].predicate, []);
});

test("embedded editing retains custom predicate and label", () => {
  const predicate = ["target:trait:undead"];
  const [edited] = edit({ type: "modifier", selector: "attack", label: "Legacy", predicate }, []).components;
  assert.deepEqual(edited.predicate, predicate);
  assert.equal(edited.label, "Legacy");
});
