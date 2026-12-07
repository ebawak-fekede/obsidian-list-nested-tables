"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const { createRequire } = require("node:module");
const { test } = require("node:test");
const vm = require("node:vm");
const { EditorState, StateField } = require("@codemirror/state");
const { history, undo } = require("@codemirror/commands");
const { findGroups } = require("../src/groups.cjs");
const { cellChange, editSelection } = require("../src/cell-editor.cjs");

test("Live Preview uses only one grid and source navigation does not duplicate it", () => {
  const livePreview = StateField.define({ create: () => true, update: value => value });
  const shim = {
    Plugin: class {
      app = { workspace: { getActiveFile: () => null } };
      registerMarkdownPostProcessor() {}
      registerEditorExtension(extension) { this.extension = extension; }
    },
    editorLivePreviewField: livePreview
  };
  function loadPluginModule(entry) {
    const localRequire = createRequire(entry);
    const module = { exports: {} };
    vm.runInNewContext(fs.readFileSync(entry, "utf8"), {
      module,
      require(name) {
        if (name === "obsidian") return shim;
        if (name === "./live-preview.cjs") return loadPluginModule(localRequire.resolve(name));
        return localRequire(name);
      }
    });
    return module.exports;
  }
  const Plugin = loadPluginModule(require.resolve("../src/main.cjs"));
  const plugin = new Plugin();
  plugin.onload();
  const doc = "- {3,col} Red\n- Blue\n  - Shade\n- Green\n- After";
  let state = EditorState.create({
    doc, selection: { anchor: doc.length }, extensions: [livePreview, plugin.extension, history()]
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
  const [, source] = findGroups(state.doc)[0].cells;
  const { change } = cellChange(state.doc, source, source.original, "- Blue\n  - Light shade");
  state = state.update({ changes: change }).state;
  const typed = ranges();
  assert.equal(typed[0].from, 0);
  assert.equal(typed[0].widget.cells.length, 3);
  assert.match(typed[0].widget.cells[1].text, /Light shade/);
  assert.equal(undo({ state, dispatch: tr => { state = tr.state; } }), true);
  assert.equal(state.doc.toString(), doc);
  state = state.update({ selection: { anchor: doc.indexOf("Shade") } }).state;
  assert.deepEqual(ranges(), []);
});

test("nested bullet click targets its line and a stale draft cannot overwrite edits", () => {
  const doc = EditorState.create({ doc: "- {2,col} Alpha\n  - Detail\n- Beta" }).doc;
  const [source] = findGroups(doc)[0].cells;
  assert.equal(editSelection(source.text, 0), "- Alpha".length);
  assert.equal(editSelection(source.text, 1), source.text.length);
  assert.ok(cellChange(doc, source, "old value", "- Edited").error);
  assert.ok(cellChange(doc, source, source.original, "- Edited\n- Other").error);
});
