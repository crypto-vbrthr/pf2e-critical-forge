# Critical Forge Multi-Deck Packs

Critical Forge supports optional per-pack card pools for attacks, skill checks, and the three PF2e saving throws while preserving the historical single-list pack format.

## Deck types

Critical Forge defines six stable deck types:

| Deck | Purpose |
|---|---|
| `default` | legacy and universal per-pack fallback |
| `attack` | weapon and spell attack critical hits/fumbles |
| `skill` | skill-check critical successes/failures |
| `fortitude` | Fortitude critical successes/failures |
| `reflex` | Reflex critical successes/failures |
| `will` | Will critical successes/failures |

`default` is not a global emergency pool. It is resolved independently inside each pack.

## Requested deck

The neutral selection context determines the requested deck:

- `criticalHit`, `criticalFumble`, `spellCriticalHit`, and `spellCriticalFumble` request `attack`;
- `skillCheckCriticalSuccess` and `skillCheckCriticalFailure` request `skill`;
- saving-throw categories with exactly one recognized save type request `fortitude`, `reflex`, or `will`;
- an unknown, absent, or ambiguous save type requests `default`.

The public helper is:

```js
api.cards.decks.requested(context);
```

## Per-pack resolution

For every enabled pack:

1. Use the requested specialized deck when it contains cards.
2. Otherwise use that pack's populated `default` deck.
3. Otherwise let the pack contribute no cards.

Only cards in the active deck continue to category, filter, condition, exclusion, profile, and weight evaluation. This keeps specialized decks isolated while allowing unrelated legacy packs to remain in the same global candidate pool.

## Legacy format

This remains valid:

```js
{
  schemaVersion: 1,
  id: "legacy-pack",
  cards: [cardA, cardB]
}
```

Every card without `deckType` normalizes to `default`. No world setting, source JSON, or extension object is rewritten, and no migration runs.

## Specialized authoring format

A pack may use arrays or objects containing a `cards` array:

```js
{
  schemaVersion: 1,
  id: "specialized-expansion",
  decks: {
    attack: [attackHit, attackFumble],
    skill: [skillSuccess, skillFailure],
    fortitude: { cards: [fortitudeSuccess, fortitudeFailure] },
    reflex: [reflexSuccess, reflexFailure],
    will: { cards: [willSuccess, willFailure] }
  }
}
```

A pack may also combine a root `cards` fallback with specialized `decks`.

Normalization produces:

```js
{
  cards: [/* flat immutable cards with deckType */],
  decks: {
    default: { type: "default", cardIds: [] },
    attack: { type: "attack", cardIds: [/* ids */] },
    skill: { type: "skill", cardIds: [/* ids */] },
    fortitude: { type: "fortitude", cardIds: [/* ids */] },
    reflex: { type: "reflex", cardIds: [/* ids */] },
    will: { type: "will", cardIds: [/* ids */] }
  }
}
```

The normalized index is derived data. Pack authors should treat explicit card `deckType` values or the nested authoring input as the source of truth.

## Category compatibility

- `attack` accepts attack and spell-attack categories.
- `skill` accepts skill-check critical success/failure categories.
- `fortitude`, `reflex`, and `will` accept saving-throw critical success/failure categories.
- `default` accepts all eight categories.

Invalid combinations fail pack/card validation. In the Card Pack Editor, moving a card between incompatible decks corrects the category to a valid default before saving.

## Card Pack Editor

The editor exposes six fixed tabs with independent card counts and filtered card lists. New cards are created in the active tab. Card duplication, pack duplication, persistence, import, export, and Effect Forge handoff preserve `deckType`.

Legacy packs open in `Standard` and can remain there indefinitely.

## Diagnostics

The selection phase records:

- `requestedDeckType` for the roll;
- `activeDeckType` for the card's pack;
- `deckType` assigned to each card.

Cards outside their pack's active deck are rejected with `deckType`, making fallback and isolation visible in Diagnostics 2.0 and exported reports.

## Public API

```js
api.cards.capabilities.multiDeckPacks;        // true
api.cards.capabilities.skillCheckCriticals;  // true
api.cards.deckTypes;
api.cards.decks.types;
api.cards.decks.specializedTypes;
api.cards.decks.requested(context);
api.cards.decks.resolvePack(packOrId, "skill");
api.cards.decks.listPackTypes(packOrId, { populatedOnly: true });
api.cards.decks.supportsCategory("skillCheckCriticalFailure", "skill");
```

The public API is `0.9.7`. Skill-check support is additive; existing pack and card schemas remain unchanged.

## Compatibility contract

- Critical Card schema remains `1`.
- Critical Card Pack schema remains `1`.
- Effect Definition schema remains `2`.
- Existing registration methods and extension controllers are unchanged.
- Existing cards and packs require no migration.
- An extension that requires skill-check categories should capability-check `api.cards.capabilities.skillCheckCriticals` and request Critical Forge API `>=0.9.7`.
