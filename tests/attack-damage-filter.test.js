import test from "node:test";
import assert from "node:assert/strict";
import { attackFilterFields, attackFilterFromForm, readAttackFilter, syncAttackFilter } from "../scripts/effect-engine/attack-damage-filter.js";
import { buildModifier } from "../scripts/effect-engine/builder/component-builder.js";
import { modifierComponent } from "../scripts/effect-engine/components/modifier-component.js";
import { parseEffectItemRules } from "../scripts/effect-engine/item-definition-adapter.js";

globalThis.game = { i18n: { lang: "en", localize: key => key } };
globalThis.CONFIG = { PF2E: {} };
globalThis.foundry = { utils: { deepClone: structuredClone } };
const selector = "melee-attack-roll";
const form = new FormData();
for (const type of ["slashing", "bludgeoning"]) form.append("types", type);
const component = buildModifier({ selector, value: -2, modifierType: "circumstance",
  ...attackFilterFromForm({}, selector, form, "types") });

test("one underwater modifier matches weapon and NPC attacks with either type", async () => {
  const { rules } = await modifierComponent.compile(component);
  assert.equal(rules.length, 1);
  const [rule] = rules;
  assert.equal(rule.selector, selector);
  assert.equal(rule.type, "circumstance");
  assert.equal(rule.value, -2);
  const matches = (...options) => rule.predicate.every(group => group.or.some(option => options.includes(option)));
  assert.ok(matches("item:type:weapon", "item:damage:type:slashing"));
  assert.ok(matches("item:type:weapon", "item:category:unarmed", "item:damage:type:bludgeoning"));
  assert.ok(matches("item:type:melee", "item:damage:type:slashing"));
  assert.ok(!matches("item:type:melee", "item:damage:type:piercing"));
  assert.ok(!matches("item:type:weapon", "item:damage:type:piercing", "damage:type:slashing"));
  assert.ok(!matches("item:type:spell", "item:damage:type:slashing"));
});

test("reopening a compiled modifier restores its checkboxes", async () => {
  const { rules } = await modifierComponent.compile(component);
  const parsed = await parseEffectItemRules(rules);
  assert.deepEqual(parsed, { components: [component], unmanagedRules: [] });
  const view = attackFilterFields(parsed.components[0]);
  assert.ok(view.showAttackFilter);
  assert.deepEqual(view.attackDamageGroups.flatMap(g => g.options.filter(o => o.selected).map(o => o.value)).sort(), ["bludgeoning", "slashing"]);
});

test("empty or hidden selections do not restrict unrelated modifiers", () => {
  assert.deepEqual(attackFilterFromForm(component, selector, new FormData(), "types"), {});
  const field = { querySelectorAll: () => [] };
  for (const choice of ["ac", "spell-attack-roll", "damage", "all"]) {
    syncAttackFilter({ querySelector: () => field }, choice);
    assert.ok(field.hidden);
    assert.deepEqual(attackFilterFromForm(component, choice, form, "types"), {});
  }
  for (const choice of ["attack", "strike-attack-roll", selector, "ranged-attack-roll"]) {
    syncAttackFilter({ querySelector: () => field }, choice);
    assert.equal(field.hidden, false);
    const data = new FormData();
    data.append("types", "fire");
    assert.deepEqual(readAttackFilter({ selector: choice, ...attackFilterFromForm({}, choice, data, "types") }), ["fire"]);
  }
});

test("unknown conditions and unavailable damage types remain unmanaged", async () => {
  const { rules: [rule] } = await modifierComponent.compile(component);
  for (const predicate of [["other"], [...rule.predicate, "other"], [rule.predicate[0], { or: ["item:damage:type:missing"] }]]) {
    const custom = { ...rule, predicate };
    assert.deepEqual(await parseEffectItemRules([custom]), { components: [], unmanagedRules: [custom] });
    assert.deepEqual(attackFilterFromForm(custom, selector, form, "types"), { predicate });
  }
});

test("switching between attack scopes keeps checks, leaving them clears stale choices", () => {
  const box = { checked: true };
  const field = { querySelectorAll: () => [box] };
  const card = { querySelector: () => field };
  syncAttackFilter(card, selector);
  syncAttackFilter(card, "strike-attack-roll");
  assert.equal(box.checked, true);
  syncAttackFilter(card, "spell-attack-roll");
  syncAttackFilter(card, selector);
  assert.equal(box.checked, false);
});

test("versatile attack follows the current type on each simulated roll", async () => {
  const { rules: [rule] } = await modifierComponent.compile(component);
  const matches = type => rule.predicate.every(group =>
    group.or.some(value => ["item:type:weapon", "item:trait:versatile-p", "item:damage:type:" + type].includes(value)));
  assert.deepEqual(["slashing", "piercing", "slashing"].map(matches), [true, false, true]);
});
