import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { installFoundryMock } from "./helpers/foundry-mock.js";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const appTemplate = readFileSync(join(root, "templates/effect-forge/effect-forge-app.hbs"), "utf8");
const editorTemplate = readFileSync(join(root, "templates/effect-forge/effect-editor.hbs"), "utf8");
const editorSource = readFileSync(join(root, "scripts/effect-forge/effect-editor.js"), "utf8");
const criticalCss = readFileSync(join(root, "styles/critical-forge.css"), "utf8");

installFoundryMock();
globalThis.foundry.utils.randomID = () => "editor-test";

const { createEffectBuilder } = await import("../scripts/effect-engine/builder/effect-builder.js");
const {
  EFFECT_EDITOR_TEMPLATE,
  createEffectEditorSession,
  renderEffectEditor
} = await import("../scripts/effect-forge/effect-editor.js");

test("Effect Forge container embeds the shared editor surface", () => {
  assert.match(appTemplate, /\{\{\{effectEditorHtml\}\}\}/);
  assert.match(appTemplate, /data-action="createItem"/);
  assert.match(appTemplate, /data-action="updateItem"/);
  assert.match(appTemplate, /data-action="applySelected"/);
  assert.match(appTemplate, /data-action="commitExternal"/);

  assert.doesNotMatch(appTemplate, /EffectForge\.BasicData/);
  assert.doesNotMatch(appTemplate, /EffectForge\.Components/);
});

test("shared Effect Editor owns editing controls but no persistence or application actions", () => {
  assert.match(editorTemplate, /EffectForge\.BasicData/);
  assert.match(editorTemplate, /EffectForge\.EffectPower/);
  assert.match(editorTemplate, /name="powerType"/);
  assert.match(editorTemplate, /name="powerValue"/);
  assert.match(editorTemplate, /EffectForge\.Duration/);
  assert.match(editorTemplate, /EffectForge\.Components/);
  assert.match(editorTemplate, /data-action="addCondition"/);
  assert.match(editorTemplate, /data-action="addResistance"/);

  for (const action of [
    "createItem",
    "updateItem",
    "applySelected",
    "commitExternal",
    "loadSelectedItem",
    "importJsonFile",
    "exportJson",
    "closeWindow"
  ]) {
    assert.doesNotMatch(editorTemplate, new RegExp(`data-action="${action}"`));
  }
});

test("Effect Editor session round-trips definitions without changing metadata or application data", () => {
  const source = {
    schemaVersion: 2,
    id: "test.embedded",
    name: "Embedded Test",
    description: "<p>Shared editor.</p>",
    img: "icons/svg/aura.svg",
    power: { type: "spell", value: 4 },
    duration: { value: 2, unit: "rounds", expiry: "turn-end" },
    application: { stackMode: "replace" },
    metadata: { originModule: "external-module", custom: "keep-me" },
    components: [
      { type: "resistance", resistanceType: "fire", value: 5 },
      {
        type: "condition",
        slug: "frightened",
        value: 1,
        duration: { value: 1, unit: "rounds", expiry: "turn-end" }
      }
    ]
  };

  const session = createEffectEditorSession(source, {
    unmanagedRules: [{ key: "Aura", radius: 10, effects: [] }]
  });

  assert.equal(session.dirty, false);
  assert.deepEqual(session.application, source.application);
  assert.deepEqual(session.metadata, source.metadata);
  assert.deepEqual(session.unmanagedRules, [{ key: "Aura", radius: 10, effects: [] }]);

  session.state.effectName = "Edited Name";
  session.refreshDirty();
  assert.equal(session.dirty, true);

  const api = {
    builders: { effect: () => createEffectBuilder() }
  };
  const built = session.buildDefinition({ api });

  assert.equal(built.name, "Edited Name");
  assert.deepEqual(built.power, source.power);
  assert.deepEqual(built.application, source.application);
  assert.equal(built.metadata.originModule, "external-module");
  assert.equal(built.metadata.custom, "keep-me");
  assert.deepEqual(built.components, source.components);
});

test("shared Effect Editor renderer is independently reusable by host containers", async () => {
  let capturedPath = null;
  let capturedContext = null;
  const html = await renderEffectEditor(
    { state: { effectName: "Aura Outcome" }, components: [] },
    {
      renderTemplateFn: async (path, context) => {
        capturedPath = path;
        capturedContext = context;
        return "<section>embedded</section>";
      }
    }
  );

  assert.equal(capturedPath, EFFECT_EDITOR_TEMPLATE);
  assert.equal(capturedContext.state.effectName, "Aura Outcome");
  assert.equal(html, "<section>embedded</section>");
});


test("Embedded Effect Editor owns its compact layout metadata and visual theme", () => {
  assert.match(editorSource, /data-effect-editor-layout=/);
  assert.match(editorTemplate, /effect-forge-basic-section/);
  assert.match(criticalCss, /\.effect-editor-embedded \{[\s\S]*--ef-bg:/);
  assert.match(criticalCss, /\.effect-editor-embedded\[data-effect-editor-layout="compact"\] \{[\s\S]*grid-template-columns:/);
  assert.match(criticalCss, /\.effect-editor-embedded > \.effect-forge-basic-section \{[\s\S]*border-top: 3px solid var\(--ef-orange\)/);
  assert.match(criticalCss, /\.effect-editor-embedded > \.effect-forge-power-section \{[\s\S]*border-top: 3px solid var\(--ef-green\)/);
  assert.match(criticalCss, /\.effect-editor-embedded > \.effect-forge-duration-section \{[\s\S]*border-top: 3px solid var\(--ef-purple-bright\)/);
  assert.match(criticalCss, /\.effect-editor-embedded > \.effect-forge-components-section \{[\s\S]*border-top: 3px solid var\(--ef-teal\)/);
  assert.match(criticalCss, /\.effect-editor-embedded button \{/);
});
