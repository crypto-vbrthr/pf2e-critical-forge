import {
  CARD_PACK_SCHEMA_VERSION,
  CARD_SCHEMA_VERSION,
  EFFECT_SCHEMA_VERSION
} from "../../constants.js";
import { deepClone, deepFreeze, normalizeActionSlugArray, normalizeString, normalizeStringArray } from "../utils.js";
import { normalizeConditionTree } from "../conditions/condition-normalizer.js";
import { createPackDeckIndex, normalizeCardDeckType } from "../decks/card-deck.js";

const FILTER_KEYS = Object.freeze([
  "damageTypes",
  "weaponGroups",
  "attackTraits",
  "excludedAttackTraits",
  "saveTypes",
  "skillTypes",
  "actionSlugs",
  "itemTypes",
  "itemTraits",
  "excludedItemTraits",
  "spellTraditions",
  "spellTraits",
  "sourceTraits",
  "targetTraits",
  "excludedSourceTraits",
  "excludedTargetTraits"
]);

export function normalizeCardDefinition(card, { packId = null, deckType = null } = {}) {
  if (!card || typeof card !== "object" || Array.isArray(card)) {
    throw new TypeError("Critical card definition must be an object.");
  }

  const normalizedFilters = {};
  for (const key of FILTER_KEYS) {
    normalizedFilters[key] = key === "actionSlugs"
      ? normalizeActionSlugArray(card.filters?.[key] ?? [])
      : normalizeStringArray(card.filters?.[key] ?? []);
  }

  const normalizedEffect = normalizeEffectTemplate(card.effect);
  const normalized = {
    schemaVersion: Number(card.schemaVersion ?? CARD_SCHEMA_VERSION),
    id: normalizeString(card.id),
    packId: normalizeString(packId ?? card.packId),
    category: normalizeString(card.category),
    deckType: normalizeCardDeckType(deckType ?? card.deckType, "default"),
    tone: normalizeString(card.tone, "neutral"),
    impact: normalizeString(card.impact, normalizedEffect ? "moderate" : "narrative"),
    titleKey: normalizeString(card.titleKey),
    descriptionKey: normalizeString(card.descriptionKey),
    fallbackTitle: normalizeString(card.fallbackTitle) || null,
    fallbackDescription: normalizeString(card.fallbackDescription) || null,
    weight: Number(card.weight ?? 1),
    tags: normalizeStringArray(card.tags ?? []),
    filters: normalizedFilters,
    conditions: normalizeConditionTree(card.conditions),
    effect: normalizedEffect,
    metadata: deepClone(card.metadata ?? {})
  };

  return deepFreeze(normalized);
}

export function normalizePackDefinition(pack) {
  if (!pack || typeof pack !== "object" || Array.isArray(pack)) {
    throw new TypeError("Critical card pack must be an object.");
  }

  const id = normalizeString(pack.id);
  const cards = collectPackCards(pack, id);
  const decks = createPackDeckIndex(cards);

  return deepFreeze({
    schemaVersion: Number(pack.schemaVersion ?? CARD_PACK_SCHEMA_VERSION),
    id,
    titleKey: normalizeString(pack.titleKey),
    descriptionKey: normalizeString(pack.descriptionKey),
    fallbackTitle: normalizeString(pack.fallbackTitle) || null,
    fallbackDescription: normalizeString(pack.fallbackDescription) || null,
    version: normalizeString(pack.version, "1.0.0"),
    sourceModule: normalizeString(pack.sourceModule),
    priority: Number(pack.priority ?? 0),
    enabled: pack.enabled !== false,
    metadata: deepClone(pack.metadata ?? {}),
    decks,
    cards
  });
}

function collectPackCards(pack, packId) {
  const cards = [];
  if (Array.isArray(pack.cards)) {
    cards.push(...pack.cards.map((card) => normalizeCardDefinition(card, { packId })));
  }

  if (pack.decks && typeof pack.decks === "object" && !Array.isArray(pack.decks)) {
    for (const [deckType, deck] of Object.entries(pack.decks)) {
      const deckCards = Array.isArray(deck) ? deck : Array.isArray(deck?.cards) ? deck.cards : null;
      if (!deckCards) continue;
      cards.push(...deckCards.map((card) => normalizeCardDefinition(card, { packId, deckType })));
    }
  }

  return cards;
}

function normalizeEffectTemplate(effect) {
  if (effect == null) return null;
  if (typeof effect !== "object" || Array.isArray(effect)) {
    throw new TypeError("Card effect must be an object or null.");
  }

  const definition = deepClone(effect.definition ?? {});
  definition.schemaVersion = Number(definition.schemaVersion ?? EFFECT_SCHEMA_VERSION);
  definition.id = normalizeString(definition.id) || null;
  delete definition.name;

  return {
    target: normalizeString(effect.target, "target"),
    nameKey: normalizeString(effect.nameKey),
    fallbackName: normalizeString(effect.fallbackName) || null,
    definition
  };
}

export const CARD_FILTER_KEYS = FILTER_KEYS;
