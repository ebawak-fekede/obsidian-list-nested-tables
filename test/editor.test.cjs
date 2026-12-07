"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const { createRequire } = require("node:module");
const { test } = require("node:test");
const vm = require("node:vm");
const { EditorState, StateField } = require("@codemirror/state");

test("editing a cell keeps one grid at the same anchor and reveals only its source", () => {
  const livePreview = StateField.define({ create: () => true, update: value => value });
  const entry = require.resolve("../src/columns.cjs");
  const localRequire = createRequire(entry);
  const shim = {
    Plugin: class {
      app = { workspace: { getActiveFile: () => null } };
      registerMarkdownPostProcessor() {}
      registerEditorExtension(extension) { this.extension = extension; }
    },
    editorLivePreviewField: livePreview
  };
  const sandbox = {
    require: name => name === "obsidian" ? shim : localRequire(name),
    module: { exports: {} }
  };
  vm.runInNewContext(fs.readFileSync(entry, "utf8"), sandbox);
  const plugin = new sandbox.module.exports();
  plugin.onload();
  const doc = "- {3,col} Red\n- Blue\n  - Shade\n- Green\n- After";
  let state = EditorState.create({
    doc, selection: { anchor: doc.length }, extensions: [livePreview, plugin.extension]
  });
  const field = plugin.extension[1];
  function ranges() {
    const result = [];
    state.field(field).decorations.between(0, state.doc.length, (from, to, value) => {
      result.push({ from, to, widget: value.spec.widget });
    });
    return result;
  }
  const initial = ranges();
  assert.equal(initial.length, 2);
  assert.equal(initial[0].from, 0);
  assert.equal(initial[0].to, 0);
  assert.equal(initial[0].widget.cells.length, 3);
  const anchor = doc.indexOf("Shade");
  state = state.update({ selection: { anchor } }).state;
  const editing = ranges();
  assert.equal(editing.length, 3);
  assert.deepEqual(Array.from(editing[0].widget.cells, cell => cell.editing), [false, true, false]);
  assert.equal(editing[0].from, initial[0].from);
  assert.ok(editing.slice(1).every(range => anchor < range.from || anchor > range.to));
  state = state.update({ changes: { from: anchor, insert: "Light " } }).state;
  const typed = ranges();
  assert.equal(typed[0].from, 0);
  assert.equal(typed[0].widget.cells.length, 3);
  assert.match(typed[0].widget.cells[1].text, /Light Shade/);
});
