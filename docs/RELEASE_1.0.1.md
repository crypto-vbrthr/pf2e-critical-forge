# PF2E Critical Forge 1.0.1

Version `1.0.1` is the stable promotion of the verified `1.0.1-rc.6.2` release-candidate line.

## Highlights

- **Effect Power:** author PF2e non-spell effect levels and spell ranks directly in Effect Forge and the Embedded Effect Editor. Generated PF2e Effect Items preserve native `system.level.value` and `system.fromSpell`.
- **Critical skill checks:** dedicated critical-success and critical-failure categories, a `skill` deck, PF2e skill/action/item context, filters, diagnostics, and independent opt-in trigger behavior.
- **Instant effects:** one-shot typed damage and immediate-death components can execute without creating persistent Effect Items.
- **Embedded Effect Editor:** a reusable public UI surface for Forge Suite companion modules and third-party integrations.
- **Compatibility fixes:** current PF2e skill-action roll options and equivalent action slugs normalize consistently.

## Compatibility

- Foundry VTT 14
- Pathfinder Second Edition 8.1.2 or newer
- Public API `0.9.8`
- Effect Definition schema `2`
- Critical Card schema `1`
- Critical Card Pack schema `1`
- Context Snapshot schema `1`

## Migration

No data migration is required. Existing schema-2 Effect Definitions without Effect Power metadata remain valid and compile as level-1 non-spell effects.

## Known limitations

- Critical effects are never applied automatically; automatic mode draws and publishes a card, while mechanical application still requires GM confirmation.
- Skill context depends on metadata supplied by PF2e and the originating roll. Third-party roll producers may omit action or item information.
- Skill checks may legitimately have no opposing Actor, and Perception remains outside the Critical Forge skill-check category.
- External card packs remain owned and configured by the modules that provide them.
