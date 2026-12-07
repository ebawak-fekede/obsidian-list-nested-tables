"use strict";

const { Plugin, MarkdownRenderer, editorLivePreviewField, editorInfoField } = require("obsidian");
const { StateField, RangeSetBuilder } = require("@codemirror/state");
const { Decoration, EditorView, WidgetType } = require("@codemirror/view");
const { findGroups, groupSize, parseMarker, previewRuns } = require("./groups.cjs");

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
    for (const source of this.cells) {
      const cell = grid.createDiv({ cls: "ncl-cell" });
      cell.tabIndex = 0;
      cell.setAttribute("aria-label", "Column cell. Press Enter to edit Markdown.");
      const preview = cell.createDiv({ cls: "ncl-cell-preview" });
      void MarkdownRenderer.render(this.plugin.app, source.text, preview, this.path, this.plugin);
      const edit = () => {
        view.dispatch({ selection: { anchor: source.editAt }, scrollIntoView: true });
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
    return frame;
  }

  ignoreEvent() { return true; }
}

module.exports = class NestedColumnLists extends Plugin {
  onload() {
    this.registerMarkdownPostProcessor(renderLists);
    const plugin = this;
    function decorations(state, groups = []) {
      const builder = new RangeSetBuilder();
      if (editorLivePreviewField && !state.field(editorLivePreviewField, false)) return builder.finish();
      const path = (editorInfoField && state.field(editorInfoField, false)?.file?.path) ??
        plugin.app.workspace.getActiveFile()?.path ?? "";
      for (const group of groups) {
        for (const cells of previewRuns(group.cells, state.selection.ranges)) {
          builder.add(cells[0].from, cells[cells.length - 1].to, Decoration.replace({
            block: true,
            widget: new ColumnWidget(plugin, group.depth, cells, path)
          }));
        }
      }
      return builder.finish();
    }
    function build(state, previousGroups) {
      const enabled = editorLivePreviewField && state.field(editorLivePreviewField, false);
      const groups = enabled ? previousGroups ?? findGroups(state.doc) : undefined;
      return { groups, decorations: decorations(state, groups) };
    }
    this.registerEditorExtension(StateField.define({
      create: state => build(state),
      update(value, tr) {
        const modeChanged = editorLivePreviewField &&
          tr.startState.field(editorLivePreviewField, false) !== tr.state.field(editorLivePreviewField, false);
        if (modeChanged || tr.docChanged) return build(tr.state);
        return tr.selection ? build(tr.state, value.groups) : value;
      },
      provide: field => EditorView.decorations.from(field, value => value.decorations)
    }));
  }
};
