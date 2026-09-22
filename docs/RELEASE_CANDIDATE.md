# Release Candidate 1.0.1-rc.6.2

This candidate keeps the critical skill-check infrastructure intact and adds PF2e Effect Power metadata without changing stored schema versions. The objective is to verify effect level / spell rank round-tripping, native PF2e Item output, editor behavior, skill recognition, extension compatibility, and regressions before a stable release.

## Compatibility target

- Foundry VTT: 14
- Pathfinder Second Edition system: 8.1.2 or newer
- Node.js for development tests: 20 or newer
- Public API: 0.9.8
- PF2e Context Adapter: 1.5.0
- Built-in PF2e Context Provider: 1.2.0
- Effect Definition schema: 2
- Critical Card schema: 1
- Critical Card Pack schema: 1
- Context Snapshot schema: 1

## Candidate scope

- all existing Effect Engine and Effect Forge functionality;
- Effect Power authoring for non-spell effect levels and spell ranks;
- native PF2e `system.level.value` / `system.fromSpell` round-tripping;
- 96 localized core cards without content migration;
- critical weapon and spell attacks;
- critical saving throws;
- `skillCheckCriticalSuccess` and `skillCheckCriticalFailure`;
- dedicated `skill` deck alongside `default`, `attack`, `fortitude`, `reflex`, and `will`;
- recognition of the 16 core PF2e skills and Lore, explicitly excluding Perception;
- skill, action/activity, DC, and connected item context when PF2e provides it;
- `skillTypes`, `actionSlugs`, `itemTypes`, `itemTraits`, and `excludedItemTraits` card filters;
- skill support in Card Pack Editor, condition fields/test snapshot, diagnostics, and result prompts;
- independent behavior/trigger settings for skill critical success and failure, both disabled by default;
- extension capability `cards.skillCheckCriticals` for skill-aware companion modules.

No Effect Definition, Critical Card, Card Pack, or Context Snapshot schema migration is introduced by this candidate. Effect Power is an additive optional field within Effect Definition schema `2`; omitted values remain level-1 non-spell effects.

## Automated gate

Run from the module root:

```bash
npm run release:check
```

The command runs the complete Node suite and verifies synchronized version metadata, manifest paths, Foundry/PF2e compatibility, localization parity, archive hygiene, JavaScript syntax, README/changelog version references, and API/schema metadata.

## Manual candidate matrix

| Area | Candidate check |
|---|---|
| Startup | Install the exact candidate ZIP in a clean Foundry 14 PF2e world and confirm a clean console startup. |
| Regression | Confirm attack, spell-attack, Fortitude, Reflex, and Will critical workflows behave as before. |
| Effect Power | Create a non-spell level-12 effect and a rank-6 spell effect; verify the generated PF2e Items show the correct level/rank semantics and survive reopen/update. |
| Deck editor | Verify six tabs: Standard, Attack, Skill, Fortitude, Reflex, and Will, with isolated counts and category compatibility. |
| Skill settings | Confirm skill critical-success and critical-failure behavior settings default to disabled, then test prompt and automatic modes. |
| Skill recognition | Roll critical results with Acrobatics/Crafting/Medicine/Thievery and at least one Lore statistic; confirm the category and skill slug. |
| Perception exclusion | Roll a critical Perception check and confirm it is not processed as a skill critical. |
| Action metadata | Use an activity such as Repair or Treat Wounds and confirm the action slug is exposed when PF2e supplies it. |
| Item metadata | Use a skill check with a connected tool/item and confirm item type/traits appear in diagnostics when available. |
| Skill filters | Create a test card filtered by skill, action, item type, and item trait; verify matching and rejection reasons. |
| Skill conditions | Add a `roll.skillType` condition, test it in the Card Editor simulator, save/reopen the pack, and verify persistence. |
| Source/target | Confirm the rolling Actor is source; verify target may legitimately be absent for Craft/Repair-style checks. |
| Natural results | Confirm natural 20/1 modes require both the natural die and the matching final critical degree for skill checks too. |
| Diagnostics | Diagnose a skill critical and confirm skill, action, item, requested `skill` deck, snapshot, and candidate evidence. |
| Extension contract | Register a temporary extension requiring `cards.skillCheckCriticals` and API `>=0.9.7`; confirm compatibility passes. |
| Legacy packs | Confirm historical root-`cards` packs still normalize to `default` and require no migration. |
| Localization | Exercise skill settings/editor/diagnostics once in German and once in English; confirm no raw localization keys appear. |
| Permissions | Confirm diagnostics, Card Pack Editor, redraw, and effect application remain GM-controlled. |
| Multiple GMs | With two active GMs, confirm only the primary active GM processes automatic critical rolls. |

## Known limitations

- Critical effects are never applied automatically. Automatic mode only draws/publishes a card; a GM still confirms mechanical application.
- Skill context depends on the metadata provided by PF2e and the originating roll. Third-party roll producers may omit action or item information.
- A skill check does not necessarily have an opposing Actor. Skill-card mechanics must tolerate a missing target.
- Activities without a roll, such as Raise a Shield, do not become Critical Forge skill triggers merely because they use equipment.
- Perception is deliberately outside the skill-check category.
- External packs remain owned and configured by their providing module.

## Candidate policy

Allowed changes during this RC phase:

- bug fixes;
- PF2e metadata compatibility corrections;
- localization or documentation repairs;
- tests reproducing candidate defects;
- narrowly scoped defensive checks that preserve the public contract.

Deferred until after this candidate is verified:

- new Effect Engine component types;
- additional critical roll families beyond recognized skills;
- schema-breaking card/filter changes;
- core skill-card content. Skill cards are expected to arrive through optional companion modules such as Goblin Engineering.
