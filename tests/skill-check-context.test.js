import test from "node:test";
import assert from "node:assert/strict";
import { installFoundryMock, assertDeepFrozen } from "./helpers/foundry-mock.js";

installFoundryMock();

const { createPf2eSelectionContext } = await import("../scripts/critical-forge/adapters/pf2e/pf2e-context-adapter.js");
const { normalizeCardDefinition } = await import("../scripts/critical-forge/schema/card-normalizer.js");
const { validateCardDefinition } = await import("../scripts/critical-forge/schema/card-validator.js");
const { matchCard } = await import("../scripts/critical-forge/selection/card-matcher.js");
const { resolveRequestedCardDeck, categorySupportsCardDeck } = await import("../scripts/critical-forge/decks/card-deck.js");
const { evaluateCriticalTrigger } = await import("../scripts/critical-forge/trigger/critical-trigger-policy.js");

function equipment() {
  return {
    id: "tools-1",
    uuid: "Actor.hero.Item.tools-1",
    name: "Repair Kit",
    type: "equipment",
    system: { traits: { value: ["tool"], otherTags: ["repair"] } }
  };
}

test("PF2e adapter classifies a critical Crafting check and captures action and item context", () => {
  const report = createPf2eSelectionContext({
    item: equipment(),
    message: {
      flags: {
        pf2e: {
          context: {
            type: "skill-check",
            statistic: "crafting",
            action: "repair",
            dc: { value: 24 },
            outcome: "criticalFailure",
            options: [
              "check:statistic:crafting",
              "action:slug:repair",
              "item:type:equipment",
              "item:trait:tool"
            ]
          }
        }
      },
      rolls: [{ degreeOfSuccess: 0, options: { type: "skill-check", identifier: "crafting" } }]
    }
  });

  assert.equal(report.valid, true);
  assert.equal(report.context.category, "skillCheckCriticalFailure");
  assert.deepEqual(report.context.skillTypes, ["crafting"]);
  assert.deepEqual(report.context.actionSlugs, ["repair"]);
  assert.deepEqual(report.context.itemTypes, ["equipment"]);
  assert.deepEqual(report.context.itemTraits, ["tool", "repair"]);
  assert.equal(report.metadata.roll.family, "skillCheck");
  assert.equal(report.metadata.skill.type, "crafting");
  assert.equal(report.metadata.skill.action, "repair");
  assert.equal(report.metadata.skill.dc, 24);
  assert.equal(report.metadata.skill.item.uuid, "Actor.hero.Item.tools-1");
  assert.equal(report.snapshot.roll.skillType, "crafting");
  assertDeepFrozen(report);
});

test("skill detection supports Lore checks without treating Perception as a skill", () => {
  const lore = createPf2eSelectionContext({
    roll: { degreeOfSuccess: 3, options: { type: "skill-check", identifier: "engineering-lore" } },
    rollOptions: ["check:statistic:engineering-lore"]
  });
  assert.equal(lore.context.category, "skillCheckCriticalSuccess");
  assert.deepEqual(lore.context.skillTypes, ["engineering-lore"]);
  assert.equal(lore.metadata.skill.isLore, true);

  const perception = createPf2eSelectionContext({
    roll: { degreeOfSuccess: 3, options: { type: "check", identifier: "perception" } },
    rollOptions: ["check:statistic:perception"]
  });
  assert.equal(perception.context.category, "criticalHit");
  assert.equal(perception.metadata.roll.family, "unknown");
  assert.deepEqual(perception.context.skillTypes, []);
});

test("skill cards can filter by skill, action, item type, and item traits", () => {
  const card = normalizeCardDefinition({
    schemaVersion: 1,
    id: "tests.skill.repair",
    packId: "tests",
    category: "skillCheckCriticalFailure",
    deckType: "skill",
    tone: "humorous",
    impact: "light",
    titleKey: "Tests.Title",
    descriptionKey: "Tests.Description",
    weight: 1,
    tags: [],
    filters: {
      skillTypes: ["crafting"],
      actionSlugs: ["repair"],
      itemTypes: ["equipment"],
      itemTraits: ["tool"],
      excludedItemTraits: ["magical"]
    },
    effect: null
  });

  assert.equal(validateCardDefinition(card).valid, true);
  const matched = matchCard(card, {
    category: "skillCheckCriticalFailure",
    skillTypes: ["crafting"],
    actionSlugs: ["repair"],
    itemTypes: ["equipment"],
    itemTraits: ["tool", "repair"]
  });
  assert.equal(matched.eligible, true);
  assert.equal(matched.requestedDeckType, "skill");

  const rejected = matchCard(card, {
    category: "skillCheckCriticalFailure",
    skillTypes: ["crafting"],
    actionSlugs: ["repair"],
    itemTypes: ["equipment"],
    itemTraits: ["tool", "magical"]
  });
  assert.equal(rejected.eligible, false);
  assert.equal(rejected.rejectedBy.includes("excludedItemTraits"), true);
});

test("skill criticals use a dedicated deck and normal critical trigger semantics", () => {
  assert.equal(resolveRequestedCardDeck({ category: "skillCheckCriticalFailure", skillTypes: ["thievery"] }), "skill");
  assert.equal(categorySupportsCardDeck("skillCheckCriticalSuccess", "skill"), true);
  assert.equal(categorySupportsCardDeck("criticalFumble", "skill"), false);

  const result = evaluateCriticalTrigger({
    context: { category: "skillCheckCriticalFailure" },
    metadata: { degreeOfSuccess: { index: 0 }, roll: { dieResult: 1 } }
  }, { behavior: "automatic", scope: "natural" });
  assert.equal(result.matched, true);
  assert.equal(result.action, "automatic");
});
