"use strict";

const { EditorState, Prec, Transaction } = require("@codemirror/state");
const { Decoration, EditorView, keymap } = require("@codemirror/view");
const { defaultKeymap, history, historyKeymap, indentWithTab } = require("@codemirror/commands");
const { markdown } = require("@codemirror/lang-markdown");
const { indentUnit } = require("@codemirror/language");
const { applyCellDraft } = require("./groups.cjs");

function editSelection(text, bulletIndex) {
  let offset = 0;
  for (const line of text.split("\n")) {
    if (/^[ \t]*[-+*](?:[ \t]+|$)/.test(line) && bulletIndex-- === 0) return offset + line.length;
    offset += line.length + 1;
  }
  return text.length;
}

function cellChange(doc, source, original, draft) {
  if (source.original !== original || doc.sliceString(source.from, source.to) !== original) {
    return { error: "The note changed while this cell was open. Copy your edits before closing it." };
  }
  const insert = applyCellDraft(source, draft);
  if (insert === null) {
    return { error: "Keep one heading bullet; indent its contents and avoid blank lines." };
  }
  return { change: insert === original ? null : { from: source.from, to: source.to, insert } };
}

const bullets = EditorView.decorations.compute(["doc"], state => {
  const highlights = [];
  const marker = Decoration.mark({ class: "ncl-edit-bullet" });
  for (let number = 1; number <= state.doc.lines; number++) {
    const line = state.doc.line(number);
    const match = /^([ \t]*)[-+*](?=[ \t]|$)/.exec(line.text);
    if (match) highlights.push(marker.range(line.from + match[1].length, line.from + match[0].length));
  }
  return Decoration.set(highlights);
});

function childOnEnter(view, usesTabs) {
  const { doc, selection } = view.state;
  const { from, to } = selection.main;
  if (from !== to || from !== doc.line(1).to) return false;
  const insert = usesTabs ? "\n\t- " : "\n  - ";
  view.dispatch({ changes: { from, insert }, selection: { anchor: from + insert.length }, userEvent: "input" });
  return true;
}

function openCellEditor(outer, row, bulletIndex, notify) {
  if (row.editor) return;
  const initial = row.source;
  const original = initial.original;
  const usesTabs = initial.indent.includes("\t") || /\n\t/.test(initial.text);
  const host = row.cell.createDiv({ cls: "ncl-inline-editor" });
  const height = row.preview.getBoundingClientRect().height;
  if (height) host.style.minBlockSize = `${height}px`;
  row.preview.hidden = true;

  function close(save, focus) {
    if (!row.editor) return true;
    if (save) {
      const draft = row.editor.state.doc.toString();
      if (draft !== initial.text) {
        const result = cellChange(outer.state.doc, row.source, original, draft);
        if (result.error) {
          notify(result.error);
          return false;
        }
        row.dispose();
        if (result.change) outer.dispatch({
          changes: result.change, annotations: Transaction.userEvent.of("input.ncl")
        });
      } else row.dispose();
    } else row.dispose();
    if (focus && row.cell.isConnected) row.cell.focus();
    return true;
  }

  row.editor = new EditorView({
    parent: host,
    state: EditorState.create({
      doc: initial.text, selection: { anchor: editSelection(initial.text, bulletIndex) },
      extensions: [
        markdown(), history(), bullets, EditorView.lineWrapping,
        indentUnit.of(usesTabs ? "\t" : "  "),
        EditorView.contentAttributes.of({ "aria-label": "Edit column Markdown" }),
        Prec.highest(keymap.of([
          { key: "Escape", run: () => close(false, true) },
          { key: "Mod-Enter", run: () => { close(true, true); return true; } },
          { key: "Enter", run: view => childOnEnter(view, usesTabs) }
        ])),
        keymap.of([indentWithTab, ...historyKeymap, ...defaultKeymap])
      ]
    })
  });
  const blur = () => queueMicrotask(() => {
    if (row.editor && host.isConnected && !host.contains(host.ownerDocument.activeElement)) close(true, false);
  });
  host.addEventListener("focusout", blur);
  for (const type of ["keydown", "keyup", "mousedown", "click"]) {
    host.addEventListener(type, event => event.stopPropagation());
  }
  row.dispose = () => {
    const editor = row.editor;
    row.editor = null;
    host.removeEventListener("focusout", blur);
    editor?.destroy();
    host.remove();
    row.preview.hidden = false;
  };
  row.editor.focus();
}

module.exports = { cellChange, editSelection, openCellEditor };
