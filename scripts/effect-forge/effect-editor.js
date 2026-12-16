import { attackFilterFields, attackFilterFromForm, attackFilterSummary, syncAttackFilter } from "../effect-engine/attack-damage-filter.js";
import { MODULE_ID } from "../constants.js";
import {
  initializeConditionCatalog,
  isValuedCondition
} from "../effect-engine/catalogs/condition-catalog.js";
import { getDamageTypeGroups } from "../effect-engine/catalogs/damage-type-catalog.js";
import { getResistanceTypeGroups } from "../effect-engine/catalogs/resistance-type-catalog.js";
import { getWeaknessTypeGroups } from "../effect-engine/catalogs/weakness-type-catalog.js";
import { getImmunityTypeGroups } from "../effect-engine/catalogs/immunity-type-catalog.js";
import { getBaseSpeedTypeGroups, getMovementTypeGroups } from "../effect-engine/catalogs/movement-type-catalog.js";
import {
  attachComponentUiState,
  createEditorSnapshot,
  duplicateComponent,
  moveComponent,
  stripComponentUiState,
  toggleComponentCollapsed
} from "./gui-state.js";
import { effectDescriptionToPlainText } from "./effect-transfer.js";

export const EFFECT_EDITOR_TEMPLATE = `modules/${MODULE_ID}/templates/effect-forge/effect-editor.hbs`;

function normalizeEditorLayout(layout) {
  return layout === "compact" ? "compact" : "full";
}

function clone(value) {
  return foundry.utils.deepClone(value);
}

function randomEffectId() {
  return `pf2e-critical-forge.custom.${foundry.utils.randomID()}`;
}

