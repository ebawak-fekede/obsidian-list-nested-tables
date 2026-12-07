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
    const start = i, cells = [], sources = [];
    let j = i;
    while (j < lines.length) {
      const match = MARKED_LINE.exec(lines[j].text);
      if (!match || columns(match[1]) !== depth) break;
      const cellStart = j;
      const firstLine = lines[cellStart];
      const prefix = firstLine.text.match(/^[ \t]*[-+*] +\{col\}/)[0];
      const bullet = prefix.slice(match[1].length).replace(/\{col\}$/, "");
      const title = firstLine.text.slice(match[0].length);
      const children = [];
      j++;
      while (j < lines.length) {
        const text = lines[j].text;
        if (!text.trim()) break;
        const leading = /^[ \t]*/.exec(text)[0];
        if (columns(leading) <= depth) break;
        children.push(removeIndent(text, depth));
        j++;
      }
      cells.push([bullet + title, ...children].join("\n"));
      sources.push({
        from: firstLine.from, to: lines[j - 1].to, prefix,
        indent: match[1], draft: [title, ...children].join("\n"),
        original: lines.slice(cellStart, j).map(line => line.text).join("\n")
      });
    }
    if (cells.length >= 2) {
      groups.push({ from: lines[start].from, to: lines[j - 1].to, depth, cells, sources });
    }
    i = Math.max(j, i + 1);
  }
  return groups;
}

function serializeCell(source, text) {
  const [title, ...lines] = text.split("\n");
  const children = lines.filter(line => line.trim()).map(line =>
    source.indent + (columns(/^[ \t]*/.exec(line)[0]) >= 2 ? line : "\t" + line)
  );
  return [`${source.prefix} ${title.trimStart()}`, ...children].join("\n");
}

function editableCell(view, cell, source) {
  cell.tabIndex = 0;
  cell.setAttribute("aria-label", "Column cell. Press Enter to edit.");
  const open = () => {
    if (cell.classList.contains("ncl-editing")) return;
    const { original } = source;
    if (view.state.doc.sliceString(source.from, source.to) !== original) return;
    cell.classList.add("ncl-editing");
    const field = cell.createEl("textarea", { cls: "ncl-cell-input" });
    field.value = source.draft;
    field.setAttribute("aria-label", "Edit column Markdown. Control or Command plus Enter saves; Escape cancels.");
    const resize = () => { field.rows = Math.max(2, field.value.split("\n").length); };
    resize();
    field.addEventListener("input", resize);
    let closed = false;
    const finish = (save, returnFocus = false) => {
      if (closed) return;
      closed = true;
      const next = serializeCell(source, field.value);
      const changed = save && field.value !== source.draft && next !== original;
      field.remove();
      cell.classList.remove("ncl-editing");
      if (changed && view.state.doc.sliceString(source.from, source.to) === original) {
        view.dispatch({ changes: { from: source.from, to: source.to, insert: next } });
      }
      if (returnFocus) {
        if (cell.isConnected) cell.focus();
        else view.focus();
      }
    };
    field.addEventListener("blur", () => finish(true));
    field.addEventListener("keydown", event => {
      if (event.key === "Escape" || (event.key === "Enter" && (event.ctrlKey || event.metaKey))) {
        event.preventDefault();
        event.stopPropagation();
        finish(event.key !== "Escape", true);
      }
    });
    field.focus();
    field.setSelectionRange(0, 0);
  };
  cell.addEventListener("click", event => {
    if (!event.target.closest("a, button, input, textarea")) open();
  });
  cell.addEventListener("keydown", event => {
    if (event.target === cell && event.key === "Enter") {
      event.preventDefault();
      open();
    }
  });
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
      JSON.stringify(this.group.sources) === JSON.stringify(other.group.sources);
  }
  toDOM(view) {
    const frame = document.createElement("div");
    frame.className = "ncl-frame ncl-editor-frame";
    frame.style.setProperty("--ncl-indent-level", String(this.group.depth / 4));
    const grid = frame.createDiv({ cls: "ncl-grid markdown-rendered" });
    for (const [index, text] of this.group.cells.entries()) {
      const cell = grid.createDiv({ cls: "ncl-cell" });
      const preview = cell.createDiv({ cls: "ncl-cell-preview" });
      MarkdownRenderer.render(this.plugin.app, text, preview, this.path, this.plugin);
      editableCell(view, cell, this.group.sources[index]);
    }
    return frame;
  }
  ignoreEvent() { return true; }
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
          const frame = container.createDiv({ cls: "ncl-frame" });
          // Keep the original list items as grid cells. One list per cell
          // introduced an extra level of indentation and duplicate bullets.
          const grid = document.createElement("ul");
          grid.className = "ncl-grid ncl-group-list";
          grid.classList.toggle("has-list-bullet", list.classList.contains("has-list-bullet"));
          frame.appendChild(grid);
          group[0].before(container);
          for (const item of group) {
            removeMarker(item);
            item.classList.add("ncl-cell");
            grid.appendChild(item);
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
