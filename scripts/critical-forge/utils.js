export function deepClone(value) {
  if (globalThis.foundry?.utils?.deepClone) {
    return foundry.utils.deepClone(value);
  }
  return value === undefined ? undefined : structuredClone(value);
}

export function deepFreeze(value, seen = new WeakSet()) {
  if (globalThis.foundry?.utils?.deepFreeze) {
    return foundry.utils.deepFreeze(value);
  }
  if (!value || typeof value !== "object" || seen.has(value)) return value;
  seen.add(value);
  for (const nested of Object.values(value)) deepFreeze(nested, seen);
  return Object.freeze(value);
}

export function normalizeString(value, fallback = "") {
  const normalized = String(value ?? "").trim();
  return normalized || fallback;
}

export function normalizeStringArray(value) {
  if (value == null) return [];
  if (!Array.isArray(value)) throw new TypeError("Expected an array of strings.");
  return [...new Set(value.map((entry) => normalizeString(entry)).filter(Boolean))];
}


const CANONICAL_CORE_ACTION_SLUGS = Object.freeze([
  "administer-first-aid", "balance", "climb", "coerce", "command-an-animal",
  "conceal-an-object", "cover-tracks", "craft", "create-a-diversion", "create-forgery",
  "decipher-writing", "demoralize", "disable-a-device", "earn-income", "feint", "force-open",
  "gather-information", "hide", "high-jump", "identify-alchemy", "identify-magic", "impersonate",
  "learn-a-spell", "lie", "long-jump", "make-an-impression", "maneuver-in-flight",
  "palm-an-object", "perform", "pick-a-lock", "recall-knowledge", "repair", "request",
  "sense-direction", "sense-motive", "seek", "sneak", "squeeze", "steal", "subsist", "swim",
  "track", "treat-disease", "treat-poison", "treat-wounds", "tumble-through"
]);

const COLLAPSED_CORE_ACTION_SLUGS = new Map(
  CANONICAL_CORE_ACTION_SLUGS.map((slug) => [slug.replaceAll("-", ""), slug])
);

export function normalizeActionSlug(value) {
  let normalized = normalizeString(value);
  if (!normalized) return "";
  normalized = normalized
    .replace(/^action:slug:/i, "")
    .replace(/^action:/i, "")
    .replace(/([A-Z]+)([A-Z][a-z])/g, "$1-$2")
    .replace(/([a-z0-9])([A-Z])/g, "$1-$2")
    .toLowerCase()
    .replace(/[’']/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .replace(/-{2,}/g, "-");
  if (!normalized) return "";
  return COLLAPSED_CORE_ACTION_SLUGS.get(normalized.replaceAll("-", "")) ?? normalized;
}

export function normalizeActionSlugArray(value) {
  if (value == null) return [];
  if (!Array.isArray(value)) throw new TypeError("Expected an array of action slugs.");
  return [...new Set(value.map((entry) => normalizeActionSlug(entry)).filter(Boolean))];
}

export function intersect(left = [], right = []) {
  const rightSet = new Set(right);
  return left.filter((value) => rightSet.has(value));
}
