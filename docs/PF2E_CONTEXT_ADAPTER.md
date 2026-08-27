# PF2e Context Adapter

The PF2e Context Adapter is a headless translation boundary. It accepts PF2e/Foundry objects explicitly supplied by a caller and returns the neutral context consumed by Critical Forge card matching.

Adapter version `1.5.0` supports weapon attacks, spell attacks, saving throws, and critical skill checks. The adapter itself does not register hooks, choose cards, render HTML, or apply effects. The separate automation service supplies newly created PF2e messages to it.

## API

```js
const api = game.modules.get("pf2e-critical-forge")?.api;

const report = api.cards.adapters.pf2e.createContext({
  message,
  roll,
  item,
  strike,
  sourceActor,
  targetActor,
  sourceToken,
  targetToken
});
```

Equivalent generic entry point:

```js
const report = api.cards.createContext(input, { system: "pf2e" });
```

## Result

A skill-check report can expose the following selector data:

```js
{
  valid: true,
  context: {
    category: "skillCheckCriticalFailure",
    damageTypes: [],
    weaponGroups: [],
    attackTraits: [],
    saveTypes: [],
    skillTypes: ["crafting"],
    actionSlugs: ["repair"],
    itemTypes: ["equipment"],
    itemTraits: ["repair-kit"],
    spellTraditions: [],
    spellTraits: [],
    sourceTraits: ["human", "humanoid"],
    targetTraits: [],
    requiredTags: [],
    excludedTags: []
  },
  metadata: {
    adapter: "pf2e",
    adapterVersion: "1.5.0",
    degreeOfSuccess: {
      index: 0,
      key: "criticalFailure",
      slug: "critical-failure"
    },
    roll: {
      family: "skillCheck",
      identifier: "crafting",
      action: "repair",
      dieResult: 1,
      isNatural20: false,
      isNatural1: true
    },
    skill: {
      type: "crafting",
      statistic: "crafting",
      isLore: false,
      action: "repair",
      dc: 22,
      item: {}
    },
    item: {
      types: ["equipment"],
      traits: ["repair-kit"]
    },
    rollOptions: [],
    provenance: {}
  },
  snapshot: {
    schemaVersion: 1,
    system: "pf2e",
    provider: "core-pf2e",
    providerVersion: "1.2.0",
    roll: {
      category: "skillCheckCriticalFailure",
      family: "skillCheck",
      skillType: "crafting",
      dc: 22
    },
    participants: {},
    roles: {},
    battlefield: {},
    selection: {}
  },
  diagnostics: [],
  errors: [],
  warnings: [],
  information: []
}
```

Only `context` is consumed by filter matching. `metadata`, `snapshot`, and diagnostics are used for inspection, logs, chat presentation, condition evaluation, and debugging. The snapshot is deeply frozen and contains no Foundry documents.

## Category mapping

```text
attack + critical success       → criticalHit
attack + critical failure       → criticalFumble
spell attack + critical success → spellCriticalHit
spell attack + critical failure → spellCriticalFumble
save + critical success         → savingThrowCriticalSuccess
save + critical failure         → savingThrowCriticalFailure
skill + critical success        → skillCheckCriticalSuccess
skill + critical failure        → skillCheckCriticalFailure
```

Ordinary success and failure intentionally produce no card category.

## Skill recognition

Critical Forge recognizes the 16 core PF2e skills plus Lore statistics:

`acrobatics`, `arcana`, `athletics`, `crafting`, `deception`, `diplomacy`, `intimidation`, `medicine`, `nature`, `occultism`, `performance`, `religion`, `society`, `stealth`, `survival`, and `thievery`.

Lore statistics are accepted as `lore` or normalized slugs ending in `-lore`. Perception is deliberately **not** a skill-check category, and neither are attack, class DC, spell, or saving-throw statistics.

## Input precedence

Explicit fields supplied by the caller are combined with discovered PF2e data. The adapter can read:

