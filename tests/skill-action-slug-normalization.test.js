import test from "node:test";
import assert from "node:assert/strict";
import { installFoundryMock } from "./helpers/foundry-mock.js";
installFoundryMock();
const { normalizeActionSlug } = await import("../scripts/critical-forge/utils.js");
const { createPf2eSelectionContext } = await import("../scripts/critical-forge/adapters/pf2e/pf2e-context-adapter.js");
const { normalizeCardDefinition } = await import("../scripts/critical-forge/schema/card-normalizer.js");
const { matchCard } = await import("../scripts/critical-forge/selection/card-matcher.js");

test("PF2e action identifiers normalize to canonical action slugs", () => {
  for (const value of ["pick-a-lock", "Pick a Lock", "pickALock", "pickalock", "action:slug:pick-a-lock", "action:pick-a-lock"]) assert.equal(normalizeActionSlug(value), "pick-a-lock", value);
  assert.equal(normalizeActionSlug("Disable a Device"), "disable-a-device");
  assert.equal(normalizeActionSlug("treatWounds"), "treat-wounds");
  assert.equal(normalizeActionSlug("administerfirstaid"), "administer-first-aid");
});

test("PF2e skill context reads current action:<slug> roll options", () => {
  const report = createPf2eSelectionContext({ roll: { degreeOfSuccess: 0, options: { type: "skill-check", identifier: "thievery" } }, rollOptions: ["check:statistic:thievery", "action:pick-a-lock"] });
  assert.equal(report.context.category, "skillCheckCriticalFailure");
  assert.deepEqual(report.context.skillTypes, ["thievery"]);
  assert.deepEqual(report.context.actionSlugs, ["pick-a-lock"]);
});

test("Pick a Lock skill cards match equivalent action representations", () => {
  const card = normalizeCardDefinition({ schemaVersion: 1, id: "tests.skill.pick-a-lock", packId: "tests", category: "skillCheckCriticalFailure", deckType: "skill", tone: "humorous", impact: "narrative", titleKey: "Tests.Title", descriptionKey: "Tests.Description", weight: 1, tags: [], filters: { skillTypes: ["thievery"], actionSlugs: ["pick-a-lock"] }, effect: null });
  for (const value of ["pick-a-lock", "Pick a Lock", "pickALock", "pickalock"]) {
    const match = matchCard(card, { category: "skillCheckCriticalFailure", skillTypes: ["thievery"], actionSlugs: [value] });
    assert.equal(match.eligible, true, value);
  }
});
