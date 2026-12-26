import test from "node:test";
import assert from "node:assert/strict";
import { loadCustomPresets, renderPresetList } from "../src/app.js";

function createFakeElement(tagName) {
  const listeners = new Map();
  const el = {
    tagName: tagName.toUpperCase(),
    className: "",
    dataset: {},
    textContent: "",
    children: [],
    appendChild(child) {
      this.children.push(child);
      return child;
    },
    replaceChildren(...nodes) {
      this.children = [...nodes];
    },
    addEventListener(type, handler) {
      listeners.set(type, handler);
    },
    click() {
      const handler = listeners.get("click");
      if (handler) handler();
    },
  };

  Object.defineProperty(el, "innerHTML", {
    get() {
      return "";
    },
    set() {
      throw new Error("innerHTML must not be used when rendering presets");
    },
  });

  return el;
}

function createFakeDocument() {
  return {
    createElement(tagName) {
      return createFakeElement(tagName);
    },
  };
}

test("loadCustomPresets returns empty array for missing, corrupted, or non-array storage", () => {
  assert.deepEqual(loadCustomPresets({ getItem: () => null }), []);
  assert.deepEqual(loadCustomPresets({ getItem: () => "" }), []);
  assert.deepEqual(loadCustomPresets({ getItem: () => "{invalid-json" }), []);
  assert.deepEqual(loadCustomPresets({ getItem: () => "{}" }), []);
  assert.deepEqual(loadCustomPresets({ getItem: () => "null" }), []);
  assert.deepEqual(loadCustomPresets({ getItem: () => "123" }), []);
  assert.deepEqual(
    loadCustomPresets({
      getItem() {
        throw new Error("storage unavailable");
      },
    }),
    []
  );
});

test("loadCustomPresets filters out entries without string id, title, tag, and content", () => {
  const payload = [
    { id: "valid-1", title: "Valid", tag: "Custom", content: "# Hello" },
    null,
    "not-an-object",
    { id: 123, title: "Bad ID", tag: "Custom", content: "x" },
    { id: "missing-title", tag: "Custom", content: "x" },
    { id: "bad-tag", title: "T", tag: ["Custom"], content: "x" },
    { id: "bad-content", title: "T", tag: "Custom", content: 42 },
  ];
  const result = loadCustomPresets({
    getItem: () => JSON.stringify(payload),
  });
  assert.deepEqual(result, [
    { id: "valid-1", title: "Valid", tag: "Custom", content: "# Hello" },
  ]);
});

test("renderPresetList builds safe DOM nodes with textContent and never writes innerHTML", () => {
  const doc = createFakeDocument();
  const container = createFakeElement("div");
  const markerTitle = '<b data-preset-marker="1">Saved Preset</b>';
  const presets = [
    {
      id: 'custom-"1"',
      title: markerTitle,
      tag: 'Custom & "Special" <tag>',
      content: "# Saved",
    },
  ];

  let selected = null;
  renderPresetList(container, presets, "", (p) => {
    selected = p;
  }, doc);

  assert.equal(container.children.length, 1);
  const item = container.children[0];
  assert.equal(item.className, "preset-item");
  assert.equal(item.dataset.id, 'custom-"1"');
  assert.equal(item.children.length, 2);

  const [titleEl, tagEl] = item.children;
  assert.equal(titleEl.className, "preset-title");
  assert.equal(titleEl.textContent, markerTitle);
  assert.equal(titleEl.children.length, 0);

  assert.equal(tagEl.className, "preset-tag");
  assert.equal(tagEl.textContent, 'Custom & "Special" <tag>');
  assert.equal(tagEl.children.length, 0);

  item.click();
  assert.deepEqual(selected, presets[0]);
});

test("renderPresetList preserves exact filtering for special HTML characters", () => {
  const doc = createFakeDocument();
  const container = createFakeElement("div");
  const presets = [
    {
      id: "1",
      title: '<b data-preset-marker="1">Saved & "Quoted"</b>',
      tag: "Custom",
      content: "a",
    },
    {
      id: "2",
      title: "Normal Preset",
      tag: "Default",
      content: "b",
    },
  ];

  renderPresetList(container, presets, '<b data-preset-marker="1">', () => {}, doc);
  assert.equal(container.children.length, 1);
  assert.equal(container.children[0].dataset.id, "1");

  renderPresetList(container, presets, '& "quoted"', () => {}, doc);
  assert.equal(container.children.length, 1);
  assert.equal(container.children[0].dataset.id, "1");
});
