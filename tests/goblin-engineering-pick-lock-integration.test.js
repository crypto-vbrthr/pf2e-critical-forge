import test from "node:test";
import assert from "node:assert/strict";
import { installFoundryMock } from "./helpers/foundry-mock.js";
installFoundryMock();

const { createPf2eSelectionContext } = await import("../scripts/critical-forge/adapters/pf2e/pf2e-context-adapter.js");
const { normalizeCardDefinition } = await import("../scripts/critical-forge/schema/card-normalizer.js");
const { matchCard } = await import("../scripts/critical-forge/selection/card-matcher.js");

// Contract fixture for Goblin Engineering's "Broken Pick Requests Promotion".
// Keep this test self-contained: Critical Forge's test suite must never depend
// on a sibling checkout or a developer-specific module directory.
const BROKEN_PICK_REQUESTS_PROMOTION = Object.freeze({
  schemaVersion: 1,
  id: "pf2e-critical-forge-goblin-engineering.equipment-incidents.ei-005-broken-pick-requests-promotion",
  packId: "pf2e-critical-forge-goblin-engineering.equipment-incidents",
  category: "skillCheckCriticalFailure",
  deckType: "skill",
  tone: "humorous",
  impact: "narrative",
  titleKey: "PF2E_GOBLIN_ENGINEERING.Cards.BrokenPickRequestsPromotion.Title",
  descriptionKey: "PF2E_GOBLIN_ENGINEERING.Cards.BrokenPickRequestsPromotion.Description",
  fallbackTitle: "Broken Pick Requests Promotion",
  fallbackDescription: "Resolve the normal critical failure for Pick a Lock, including the broken tools.",
  weight: 1.35,
  tags: ["goblin-engineering", "equipment-incidents", "skill-check", "critical-failure", "equipment", "pick-a-lock", "thieves-tools", "broken-tools", "narrative", "no-mechanical-effect"],
  filters: { skillTypes: ["thievery", "crafting"], actionSlugs: ["pick-a-lock"] },
  conditions: null,
  effect: null,
  metadata: { collection: "equipment-incidents", contentBatch: 1, resolution: "manual" }
});

test("Goblin Engineering Broken Pick card matches a PF2e Pick a Lock critical failure", () => {
  const card = normalizeCardDefinition(BROKEN_PICK_REQUESTS_PROMOTION);
  const report = createPf2eSelectionContext({
    roll: { degreeOfSuccess: 0, options: { type: "skill-check", identifier: "thievery" } },
    rollOptions: ["check:statistic:thievery", "action:pick-a-lock"]
  });
  assert.deepEqual(report.context.actionSlugs, ["pick-a-lock"]);
  const match = matchCard(card, report.context);
  assert.equal(match.eligible, true);
  assert.equal(match.rejectedBy.includes("actionSlugs"), false);
});
