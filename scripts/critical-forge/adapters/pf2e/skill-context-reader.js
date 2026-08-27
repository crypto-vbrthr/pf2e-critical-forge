import {
  documentIdentity,
  extractActionRollOptionSlugs,
  extractRollOptionValues,
  firstDefined,
  getPath,
  normalizeSlug,
  uniqueActionSlugs,
  uniqueSlugs
} from "./context-utils.js";

export const PF2E_SKILL_SLUGS = Object.freeze([
  "acrobatics",
  "arcana",
  "athletics",
  "crafting",
  "deception",
  "diplomacy",
  "intimidation",
  "medicine",
  "nature",
  "occultism",
  "performance",
  "religion",
  "society",
  "stealth",
  "survival",
  "thievery"
]);

const SKILL_SET = new Set(PF2E_SKILL_SLUGS);
const NON_SKILL_STATISTICS = new Set([
  "attack",
  "class",
  "class-dc",
  "fortitude",
  "perception",
  "reflex",
  "spell",
  "spell-attack",
  "will"
]);

export function readSkillContext(input = {}, rollResult = {}, rollOptions = [], item = null) {
  const contextFlag = rollResult.contextFlag ?? getPath(input, "message.flags.pf2e.context") ?? {};
  const statisticCandidates = uniqueSlugs(
    input.skillTypes,
    input.skillType,
    input.skill,
    input.statistic,
    rollResult.identifier,
    contextFlag.statistic,
    contextFlag.identifier,
    extractRollOptionValues(rollOptions, "check:statistic"),
    extractRollOptionValues(rollOptions, "skill")
  );
  const skillTypes = statisticCandidates.filter(isSkillStatistic);

  const actionSlugs = uniqueActionSlugs(
    input.actionSlugs,
    input.actionSlug,
    input.action,
    rollResult.action,
    contextFlag.action,
    contextFlag.slug,
    extractActionRollOptionSlugs(rollOptions)
  );

  const itemTraits = uniqueSlugs(
    input.itemTraits,
    getPath(item, "system.traits.value"),
    getPath(item, "system.traits.otherTags"),
    extractRollOptionValues(rollOptions, "item:trait")
  );
  const itemTypes = uniqueSlugs(
    input.itemTypes,
    item?.type,
    extractRollOptionValues(rollOptions, "item:type")
  );
  const identity = documentIdentity(item);
  const primarySkill = skillTypes[0] ?? null;

  return {
    skillTypes,
    actionSlugs,
    itemTypes,
    itemTraits,
    metadata: {
      type: primarySkill,
      statistic: primarySkill,
      isLore: Boolean(primarySkill && isLoreStatistic(primarySkill)),
      action: actionSlugs[0] ?? null,
      dc: finiteNumber(firstDefined(
        input.skillDC,
        input.dc,
        getPath(input, "message.flags.pf2e.context.dc.value"),
        getPath(input, "message.flags.pf2e.context.dc")
      )),
      item: identity
        ? {
            ...identity,
            traits: itemTraits
          }
        : null
    }
  };
}

export function isSkillStatistic(value) {
  const slug = normalizeSlug(value);
  if (!slug || NON_SKILL_STATISTICS.has(slug)) return false;
  return SKILL_SET.has(slug) || isLoreStatistic(slug);
}

export function isLoreStatistic(value) {
  const slug = normalizeSlug(value);
  return slug === "lore" || slug.endsWith("-lore") || slug.endsWith(" lore");
}

function finiteNumber(value) {
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}
