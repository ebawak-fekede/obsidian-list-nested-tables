"use strict";

const { Plugin, MarkdownRenderer, editorLivePreviewField } = require("obsidian");
const { StateField, RangeSetBuilder } = require("@codemirror/state");
const { Decoration, WidgetType } = require("@codemirror/view");

const MARKER = /^\{col\}(?:\s+|$)/;
const MARKED_LINE = /^([ \t]*)[-+*] +\{col\}(?:\s+|$)/;

function columns(indent) {
  let width = 0;
  for (const char of indent) width += char === "\t" ? 4 - width % 4 : 1;
  return width;
}

function removeIndent(line, amount) {
  let i = 0, width = 0;
  while (i < line.length && width < amount && /[ \t]/.test(line[i])) {
    width += line[i] === "\t" ? 4 - width % 4 : 1;
    i++;
  }
  return line.slice(i);
}

// Find consecutive marked siblings and include their indented child lines.
function findGroups(doc) {
  const lines = [];
  for (let n = 1; n <= doc.lines; n++) lines.push(doc.line(n));
  // Do not interpret Markdown examples inside fenced code blocks as lists.
  let fence = null;
  const inFence = lines.map(line => {
    const marker = /^[ \t]*(`{3,}|~{3,})/.exec(line.text);
    if (marker) {
      if (!fence) fence = { char: marker[1][0], length: marker[1].length };
      else if (marker[1][0] === fence.char && marker[1].length >= fence.length) fence = null;
      return true;
    }
    return !!fence;
  });
  const groups = [];
  for (let i = 0; i < lines.length;) {
    if (inFence[i]) { i++; continue; }
    const first = MARKED_LINE.exec(lines[i].text);
    if (!first) { i++; continue; }
    const depth = columns(first[1]);
    const start = i, cells = [];
    let j = i;
    while (j < lines.length) {
      const match = MARKED_LINE.exec(lines[j].text);
      if (!match || columns(match[1]) !== depth) break;
      const cell = [removeIndent(lines[j].text, depth).replace(/^([-+*] +)\{col\}(?:\s+|$)/, "$1")];
      j++;
      while (j < lines.length) {
        const text = lines[j].text;
        if (!text.trim()) break;
        const leading = /^[ \t]*/.exec(text)[0];
        if (columns(leading) <= depth) break;
        cell.push(removeIndent(text, depth));
        j++;
      }
      cells.push(cell.join("\n"));
    }
    if (cells.length >= 2) {
      groups.push({ from: lines[start].from, to: lines[j - 1].to, depth, cells });
    }
    i = Math.max(j, i + 1);
  }
  return groups;
}

function removeMarker(li) {
  const walker = document.createTreeWalker(li, NodeFilter.SHOW_TEXT, {
    acceptNode(node) {
      const nested = node.parentElement && node.parentElement.closest("ul, ol");
      return nested && nested !== li.parentElement ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT;
    }
  });
  const node = walker.nextNode();
  if (!node) return false;
  const match = /^(\s*)\{col\}(?:\s+|$)/.exec(node.nodeValue);
  if (!match) return false;
  node.nodeValue = node.nodeValue.slice(match[0].length);
  return true;
}

function isMarked(li) {
  const clone = li.cloneNode(true);
  return removeMarker(clone);
}

class ColumnWidget extends WidgetType {
  constructor(plugin, group, path) {
    super();
    this.plugin = plugin;
    this.group = group;
    this.path = path;
  }
  eq(other) {
    return this.group.from === other.group.from &&
      this.group.depth === other.group.depth &&
      this.path === other.path &&
      JSON.stringify(this.group.cells) === JSON.stringify(other.group.cells);
  }
  toDOM(view) {
    const grid = document.createElement("div");
    grid.className = "ncl-grid ncl-editor-grid markdown-rendered";
    grid.style.setProperty("--ncl-indent-level", String(this.group.depth / 4));
    grid.tabIndex = 0;
    grid.setAttribute("aria-label", "Column list. Activate to edit.");
    for (const text of this.group.cells) {
      const cell = grid.createDiv({ cls: "ncl-cell" });
      MarkdownRenderer.render(this.plugin.app, text, cell, this.path, this.plugin);
    }
    const edit = () => {
      view.dispatch({ selection: { anchor: this.group.from }, scrollIntoView: true });
      view.focus();
    };
    grid.addEventListener("click", event => {
      if (!event.target.closest("a, button, input")) edit();
    });
    grid.addEventListener("keydown", event => {
      if (event.key === "Enter" || event.key === " ") { event.preventDefault(); edit(); }
    });
    return grid;
  }
  ignoreEvent() { return false; }
}

module.exports = class NestedColumnLists extends Plugin {
  onload() {
    this.registerMarkdownPostProcessor((root) => {
      const lists = Array.from(root.querySelectorAll("ul")).reverse();
      for (const list of lists) {
        const children = Array.from(list.children);
        for (let i = 0; i < children.length;) {
          if (children[i].tagName !== "LI" || !isMarked(children[i])) { i++; continue; }
          const group = [];
          while (i < children.length && children[i].tagName === "LI" && isMarked(children[i])) {
            group.push(children[i++]);
          }
          if (group.length < 2) continue;
          const container = document.createElement("li");
          container.className = "ncl-container";
          const grid = container.createDiv({ cls: "ncl-grid" });
          group[0].before(container);
          for (const item of group) {
            removeMarker(item);
            const cell = grid.createDiv({ cls: "ncl-cell" });
            const ul = document.createElement("ul");
            cell.appendChild(ul);
            ul.appendChild(item);
          }
        }
      }
    });

    const plugin = this;
    function decorations(state) {
      const builder = new RangeSetBuilder();
      if (!state.field(editorLivePreviewField, false)) return builder.finish();
      const ranges = state.selection.ranges;
      const path = plugin.app.workspace.getActiveFile()?.path || "";
      for (const group of findGroups(state.doc)) {
        if (ranges.some(range => range.from <= group.to && range.to >= group.from)) continue;
        builder.add(group.from, group.to, Decoration.replace({
          block: true,
          widget: new ColumnWidget(plugin, group, path)
        }));
      }
      return builder.finish();
    }
    this.registerEditorExtension(StateField.define({
      create: decorations,
      update(value, transaction) {
        return transaction.docChanged || transaction.selection ? decorations(transaction.state) : value;
      },
      provide: field => require("@codemirror/view").EditorView.decorations.from(field)
    }));
  }
};