- degree of success and natural d20 value from explicit values, a CheckRoll, or PF2e chat flags;
- roll family from message context, roll identifiers, actions, statistics, and roll options;
- damage types from weapon data, spell data, selected versatile/modular damage, NPC melee damage rolls, damage-message flags, or roll options;
- weapon groups and native attack traits from the item, strike, or roll options;
- synthetic `melee`, `ranged`, and `spell` attack traits;
- saving-throw type (`fortitude`, `reflex`, or `will`);
- skill type, action/activity slug, skill DC, connected item identity, item type, and item traits for skill checks;
- spell traditions, spell traits, and spell rank when a spell item/context is available;
- source and target traits from Actors or roll options;
- actor identity, level, size, token references, item identity, range mode, and alternative usage;
- current/max/temporary Hit Points, HP ratio, selected common conditions, token position and disposition, scene/combat references, and provenance for the runtime snapshot;
- automatic Party/Opposition melee-threat evidence from ready Strikes, occupied-space reach, relative perception, elevation, and wall collision.

A selected versatile or modular damage type replaces the weapon's base damage type for the primary attack context.

## Skill selector fields

The neutral selector context adds five optional skill/item fields:

```js
{
  skillTypes: ["crafting"],
  actionSlugs: ["repair"],
  itemTypes: ["equipment"],
  itemTraits: ["repair-kit"],
  // card filters may also declare excludedItemTraits
}
```

These arrays normalize like the established attack/save fields, so older packs that omit them remain valid.

## Source and target semantics

For weapon and spell attacks, the attack origin is the source and the attacked creature is the target. For saving throws, the rolling creature is the source; the originating Actor/effect is the target when PF2e records it.

For skill checks, the rolling Actor is the source. A target is populated only when PF2e or the caller supplies one. Many activities such as Repair or Craft have no opposing Actor, so skill cards must not assume that a target always exists.

## Diagnostic codes

- `PF2E_CONTEXT_INPUT_INVALID`
- `PF2E_CONTEXT_CATEGORY_UNRESOLVED`
- `PF2E_CONTEXT_OUTCOME_NOT_CRITICAL`
- `PF2E_CONTEXT_ITEM_UNRESOLVED`
- `PF2E_CONTEXT_SOURCE_UNRESOLVED`
- `PF2E_CONTEXT_TARGET_UNRESOLVED`
- `PF2E_CONTEXT_DAMAGE_TYPES_EMPTY`
- `PF2E_CONTEXT_SAVE_TYPE_UNRESOLVED`
- `PF2E_CONTEXT_SKILL_TYPE_UNRESOLVED`
- `PF2E_CONTEXT_SPELL_UNRESOLVED`

Missing optional data is informational unless explicitly noted. Only errors make `report.valid` false. A skill category whose specific skill cannot be resolved produces a warning so diagnostics can expose an incomplete context without crashing selection.

## Selection pipeline

```js
const adapted = api.cards.adapters.pf2e.createContext({
  message,
  sourceActor,
  targetActor
});

if (adapted.valid) {
  const result = api.cards.select(adapted.context, {
    excludeCardIds: recentlyUsed,
    random: Math.random,
    snapshot: adapted.snapshot
  });
}
```

The adapter and selector remain separate so callers can inspect, cache, or reject a context before selection. Runtime snapshots and provider registration are documented in [`CONTEXT_ENGINE.md`](CONTEXT_ENGINE.md). Battlefield evaluation is documented in [`BATTLEFIELD_THREATS.md`](BATTLEFIELD_THREATS.md).

## Natural d20 metadata

The adapter stores the unmodified d20 result independently from the final degree of success:

```js
report.metadata.roll = {
  dieResult: 20,
  isNatural20: true,
  isNatural1: false
};
```

Trigger policies use both values. Natural scope never treats a natural 20/1 as sufficient unless the final degree is also the matching critical result.
