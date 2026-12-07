"use strict";

const { Plugin, MarkdownRenderer, editorLivePreviewField, editorInfoField } = require("obsidian");
const { StateEffect, StateField } = require("@codemirror/state");
const { Decoration, EditorView, WidgetType } = require("@codemirror/view");
const { findGroups, groupSize, parseMarker, previewRuns } = require("./groups.cjs");
const { enableFold } = require("./folding.cjs");

const setFold = StateEffect.define();
const widgetRows = new WeakMap();

function markerInItem(item) {
  if (item.tagName !== "LI" || item.classList.contains("ncl-container")) return null;
  const walker = item.ownerDocument.createTreeWalker(item, NodeFilter.SHOW_TEXT, {
    acceptNode(node) {
      return node.nodeValue.trim() && node.parentElement?.closest("li") === item
        ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT;
    }
  });
  const node = walker.nextNode();
  if (!node) return null;
  const text = node.nodeValue.trimStart();
  const marker = parseMarker(text);
  return marker && { ...marker, remove: () => { node.nodeValue = text.slice(marker.length); } };
}

function renderLists(root) {
  for (const list of Array.from(root.querySelectorAll("ul:not(.ncl-group-list)")).reverse()) {
    const items = Array.from(list.children);
    const markers = items.map(markerInItem);
    for (let i = 0; i < items.length;) {
      const size = groupSize(markers, i);
      const itemsInGroup = items.slice(i, i + size);
      if (!size || itemsInGroup.some(item => item.tagName !== "LI" || item.classList.contains("ncl-container"))) {
        i++;
        continue;
      }
      const container = list.ownerDocument.createElement("li");
      container.className = "ncl-container";
      const frame = container.createDiv({ cls: "ncl-frame" });
      const grid = frame.createEl("ul", { cls: "ncl-grid ncl-group-list" });
      grid.classList.toggle("has-list-bullet", list.classList.contains("has-list-bullet"));
      grid.style.setProperty("--ncl-cols", String(size));
      items[i].before(container);
      for (let j = i; j < i + size; j++) {
        markers[j]?.remove();
        items[j].classList.add("ncl-cell");
        grid.appendChild(items[j]);
        enableFold(items[j]);
      }
      i += size;
    }
  }
}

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
      const edit = () => {
        view.dispatch({ selection: { anchor: row.source.editAt }, scrollIntoView: true });
        view.focus();
      };
      cell.addEventListener("click", event => {
        if (!event.target.closest("a, button, input")) edit();
      });
      cell.addEventListener("keydown", event => {
        if (event.target === cell && event.key === "Enter") {
          event.preventDefault();
          edit();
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
    row.cell.classList.toggle("ncl-cell-active", row.source.editing);
    // Keep the active preview steady while the native editor below it changes.
    if (row.source.text === row.renderingText ||
      (row.source.editing && row.renderingText !== null)) return;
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

module.exports = class NestedColumnLists extends Plugin {
  onload() {
    this.registerMarkdownPostProcessor(renderLists);
    const plugin = this;
    function decorations(state, groups = []) {
      const ranges = [];
      if (editorLivePreviewField && !state.field(editorLivePreviewField, false)) return Decoration.none;
      const path = (editorInfoField && state.field(editorInfoField, false)?.file?.path) ??
        plugin.app.workspace.getActiveFile()?.path ?? "";
      for (const group of groups) {
        const start = group.cells[0].from;
        const selection = state.selection.ranges;
        const cells = group.cells.map(cell => ({
          ...cell,
          editing: selection.some(range => range.from <= cell.to && range.to >= cell.from)
        }));
        ranges.push(Decoration.widget({
          block: true, side: -1,
          widget: new ColumnWidget(plugin, group.depth, cells, path)
        }).range(start));
        for (const run of previewRuns(group.cells, selection)) {
          const end = run[run.length - 1].to;
          if (end > run[0].from) {
            ranges.push(Decoration.replace({ block: true }).range(run[0].from, end));
          }
        }
      }
      return Decoration.set(ranges, true);
    }
    function build(state, previousGroups) {
      const enabled = editorLivePreviewField && state.field(editorLivePreviewField, false);
      const groups = enabled ? previousGroups ?? findGroups(state.doc) : undefined;
      return { groups, decorations: decorations(state, groups) };
    }
    this.registerEditorExtension([foldField, StateField.define({
      create: state => build(state),
      update(value, tr) {
        const modeChanged = editorLivePreviewField &&
          tr.startState.field(editorLivePreviewField, false) !== tr.state.field(editorLivePreviewField, false);
        if (modeChanged || tr.docChanged) return build(tr.state);
        return tr.selection ? build(tr.state, value.groups) : value;
      },
      provide: field => EditorView.decorations.from(field, value => value.decorations)
    })]);
  }
};
