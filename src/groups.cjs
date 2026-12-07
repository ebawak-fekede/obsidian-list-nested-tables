"use strict";

const BULLET = /^([ \t]*)([-+*])(?:[ \t]+|$)/;
const MARKER = /^\{(?:(\d+),)?col\}(?:[ \t]+|$)/;

function parseMarker(text) {
  const match = MARKER.exec(text);
  if (!match) return null;
  const count = match[1] === undefined ? null : Number(match[1]);
  return { count, length: match[0].length };
}

function groupSize(markers, start) {
  const first = markers[start];
  if (!first) return 0;
  if (first.count === null) {
    let end = start + 1;
    while (end < markers.length && markers[end]?.count === null) end++;
    return end - start >= 2 ? end - start : 0;
  }
  const count = first.count;
  if (!Number.isSafeInteger(count) || count < 2 || count > markers.length - start) return 0;
  for (let i = start + 1; i < start + count; i++) {
    if (markers[i] && markers[i].count !== null) return 0;
  }
  return count;
}

function columns(indent) {
  let width = 0;
  for (const char of indent) width += char === "\t" ? 4 - width % 4 : 1;
  return width;
}

function removeIndent(line, amount) {
  const indent = /^[ \t]*/.exec(line)[0];
  if (indent.startsWith("\t".repeat(amount / 4)) && amount % 4 === 0) {
    return line.slice(amount / 4);
  }
  return " ".repeat(Math.max(0, columns(indent) - amount)) + line.slice(indent.length);
}

function findGroups(doc) {
  const lines = [];
  let fence = null;
  for (let n = 1; n <= doc.lines; n++) {
    const line = doc.line(n);
    const delimiter = /^[ \t]*(`{3,}|~{3,})(.*)$/.exec(line.text);
    const blocked = Boolean(fence || delimiter);
    if (delimiter) {
      if (!fence) fence = delimiter[1];
      else if (delimiter[1][0] === fence[0] &&
        delimiter[1].length >= fence.length && !delimiter[2].trim()) fence = null;
    }
    const bullet = blocked ? null : BULLET.exec(line.text);
    lines.push({
      line, bullet, marker: bullet ? parseMarker(line.text.slice(bullet[0].length)) : null,
      depth: columns(/^[ \t]*/.exec(line.text)[0])
    });
  }

  const groups = [];
  for (let i = 0; i < lines.length;) {
    const { marker, depth } = lines[i];
    if (!marker || (marker.count !== null &&
      (!Number.isSafeInteger(marker.count) || marker.count < 2))) {
      i++;
      continue;
    }
    const cells = [], markers = [];
    let j = i;
    while (j < lines.length && (marker.count === null || cells.length < marker.count)) {
      const row = lines[j];
      if (!row.bullet || row.depth !== depth ||
        (j !== i && (marker.count === null ? row.marker?.count !== null : row.marker?.count != null))) break;
      const start = row.line;
      const editAt = row.bullet[0].length + (row.marker?.length ?? 0);
      const body = [row.bullet[2] + " " + start.text.slice(editAt)];
      j++;
      while (j < lines.length && lines[j].line.text.trim() && lines[j].depth > depth) {
        body.push(removeIndent(lines[j].line.text, depth));
        j++;
      }
      markers.push(row.marker);
      cells.push({ from: start.from, to: lines[j - 1].line.to, editAt: start.from + editAt, text: body.join("\n") });
    }
    const count = groupSize(markers, 0);
    if (count) {
      groups.push({ depth, cells });
      i = j;
    } else {
      i++;
    }
  }
  return groups;
}

// CodeMirror keeps the selected source lines editable. Replace contiguous
// runs on either side, never a range that intersects the native selection.
function previewRuns(cells, selections) {
  const runs = [];
  let current = null;
  for (const cell of cells) {
    if (selections.some(range => range.from <= cell.to && range.to >= cell.from)) {
      current = null;
    } else {
      if (!current) runs.push(current = []);
      current.push(cell);
    }
  }
  return runs;
}

module.exports = { findGroups, groupSize, parseMarker, previewRuns };
