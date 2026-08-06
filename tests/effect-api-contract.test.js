import test from "node:test";
import assert from "node:assert/strict";
import { installFoundryMock } from "./helpers/foundry-mock.js";

installFoundryMock();

const { API_VERSION } = await import("../scripts/constants.js");
const { createEffectApi } = await import("../scripts/api/effect-api.js");

test("Effect Engine public API version remains unchanged by the editor refactor", () => {
  assert.equal(API_VERSION, "0.9.4");
});

test("Effect Engine public API surface remains backward compatible", () => {
  const api = createEffectApi();
  assert.deepEqual(Object.keys(api).sort(), [
    "analyze",
    "apply",
    "checkCompatibility",
    "compile",
    "createDragData",
    "createExport",
    "createItem",
    "createItems",
    "migrate",
    "parseImport",
    "postToChat",
    "readItem",
    "remove",
    "serializeExport",
    "toItemSource",
    "toItemSources",
    "updateItem",
    "validate"
  ].sort());
});
