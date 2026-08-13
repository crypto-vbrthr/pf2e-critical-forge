import { compileEffectDefinition } from "./compiler/effect-compiler.js";

function resolveActor(target) {
  if (!target) return null;
  if (target.documentName === "Actor") return target;
  if (target.actor?.documentName === "Actor") return target.actor;
  if (target.document?.actor?.documentName === "Actor") return target.document.actor;
  return null;
}

function resolveTokenDocument(target, actor) {
  if (target?.documentName === "Token") return target;
  if (target?.document?.documentName === "Token") return target.document;
  if (target?.token?.documentName === "Token") return target.token;
  if (actor?.token?.documentName === "Token") return actor.token;
  const active = actor?.getActiveTokens?.(true, true)?.[0];
  if (active?.document?.documentName === "Token") return active.document;
  if (active?.documentName === "Token") return active;
  return null;
}

async function ensureTokenDocument(target, actor) {
  const existing = resolveTokenDocument(target, actor);
  if (existing) return existing;
  if (typeof actor?.getTokenDocument === "function") {
    try {
      return await actor.getTokenDocument();
    } catch (_error) {
      return null;
    }
  }
  return null;
}

function damageRollClass() {
  const direct = [
    globalThis.game?.pf2e?.DamageRoll,
    globalThis.CONFIG?.Dice?.DamageRoll
  ].find((candidate) => typeof candidate === "function");
  if (direct) return direct;

  const registered = Array.isArray(globalThis.CONFIG?.Dice?.rolls)
    ? globalThis.CONFIG.Dice.rolls
    : [];
  return registered.find((candidate) => candidate?.name === "DamageRoll") ?? null;
}

function damageFormula(component) {
  return `(${component.formula})[${component.damageType}]`;
}

async function evaluateDamageRoll(component) {
  const DamageRoll = damageRollClass();
  if (!DamageRoll) {
    throw new Error("PF2e DamageRoll is unavailable. Instant damage requires the PF2e damage-roll implementation.");
  }

  const roll = new DamageRoll(damageFormula(component));
  if (typeof roll.evaluate === "function") {
    const evaluated = await roll.evaluate();
    return evaluated ?? roll;
  }
  if (typeof roll.roll === "function") {
    const evaluated = await roll.roll();
    return evaluated ?? roll;
  }
  throw new Error("PF2e DamageRoll cannot be evaluated in this environment.");
}

function normalizeRollOptions(options) {
  if (options instanceof Set) return new Set(options);
  if (Array.isArray(options)) return new Set(options.map((entry) => String(entry)));
  return new Set();
}

async function executeDamage(component, target, actor, options = {}) {
  if (typeof actor?.applyDamage !== "function") {
    throw new Error(`Actor ${actor?.name ?? actor?.uuid ?? "<unknown>"} does not support PF2e damage application.`);
  }

  const token = await ensureTokenDocument(target, actor);
  if (!token) {
    throw new Error(`No TokenDocument can be resolved for ${actor?.name ?? actor?.uuid ?? "the target"}.`);
  }

  const roll = await evaluateDamageRoll(component);
  const breakdown = [
    options.label ?? `${component.formula} ${component.damageType}`
  ];

  const application = await actor.applyDamage({
    damage: roll,
    token,
    item: options.item ?? null,
    skipIWR: options.skipIWR === true,
    rollOptions: normalizeRollOptions(options.rollOptions),
    shieldBlockRequest: options.shieldBlockRequest === true,
    breakdown,
    outcome: options.outcome ?? null,
    notes: Array.isArray(options.notes) ? options.notes : [],
    final: options.final === true
  });

  return Object.freeze({
    kind: "damage",
    actorUuid: actor.uuid ?? null,
    tokenUuid: token.uuid ?? null,
    componentIndex: component.componentIndex ?? null,
    formula: component.formula,
    damageType: component.damageType,
    roll,
    total: Number(roll.total ?? 0),
    application
  });
}

export async function executeInstantComponents(definition, targets, options = {}) {
  const compiled = options.compiled ?? await compileEffectDefinition(definition, options.context ?? {});
  const instant = Array.isArray(compiled.instantComponents)
    ? compiled.instantComponents
    : compiled.components.filter((component) => component.execution === "instant");

  if (instant.length === 0) return [];

  const list = Array.isArray(targets) ? targets : [targets];
  const resolvedTargets = [];
  const seen = new Set();
  for (const target of list) {
    const actor = resolveActor(target);
    if (!actor) continue;
    const key = actor.uuid ?? actor.id ?? actor;
    if (seen.has(key)) continue;
    seen.add(key);
    resolvedTargets.push({ target, actor });
  }

  if (resolvedTargets.length === 0) {
    throw new Error("No valid Actor targets were supplied.");
  }

  const results = [];
  for (const { target, actor } of resolvedTargets) {
    for (const component of instant) {
      if (component.kind === "damage") {
        results.push(await executeDamage(component, target, actor, options));
      }
    }
  }

  return Object.freeze(results);
}
