import { getDamageTypeGroups, listDamageTypeDefinitions } from "./catalogs/damage-type-catalog.js";

const selectors = new Set(["attack", "strike-attack-roll", "melee-attack-roll", "ranged-attack-roll"]);
const prefix = "item:damage:type:";
const sources = ["item:type:weapon", "item:type:melee"];

// Recognize only the exact conjunction produced here. Imported custom predicates
// must survive a round trip even if the editor cannot represent them.
export function readAttackFilter({ selector, predicate }) {
  if (predicate === undefined || (Array.isArray(predicate) && !predicate.length)) return [];
  if (!selectors.has(selector) || !Array.isArray(predicate) || predicate.length !== 2) return null;
  const [source, damage] = predicate;
  const isOr = entry => Array.isArray(entry?.or) && Object.keys(entry).length === 1;
  if (!isOr(source) || source.or.length !== sources.length ||
      !sources.every(value => source.or.includes(value)) || !isOr(damage) || !damage.or.length) return null;
  const known = new Set(listDamageTypeDefinitions().map(entry => prefix + entry.value));
  if (!damage.or.every(value => known.has(value))) return null;
  return damage.or.map(value => value.slice(prefix.length));
}

export function attackFilterFields(component) {
  const selected = readAttackFilter(component);
  if (selected === null) return {};
  return {
    showAttackFilter: selectors.has(component.selector),
    attackDamageGroups: getDamageTypeGroups(selected)
  };
}

export function attackFilterSummary(component) {
  const selected = readAttackFilter(component);
  if (!selected?.length) return "";
  const labels = listDamageTypeDefinitions().filter(entry => selected.includes(entry.value));
  return " · " + labels.map(entry => entry.label).join(", ");
}

export function syncAttackFilter(card, selector) {
  const field = card?.querySelector("[data-attack-filter]");
  if (!field) return;
  field.hidden = !selectors.has(selector);
  if (field.hidden) {
    for (const box of field.querySelectorAll('input[type="checkbox"]')) box.checked = false;
  }
}

export function attackFilterFromForm(component, selector, data, fieldName) {
  if (readAttackFilter(component) === null) return { predicate: component.predicate };
  if (!selectors.has(selector)) return {};
  const selected = new Set(data.getAll(fieldName));
  if (!selected.size) return {};
  const options = listDamageTypeDefinitions().filter(entry => selected.has(entry.value));
  if (!options.length) return {};
  return { predicate: [{ or: [...sources] }, { or: options.map(entry => prefix + entry.value).sort() }] };
}