function escapeHtml(value) {
  const fn = foundry.utils.escapeHTML;
  if (typeof fn === "function") return fn(value);
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

export function createInitialEffectEditorState({ example = false } = {}) {
  return {
    effectId: example ? "example.shaken-nerves" : randomEffectId(),
    effectName: example
      ? game.i18n.localize("PF2E_CRITICAL_FORGE.Examples.ShakenNerves.Name")
      : "",
    description: example
      ? game.i18n.localize("PF2E_CRITICAL_FORGE.Examples.ShakenNerves.PlainDescription")
      : "",
    img: example ? "icons/svg/terror.svg" : "icons/svg/aura.svg",
    powerType: "effect",
    powerValue: 1,
    durationValue: example ? 2 : 1,
    durationUnit: "rounds",
    durationExpiry: "turn-end",
    components: (example
      ? [
          { type: "condition", slug: "frightened", value: 2 },
          { type: "modifier", selector: "will", value: -1, modifierType: "circumstance" }
        ]
      : []).map((component) => attachComponentUiState(component))
  };
}


function formDataForEditor(element) {
  if (element instanceof HTMLFormElement) return new FormData(element);
  if (!(element instanceof HTMLElement)) return new FormData();

  const data = new FormData();
  for (const field of element.querySelectorAll("input[name], select[name], textarea[name]")) {
    if (field.disabled) continue;
    const name = String(field.name ?? "");
    if (!name) continue;

    const tag = String(field.tagName ?? "").toLowerCase();
    const type = String(field.type ?? "").toLowerCase();
    if ((type === "checkbox" || type === "radio") && !field.checked) continue;

    if (tag === "select" && field.multiple) {
      for (const option of field.selectedOptions ?? []) data.append(name, String(option.value ?? ""));
      continue;
    }

    data.append(name, String(field.value ?? ""));
  }
  return data;
}
export class EffectEditorSession {
  constructor(definition = null, options = {}) {
    this.state = createInitialEffectEditorState({ example: options.example === true });
    this.application = {};
    this.metadata = {};
    this.unmanagedRules = clone(options.unmanagedRules ?? []);
    this.cleanSnapshot = "";
    this.dirty = false;

    if (definition) {
      this.loadDefinition(definition, options);
    } else {
      this.markClean();
    }
  }

  loadDefinition(definition, {
    fallbackName = "",
    fallbackImage = "icons/svg/aura.svg",
    unmanagedRules = this.unmanagedRules
  } = {}) {
    this.application = clone(definition?.application ?? {});
    this.metadata = clone(definition?.metadata ?? {});
    this.unmanagedRules = clone(unmanagedRules ?? []);
    this.state = {
      effectId: definition?.id ?? randomEffectId(),
      effectName: definition?.name ?? fallbackName,
      description: effectDescriptionToPlainText(definition?.description ?? ""),
      img: definition?.img ?? fallbackImage,
      powerType: definition?.power?.type === "spell" ? "spell" : "effect",
      powerValue: Number.isInteger(definition?.power?.value) ? definition.power.value : 1,
      durationValue: definition?.duration?.unit === "unlimited"
        ? 1
        : (definition?.duration?.value ?? 1),
      durationUnit: definition?.duration?.unit ?? "unlimited",
      durationExpiry: definition?.duration?.expiry ?? "turn-end",
      components: clone(definition?.components ?? [])
        .map((component) => attachComponentUiState(component))
    };
    this.markClean();
    return this;
  }

  reset(options = {}) {
    this.state = createInitialEffectEditorState(options);
    this.application = {};
    this.metadata = {};
    this.unmanagedRules = [];
    this.markClean();
    return this;
  }

  snapshot() {
    return createEditorSnapshot({
      state: this.state,
      unmanagedRules: this.unmanagedRules
    });
  }

  markClean() {
    this.cleanSnapshot = this.snapshot();
    this.dirty = false;
  }

  markDirty() {
    this.dirty = true;
  }

  refreshDirty() {
    this.dirty = this.snapshot() !== this.cleanSnapshot;
    return this.dirty;
  }

  syncFromForm(form, { api = game.modules.get(MODULE_ID)?.api } = {}) {
    if (!(form instanceof HTMLElement)) return this.state;
    if (!api) throw new Error("Effect Engine API is unavailable.");

    const data = formDataForEditor(form);
    this.state.effectId = String(data.get("effectId") ?? "").trim();
    this.state.effectName = String(data.get("effectName") ?? "");
    this.state.description = String(data.get("description") ?? "").slice(0, 1000);
    this.state.img = String(data.get("img") ?? "icons/svg/aura.svg");
    this.state.powerType = String(data.get("powerType") ?? "effect") === "spell" ? "spell" : "effect";
    this.state.powerValue = Number(data.get("powerValue") ?? 1);

    const unlimited = data.get("unlimitedDuration") === "on";
    this.state.durationValue = Number(data.get("durationValue") ?? 0);
    this.state.durationUnit = unlimited
      ? "unlimited"
      : String(data.get("durationUnit") ?? "rounds");
    this.state.durationExpiry = String(data.get("durationExpiry") ?? "turn-end");

    this.state.components = this.state.components.map((component, index) => {
      const prefix = `components.${index}`;
      const uiState = {
        _uiId: component._uiId,
        _collapsed: Boolean(component._collapsed)
      };
      if (component._collapsed) return component;

      const hasDurationOverride = data.get(`${prefix}.durationOverride`) === "on";
      const componentUnlimited = data.get(`${prefix}.unlimitedDuration`) === "on";
      const commonState = { ...uiState };
      if (hasDurationOverride) {
        commonState.duration = componentUnlimited
          ? { value: -1, unit: "unlimited", expiry: null }
          : {
              value: Number(data.get(`${prefix}.durationValue`) ?? 0),
              unit: String(data.get(`${prefix}.durationUnit`) ?? "rounds"),
              expiry: String(data.get(`${prefix}.durationExpiry`) ?? "turn-end")
            };
      }

      if (component.type === "condition") {
        const raw = String(data.get(`${prefix}.value`) ?? "").trim();
        return {
          ...commonState,
          type: "condition",
          slug: String(data.get(`${prefix}.slug`) ?? "").trim(),
          value: raw === "" ? undefined : Number.parseInt(raw, 10)
        };
      }
      if (component.type === "damage") {
        return {
          ...uiState,
          type: "damage",
          formula: String(data.get(`${prefix}.formula`) ?? "").trim(),
          damageType: String(data.get(`${prefix}.damageType`) ?? "").trim()
        };
      }
      if (component.type === "death") {
        return {
          ...uiState,
          type: "death",
          category: String(data.get(`${prefix}.category`) ?? "direct").trim() || "direct"
        };
      }
      if (component.type === "persistentDamage") {
        const rawDc = String(data.get(`${prefix}.dc`) ?? "").trim();
        return {
          ...commonState,
          type: "persistentDamage",
          formula: String(data.get(`${prefix}.formula`) ?? "").trim(),
          damageType: String(data.get(`${prefix}.damageType`) ?? "").trim(),
          dc: rawDc === "" ? undefined : Number(rawDc)
        };
      }
      if (component.type === "resistance") {
        return {
          ...commonState,
          type: "resistance",
          resistanceType: String(data.get(`${prefix}.resistanceType`) ?? "").trim(),
          value: Number(data.get(`${prefix}.value`) ?? 0)
        };
      }
      if (component.type === "weakness") {
        return {
          ...commonState,
          type: "weakness",
          weaknessType: String(data.get(`${prefix}.weaknessType`) ?? "").trim(),
          value: Number(data.get(`${prefix}.value`) ?? 0)
        };
      }
      if (component.type === "immunity") {
        return {
          ...commonState,
          type: "immunity",
          immunityType: String(data.get(`${prefix}.immunityType`) ?? "").trim()
        };
      }
      if (component.type === "fastHealing") {
        return { ...commonState, type: "fastHealing", value: Number(data.get(`${prefix}.value`) ?? 0) };
      }
      if (component.type === "regeneration") {
        return {
          ...commonState,
          type: "regeneration",
          value: Number(data.get(`${prefix}.value`) ?? 0),
          deactivatedBy: data.getAll(`${prefix}.deactivatedBy`)
            .map((entry) => String(entry).trim())
            .filter(Boolean)
        };
      }
      if (component.type === "temporaryHitPoints") {
        return { ...commonState, type: "temporaryHitPoints", value: Number(data.get(`${prefix}.value`) ?? 0) };
      }
      if (component.type === "movement") {
        return {
          ...commonState,
          type: "movement",
          movementType: String(data.get(`${prefix}.movementType`) ?? "land").trim(),
          value: Number(data.get(`${prefix}.value`) ?? 0),
          modifierType: String(data.get(`${prefix}.modifierType`) ?? "status")
        };
      }
      if (component.type === "baseSpeed") {
        return {
          ...commonState,
          type: "baseSpeed",
          movementType: String(data.get(`${prefix}.movementType`) ?? "fly").trim(),
          value: Number(data.get(`${prefix}.value`) ?? 0)
        };
      }

      const selectorChoice = String(data.get(`${prefix}.selectorChoice`) ?? component.selector ?? "").trim();
      const selector = selectorChoice === api.selectors.customValue
        ? String(data.get(`${prefix}.customSelector`) ?? "").trim()
        : selectorChoice;
      return {
        ...commonState,
        type: "modifier",
        selector,
        ...(component.label ? { label: component.label } : {}),
        ...attackFilterFromForm(component, selectorChoice, data, `${prefix}.attackDamageTypes`),
        value: Number(data.get(`${prefix}.value`) ?? 0),
        modifierType: String(data.get(`${prefix}.modifierType`) ?? "status")
      };
    });

    this.refreshDirty();
    return this.state;
  }

  buildDefinition({ api = game.modules.get(MODULE_ID)?.api } = {}) {
    if (!api) throw new Error("Effect Engine API is unavailable.");

    const builder = api.builders
      .effect()
      .setId(this.state.effectId || randomEffectId())
      .setName(this.state.effectName)
      .setDescription(`<p>${escapeHtml(this.state.description.trim())}</p>`)
      .setImage(this.state.img)
      .setPower(this.state.powerType, this.state.powerValue)
      .setApplication(this.application)
      .setMetadata({
        ...this.metadata,
        originModule: this.metadata.originModule ?? MODULE_ID,
        originFeature: this.metadata.originFeature ?? "effect-forge-ui"
      });

    if (this.state.durationUnit === "unlimited") {
      builder.setDuration(-1, "unlimited", null);
    } else {
      builder.setDuration(this.state.durationValue, this.state.durationUnit, this.state.durationExpiry);
    }

    for (const stateComponent of this.state.components) {
      const component = stripComponentUiState(stateComponent);
      if (component.type === "condition") builder.addCondition(component.slug, component.value, { duration: component.duration });
      else if (component.type === "modifier") builder.addModifier(component);
      else if (component.type === "damage") builder.addDamage(component);
      else if (component.type === "death") builder.addDeath(component);
      else if (component.type === "persistentDamage") builder.addPersistentDamage(component);
      else if (component.type === "resistance") builder.addResistance(component);
      else if (component.type === "weakness") builder.addWeakness(component);
      else if (component.type === "immunity") builder.addImmunity(component);
      else if (component.type === "fastHealing") builder.addFastHealing(component);
      else if (component.type === "regeneration") builder.addRegeneration(component);
      else if (component.type === "temporaryHitPoints") builder.addTemporaryHitPoints(component);
      else if (component.type === "movement") builder.addMovement(component);
      else if (component.type === "baseSpeed") builder.addBaseSpeed(component);
    }

    return builder.build();
  }
}

export function createEffectEditorSession(definition = null, options = {}) {
  return new EffectEditorSession(definition, options);
}

export async function renderEffectEditor(context, {
  renderTemplateFn = globalThis.foundry?.applications?.handlebars?.renderTemplate
} = {}) {
  if (typeof renderTemplateFn !== "function") {
    throw new Error("Foundry renderTemplate is unavailable.");
  }
  return renderTemplateFn(EFFECT_EDITOR_TEMPLATE, context);
}


const FALLBACK_CONDITIONS = [
  "blinded", "clumsy", "concealed", "confused", "controlled", "dazzled",
  "deafened", "doomed", "drained", "dying", "encumbered", "enfeebled",
  "fascinated", "fatigued", "fleeing", "frightened", "grabbed", "hidden",
  "immobilized", "invisible", "off-guard", "paralyzed", "prone", "quickened",
  "restrained", "sickened", "slowed", "stunned", "stupefied", "unconscious",
  "undetected", "wounded"
];

const MODIFIER_TYPE_DEFINITIONS = [
  ["status", "PF2E_CRITICAL_FORGE.EffectForge.ModifierTypes.Status"],
  ["circumstance", "PF2E_CRITICAL_FORGE.EffectForge.ModifierTypes.Circumstance"],
  ["item", "PF2E_CRITICAL_FORGE.EffectForge.ModifierTypes.Item"],
  ["untyped", "PF2E_CRITICAL_FORGE.EffectForge.ModifierTypes.Untyped"]
];

function conditionOptions(selected) {
  const configured = CONFIG.PF2E?.conditionTypes ?? {};
  const entries = Object.entries(configured)
    .filter(([value]) => value !== "persistent-damage" || value === selected)
    .map(([value, label]) => ({
      value,
      label: game.i18n.localize(label),
      isValued: isValuedCondition(value)
    }));

  const source = entries.length > 0
    ? entries
    : FALLBACK_CONDITIONS.map((value) => ({
        value,
        label: value,
        isValued: isValuedCondition(value)
      }));

  if (selected && !source.some((option) => option.value === selected)) {
    source.push({
      value: selected,
      label: selected,
      isValued: isValuedCondition(selected)
    });
  }

  return source
    .map((option) => ({ ...option, selected: option.value === selected }))
    .sort((a, b) => a.label.localeCompare(b.label, game.i18n.lang));
}

function componentValidationStatus(validationReport, index) {
  const issues = validationReport?.groups
    ?.flatMap((group) => group.issues ?? [])
    ?.filter((issue) => issue.componentIndex === index) ?? [];
  if (issues.length === 0) return null;

  const priority = ["error", "warning", "hint", "info"];
  const severity = priority.find((candidate) => issues.some((issue) => issue.severity === candidate)) ?? "info";
  const icons = {
    error: "fa-circle-xmark",
    warning: "fa-triangle-exclamation",
    hint: "fa-circle-info",
    info: "fa-circle-info"
  };
  return {
    severity,
    icon: icons[severity],
    count: issues.length,
    title: game.i18n.format("PF2E_CRITICAL_FORGE.EffectForge.ComponentIssueCount", {
      count: issues.length
    })
  };
}

function componentSummary(component) {
  const localize = (key) => game.i18n.localize(key);
  let summary;
  switch (component.type) {
    case "condition":
      summary = `${component.slug}${component.value == null ? "" : ` ${component.value}`}`;
      break;
    case "modifier":
      summary = `${component.value > 0 ? "+" : ""}${component.value} ${component.modifierType} · ${component.selector}${attackFilterSummary(component)}`;
      break;
    case "damage":
      summary = `${component.formula} ${component.damageType}`;
      break;
    case "death":
      summary = localize(component.category === "death-effect"
        ? "PF2E_CRITICAL_FORGE.EffectForge.DeathCategory.DeathEffect"
        : "PF2E_CRITICAL_FORGE.EffectForge.DeathCategory.Direct");
      break;
    case "persistentDamage":
      summary = `${component.formula} ${component.damageType}${component.dc ? ` · DC ${component.dc}` : ""}`;
      break;
    case "resistance":
      summary = `${component.resistanceType} ${component.value}`;
      break;
    case "weakness":
      summary = `${component.weaknessType} ${component.value}`;
      break;
    case "immunity":
      summary = String(component.immunityType ?? "");
      break;
    case "fastHealing":
      summary = `${localize("PF2E_CRITICAL_FORGE.EffectForge.FastHealing")} ${component.value}`;
      break;
    case "regeneration":
      summary = `${component.value} · ${(component.deactivatedBy ?? []).join(", ")}`;
      break;
    case "temporaryHitPoints":
      summary = String(component.value ?? "");
      break;
    case "movement":
      summary = `${component.value > 0 ? "+" : ""}${component.value} · ${component.movementType} · ${component.modifierType}`;
      break;
    case "baseSpeed":
      summary = `${component.movementType} ${component.value}`;
      break;
    default:
      summary = String(component.type ?? "");
  }

  if (!component.duration) return summary;
  const unitKeys = { rounds: "Rounds", minutes: "Minutes", hours: "Hours", days: "Days" };
  const duration = component.duration.unit === "unlimited"
    ? localize("PF2E_CRITICAL_FORGE.Duration.Unlimited")
    : `${component.duration.value} ${localize(`PF2E_CRITICAL_FORGE.Duration.${unitKeys[component.duration.unit] ?? "Rounds"}`)}`;
  return `${summary} · ${localize("PF2E_CRITICAL_FORGE.EffectForge.ComponentDurationShort")}: ${duration}`;
}

function prepareComponent(component, index, state, { api, validationReport = null } = {}) {
  const validationStatus = componentValidationStatus(validationReport, index);
  const base = {
    ...component,
    index,
    number: index + 1,
    uiId: component._uiId,
    collapsed: Boolean(component._collapsed),
    canMoveUp: index > 0,
    canMoveDown: index < state.components.length - 1,
    summary: componentSummary(component),
    validationStatus,
    hasValidationStatus: Boolean(validationStatus),
    isCondition: component.type === "condition",
    isModifier: component.type === "modifier",
    isDamage: component.type === "damage",
    isDeath: component.type === "death",
    isPersistentDamage: component.type === "persistentDamage",
    isResistance: component.type === "resistance",
    isWeakness: component.type === "weakness",
    isImmunity: component.type === "immunity",
    isFastHealing: component.type === "fastHealing",
    isRegeneration: component.type === "regeneration",
    isTemporaryHitPoints: component.type === "temporaryHitPoints",
    isMovement: component.type === "movement",
    isBaseSpeed: component.type === "baseSpeed",
    hasDurationOverride: Boolean(component.duration),
    componentDurationValue: component.duration?.unit === "unlimited" ? 1 : (component.duration?.value ?? 1),
    componentDurationUnit: component.duration?.unit ?? "rounds",
    componentDurationExpiry: component.duration?.expiry ?? "turn-end",
    componentUnlimitedDuration: component.duration?.unit === "unlimited",
    isInstant: ["damage", "death"].includes(component.type)
  };

  if (base.isCondition) {
    base.isValuedCondition = isValuedCondition(component.slug);
    base.value = base.isValuedCondition ? (component.value ?? 1) : undefined;
    base.conditionOptions = conditionOptions(component.slug);
  }
  if (base.isModifier) {
    Object.assign(base, attackFilterFields(component));
    base.selectorGroups = api.selectors.groups(component.selector);
    base.usesCustomSelector = !api.selectors.has(component.selector);
    base.customSelector = base.usesCustomSelector ? component.selector : "";
    base.modifierTypeOptions = MODIFIER_TYPE_DEFINITIONS.map(([value, key]) => ({
      value,
      label: game.i18n.localize(key),
      selected: component.modifierType === value
    }));
  }
  if (base.isDamage) {
    base.damageTypeGroups = getDamageTypeGroups(component.damageType);
  }
  if (base.isDeath) {
    base.deathCategoryOptions = [
      {
        value: "direct",
        label: game.i18n.localize("PF2E_CRITICAL_FORGE.EffectForge.DeathCategory.Direct"),
        selected: component.category !== "death-effect"
      },
      {
        value: "death-effect",
        label: game.i18n.localize("PF2E_CRITICAL_FORGE.EffectForge.DeathCategory.DeathEffect"),
        selected: component.category === "death-effect"
      }
    ];
  }
  if (base.isPersistentDamage) {
    base.damageTypeGroups = getDamageTypeGroups(component.damageType);
    base.dc = component.dc ?? "";
  }
  if (base.isResistance) base.resistanceTypeGroups = getResistanceTypeGroups(component.resistanceType);
  if (base.isWeakness) base.weaknessTypeGroups = getWeaknessTypeGroups(component.weaknessType);
  if (base.isImmunity) base.immunityTypeGroups = getImmunityTypeGroups(component.immunityType);
  if (base.isRegeneration) base.damageTypeGroups = getDamageTypeGroups(component.deactivatedBy ?? []);
  if (base.isMovement) {
    base.movementTypeGroups = getMovementTypeGroups(component.movementType);
    base.modifierTypeOptions = MODIFIER_TYPE_DEFINITIONS.map(([value, key]) => ({
      value,
      label: game.i18n.localize(key),
      selected: component.modifierType === value
    }));
  }
  if (base.isBaseSpeed) base.baseSpeedTypeGroups = getBaseSpeedTypeGroups(component.movementType);
  return base;
}

export async function prepareEffectEditorContext(session, {
  api = game.modules.get(MODULE_ID)?.api,
  componentMenuOpen = false,
  validationReport = null,
  layout = "full"
} = {}) {
  if (!api) throw new Error("Effect Engine API is unavailable.");
  await initializeConditionCatalog();
  return {
    state: session.state,
    descriptionLength: session.state.description.length,
    unlimitedDuration: session.state.durationUnit === "unlimited",
    componentMenuOpen,
    components: session.state.components.map((component, index) =>
      prepareComponent(component, index, session.state, { api, validationReport })
    ),
    effectEditorLayout: layout
  };
}

function formForEditorRoot(root) {
  if (root instanceof HTMLFormElement) return root;
  return root.closest?.("form") ?? root.querySelector?.("form") ?? null;
}

export class EmbeddedEffectEditor {
  constructor({
    definition = null,
    session = null,
    apiProvider = () => game.modules.get(MODULE_ID)?.api,
    layout = "full",
    onChange = null
  } = {}) {
    this.session = session ?? createEffectEditorSession(definition);
    this.apiProvider = apiProvider;
    this.layout = normalizeEditorLayout(layout);
    this.onChange = typeof onChange === "function" ? onChange : null;
    this.componentMenuOpen = false;
    this.container = null;
    this.root = null;
    this.form = null;
    this.boundClick = null;
    this.boundInput = null;
    this.boundChange = null;
  }

  get value() {
    return this.session.buildDefinition({ api: this.#api() });
  }

  #api() {
    const api = this.apiProvider?.();
    if (!api) throw new Error("Effect Engine API is unavailable.");
    return api;
  }

  async renderHtml(options = {}) {
    const context = await prepareEffectEditorContext(this.session, {
      api: this.#api(),
      componentMenuOpen: this.componentMenuOpen,
      layout: options.layout ?? this.layout,
      validationReport: options.validationReport ?? null
    });
    return renderEffectEditor(context, options);
  }

  async mount(container, options = {}) {
    if (!(container instanceof HTMLElement)) {
      throw new TypeError("Effect Editor mount target must be an HTMLElement.");
    }
    this.unmount();
    this.container = container;

    const layout = normalizeEditorLayout(options.layout ?? this.layout);
    const html = await this.renderHtml({ ...options, layout });
    container.innerHTML = `<div class="effect-editor-embedded" data-effect-editor-root data-effect-editor-layout="${layout}">${html}</div>`;
    this.root = container.querySelector("[data-effect-editor-root]");
    this.form = this.root;

    this.#bind();
    this.#activateDynamicControls();
    return this;
  }

  unmount() {
    if (this.root && this.boundClick) this.root.removeEventListener("click", this.boundClick);
    if (this.root && this.boundInput) this.root.removeEventListener("input", this.boundInput);
    if (this.root && this.boundChange) this.root.removeEventListener("change", this.boundChange);
    this.root = null;
    this.form = null;
    this.boundClick = null;
    this.boundInput = null;
    this.boundChange = null;
  }

  #bind() {
    if (!(this.root instanceof HTMLElement)) return;
    this.boundClick = async (event) => {
      const target = event.target?.closest?.("[data-action]");
      if (!target || !this.root.contains(target)) return;
      const action = target.dataset.action;
      if (!action || !this.#isEditorAction(action)) return;
      event.preventDefault();
      event.stopPropagation();
      await this.#handleAction(action, target);
    };
    const sync = () => {
      if (!(this.root instanceof HTMLElement)) return;
      this.session.syncFromForm(this.root, { api: this.#api() });
      this.onChange?.(this.session);
    };
    this.boundInput = sync;
    this.boundChange = sync;
    this.root.addEventListener("click", this.boundClick);
    this.root.addEventListener("input", this.boundInput);
    this.root.addEventListener("change", this.boundChange);
  }

  #isEditorAction(action) {
    return new Set([
      "toggleComponentMenu", "addCondition", "addModifier", "addDamage", "addDeath", "addPersistentDamage",
      "addResistance", "addWeakness", "addImmunity", "addFastHealing", "addRegeneration",
      "addTemporaryHitPoints", "addMovement", "addBaseSpeed", "removeComponent",
      "duplicateComponent", "moveComponentUp", "moveComponentDown", "toggleComponentCollapsed",
      "browseImage"
    ]).has(action);
  }

  #sync() {
    if (this.root instanceof HTMLElement) {
      this.session.syncFromForm(this.root, { api: this.#api() });
    }
  }

  async #changed({ rerender = true } = {}) {
    this.session.markDirty();
    this.onChange?.(this.session);
    if (rerender && this.container) await this.mount(this.container);
  }

  async #handleAction(action, target) {
    this.#sync();
    const components = this.session.state.components;
    const index = Number(target.dataset.index);

    if (action === "toggleComponentMenu") {
      this.componentMenuOpen = !this.componentMenuOpen;
      if (this.container) await this.mount(this.container);
      return;
    }
    if (action === "addCondition") components.push(attachComponentUiState({ type: "condition", slug: "frightened", value: 1 }));
    else if (action === "addModifier") components.push(attachComponentUiState({ type: "modifier", selector: "all", value: 1, modifierType: "status" }));
    else if (action === "addDamage") components.push(attachComponentUiState({ type: "damage", formula: "1d6", damageType: "poison" }));
    else if (action === "addDeath") components.push(attachComponentUiState({ type: "death", category: "direct" }));
    else if (action === "addPersistentDamage") components.push(attachComponentUiState({ type: "persistentDamage", formula: "1d6", damageType: "bleed", dc: 15 }));
    else if (action === "addResistance") components.push(attachComponentUiState({ type: "resistance", resistanceType: "fire", value: 5 }));
    else if (action === "addWeakness") components.push(attachComponentUiState({ type: "weakness", weaknessType: "fire", value: 5 }));
    else if (action === "addImmunity") components.push(attachComponentUiState({ type: "immunity", immunityType: "fire" }));
    else if (action === "addFastHealing") components.push(attachComponentUiState({ type: "fastHealing", value: 5 }));
    else if (action === "addRegeneration") components.push(attachComponentUiState({ type: "regeneration", value: 5, deactivatedBy: ["acid", "fire"] }));
    else if (action === "addTemporaryHitPoints") components.push(attachComponentUiState({ type: "temporaryHitPoints", value: 5 }));
    else if (action === "addMovement") components.push(attachComponentUiState({ type: "movement", movementType: "land", value: 10, modifierType: "status" }));
    else if (action === "addBaseSpeed") components.push(attachComponentUiState({ type: "baseSpeed", movementType: "fly", value: 30 }));
    else if (action === "removeComponent" && Number.isInteger(index) && index >= 0 && index < components.length) components.splice(index, 1);
    else if (action === "duplicateComponent") duplicateComponent(components, index);
    else if (action === "moveComponentUp") moveComponent(components, index, "up");
    else if (action === "moveComponentDown") moveComponent(components, index, "down");
    else if (action === "toggleComponentCollapsed") toggleComponentCollapsed(components, index);
    else if (action === "browseImage") {
      const Picker = globalThis.FilePicker ?? foundry.applications?.apps?.FilePicker?.implementation;
      if (!Picker) {
        ui.notifications.warn(game.i18n.localize("PF2E_CRITICAL_FORGE.EffectForge.ImagePickerUnavailable"));
        return;
      }
      const picker = new Picker({
        type: "image",
        current: this.session.state.img,
        callback: async (path) => {
          this.session.state.img = path;
          await this.#changed();
        }
      });
      await picker.browse();
      return;
    } else {
      return;
    }

    this.componentMenuOpen = false;
    await this.#changed();
  }

  #activateDynamicControls() {
    const root = this.root;
    if (!(root instanceof HTMLElement)) return;

    const description = root.querySelector('textarea[name="description"]');
    const counter = root.querySelector("[data-description-counter]");
    description?.addEventListener("input", () => {
      if (counter) counter.textContent = `${description.value.length} / 1000`;
    });

    const powerSource = root.querySelector('[data-power-source]');
    const powerValue = root.querySelector('[data-power-value]');
    const effectLevelLabel = root.querySelector('[data-power-effect-label]');
    const spellRankLabel = root.querySelector('[data-power-spell-label]');
    const updatePowerState = () => {
      const spell = powerSource?.value === "spell";
      if (effectLevelLabel) effectLevelLabel.hidden = spell;
      if (spellRankLabel) spellRankLabel.hidden = !spell;
      if (powerValue) {
        if (spell) powerValue.setAttribute("max", "10");
        else powerValue.removeAttribute("max");
      }
    };
    powerSource?.addEventListener("change", updatePowerState);
    updatePowerState();

    const unlimited = root.querySelector('input[name="unlimitedDuration"]');
    const durationControls = root.querySelectorAll("[data-duration-control]");
    const updateDurationState = () => {
      const disabled = Boolean(unlimited?.checked);
      for (const control of durationControls) control.disabled = disabled;
    };
    unlimited?.addEventListener("change", updateDurationState);
    updateDurationState();

    for (const card of root.querySelectorAll("[data-component-duration]")) {
      const override = card.querySelector("[data-component-duration-override]");
      const unlimitedComponent = card.querySelector("[data-component-duration-unlimited]");
      const controls = card.querySelectorAll("[data-component-duration-control]");
      const update = () => {
        const enabled = Boolean(override?.checked);
        const infinite = Boolean(unlimitedComponent?.checked);
        if (unlimitedComponent) unlimitedComponent.disabled = !enabled;
        for (const control of controls) control.disabled = !enabled || infinite;
        card.classList.toggle("duration-override-enabled", enabled);
      };
      override?.addEventListener("change", update);
      unlimitedComponent?.addEventListener("change", update);
      update();
    }

    for (const conditionChoice of root.querySelectorAll("[data-condition-choice]")) {
      const card = conditionChoice.closest(".effect-forge-component-card");
      const valueField = card?.querySelector("[data-condition-value-field]");
      const valueInput = valueField?.querySelector("input");
      const update = () => {
        const selected = conditionChoice.selectedOptions?.[0];
        const valued = selected?.dataset.valued === "true";
        if (valueField) valueField.hidden = !valued;
        if (valueInput) {
          valueInput.disabled = !valued;
          if (valued && valueInput.value === "") valueInput.value = "1";
          if (!valued) valueInput.value = "";
        }
      };
      conditionChoice.addEventListener("change", update);
      update();
    }

    const customValue = this.#api().selectors.customValue;
    for (const selectorChoice of root.querySelectorAll("[data-selector-choice]")) {
      const card = selectorChoice.closest(".effect-forge-component-card");
      const customField = card?.querySelector("[data-custom-selector-field]");
      const customInput = customField?.querySelector("input");
      const update = () => {
        syncAttackFilter(card, selectorChoice.value);
        const custom = selectorChoice.value === customValue;
        if (customField) customField.hidden = !custom;
        if (customInput) {
          customInput.disabled = !custom;
          customInput.required = custom;
        }
      };
      selectorChoice.addEventListener("change", update);
      update();
    }
  }
}

export function createEmbeddedEffectEditor(options = {}) {
  return new EmbeddedEffectEditor(options);
}

export function createEffectEditorUiApi() {
  return Object.freeze({
    template: EFFECT_EDITOR_TEMPLATE,
    createSession: (definition = null, options = {}) => createEffectEditorSession(definition, options),
    create: (options = {}) => createEmbeddedEffectEditor(options),
    render: (context, options = {}) => renderEffectEditor(context, options),
    prepareContext: (session, options = {}) => prepareEffectEditorContext(session, options)
  });
}
