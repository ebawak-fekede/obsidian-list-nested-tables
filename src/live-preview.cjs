"use strict";

const { MarkdownRenderer, Notice, editorLivePreviewField, editorInfoField } = require("obsidian");
const { StateEffect, StateField } = require("@codemirror/state");
const { Decoration, EditorView, WidgetType } = require("@codemirror/view");
const { findGroups } = require("./groups.cjs");
const { enableFold } = require("./folding.cjs");
const { openCellEditor } = require("./cell-editor.cjs");

const setFold = StateEffect.define();
const widgetRows = new WeakMap();

class ColumnWidget extends WidgetType {
  constructor(plugin, depth, cells, path) {
    super();
    Object.assign(this, { plugin, depth, cells, path });
  }

  eq(other) {
    return this.depth === other.depth && this.path === other.path &&
      JSON.stringify(this.cells) === JSON.stringify(other.cells);
  }

  toDOM(view) {
    const frame = view.dom.ownerDocument.createElement("div");
    frame.className = "ncl-frame ncl-editor-frame";
    frame.style.setProperty("--ncl-indent-level", String(this.depth / 4));
    const grid = frame.createDiv({ cls: "ncl-grid markdown-rendered" });
    grid.style.setProperty("--ncl-cols", String(this.cells.length));
    const rows = [];
    for (const source of this.cells) {
      const cell = grid.createDiv({ cls: "ncl-cell" });
      cell.tabIndex = 0;
      cell.setAttribute("aria-label", "Column cell. Press Enter to edit Markdown.");
      const preview = cell.createDiv({ cls: "ncl-cell-preview" });
      const row = { source, cell, preview, path: this.path, job: 0, renderingText: null };
      rows.push(row);
      const edit = index => openCellEditor(view, row, index, message => new Notice(message));
      cell.addEventListener("click", event => {
        if (event.target.closest("a, button, input, .ncl-inline-editor")) return;
        const item = event.target.closest("li");
        const index = Array.from(preview.querySelectorAll("li:not(.ncl-container)")).indexOf(item);
        edit(Math.max(index, 0));
      });
      cell.addEventListener("keydown", event => {
        if (event.target === cell && event.key === "Enter") {
          event.preventDefault();
          edit(0);
        }
      });
    }
    widgetRows.set(frame, rows);
    for (const row of rows) this.updateRow(view, row);
    return frame;
  }

  updateDOM(frame, view) {
    const rows = widgetRows.get(frame);
    if (!rows || rows.length !== this.cells.length || rows[0].path !== this.path) return false;
    frame.style.setProperty("--ncl-indent-level", String(this.depth / 4));
    for (let i = 0; i < rows.length; i++) {
      const row = rows[i];
      row.source = this.cells[i];
      this.updateRow(view, row);
    }
    return true;
  }

  updateRow(view, row) {
    if (row.editor || row.source.text === row.renderingText) return;
    row.renderingText = row.source.text;
    const stage = row.preview.ownerDocument.createElement("div");
    const job = ++row.job;
    void MarkdownRenderer.render(this.plugin.app, row.renderingText, stage, this.path, this.plugin).then(() => {
      if (row.job !== job) return;
      const item = stage.querySelector("ul > li");
      if (item) {
        enableFold(item, view.state.field(foldField, false)?.has(row.source.from) ?? false, folded =>
          view.dispatch({ effects: setFold.of({ pos: row.source.from, folded }) })
        );
      }
      row.preview.replaceChildren(...stage.childNodes);
    }).catch(error => console.error("Could not render a column cell", error));
  }

  destroy(frame) {
    for (const row of widgetRows.get(frame) ?? []) {
      if (row.editor && row.editor.state.doc.toString() !== row.renderingText) {
        new Notice("The column closed before its draft could be saved.");
      }
      row.dispose?.();
      row.job++;
    }
    widgetRows.delete(frame);
  }

  ignoreEvent() { return true; }
}

const foldField = StateField.define({
  create: () => new Set(),
  update(folded, tr) {
    let next = tr.docChanged
      ? new Set(Array.from(folded, pos => tr.changes.mapPos(pos, 1))) : folded;
    for (const effect of tr.effects) {
      if (!effect.is(setFold)) continue;
      if (next === folded) next = new Set(folded);
      if (effect.value.folded) next.add(effect.value.pos);
      else next.delete(effect.value.pos);
    }
    return next;
  }
});

function createLivePreviewExtension(plugin) {
    function decorations(state, groups = []) {
      const ranges = [];
      if (editorLivePreviewField && !state.field(editorLivePreviewField, false)) return Decoration.none;
      const path = (editorInfoField && state.field(editorInfoField, false)?.file?.path) ??
        plugin.app.workspace.getActiveFile()?.path ?? "";
      for (const group of groups) {
        const start = group.cells[0].from;
        const end = group.cells[group.cells.length - 1].to;
        // An outer editor selection (e.g. by keyboard) leaves the source
        // available for structural changes, without showing a duplicate grid.
        if (state.selection.ranges.some(range => range.from <= end && range.to >= start)) continue;
        ranges.push(Decoration.widget({
          block: true, side: -1,
          widget: new ColumnWidget(plugin, group.depth, group.cells, path)
        }).range(start));
        ranges.push(Decoration.replace({ block: true }).range(start, end));
      }
      return Decoration.set(ranges, true);
    }
    function build(state, previousGroups) {
      const enabled = editorLivePreviewField && state.field(editorLivePreviewField, false);
      const groups = enabled ? previousGroups ?? findGroups(state.doc) : undefined;
      return { groups, decorations: decorations(state, groups) };
    }
    return [foldField, StateField.define({
      create: state => build(state),
      update(value, tr) {
        const modeChanged = editorLivePreviewField &&
          tr.startState.field(editorLivePreviewField, false) !== tr.state.field(editorLivePreviewField, false);
        if (modeChanged || tr.docChanged) return build(tr.state);
        return tr.selection ? build(tr.state, value.groups) : value;
      },
      provide: field => EditorView.decorations.from(field, value => value.decorations)
    })];
}

module.exports = { createLivePreviewExtension };
