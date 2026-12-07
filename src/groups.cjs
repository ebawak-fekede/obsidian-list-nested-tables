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
      const titleAt = row.bullet[0].length + (row.marker?.length ?? 0);
      const body = [row.bullet[2] + " " + start.text.slice(titleAt)];
      const childStart = j + 1;
      j++;
      while (j < lines.length && lines[j].line.text.trim() && lines[j].depth > depth) {
        body.push(removeIndent(lines[j].line.text, depth));
        j++;
      }
      markers.push(row.marker);
      cells.push({
        from: start.from, to: lines[j - 1].line.to,
        prefix: start.text.slice(0, titleAt), indent: row.bullet[1],
        text: body.join("\n"),
        original: [start.text, ...lines.slice(childStart, j).map(entry => entry.line.text)].join("\n")
      });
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

// A cell draft may edit its own bullet and descendants, never a sibling.
function applyCellDraft(source, draft) {
  if (draft === source.text) return source.original;
  const [heading, ...children] = draft.split("\n");
  const title = /^[-+*](?: (.*)|$)/.exec(heading);
  if (!title || (!title[1] && !children.length)) return null;
  if (children.some(line => !line.trim() || columns(/^[ \t]*/.exec(line)[0]) < 2)) return null;
  const [originalHeading, ...originalChildren] = source.original.split("\n");
  const [oldHeading, ...oldChildren] = source.text.split("\n");
  let leading = 0, trailing = 0;
  while (leading < children.length && children[leading] === oldChildren[leading]) leading++;
  while (trailing < Math.min(children.length, oldChildren.length) - leading &&
    children[children.length - 1 - trailing] === oldChildren[oldChildren.length - 1 - trailing]) trailing++;
  const nextHeading = heading === oldHeading ? originalHeading :
    source.prefix + (/[ \t]$/.test(source.prefix) ? "" : " ") + (title[1] ?? "");
  const nextChildren = children.map((line, i) => {
    if (i < leading) return originalChildren[i];
    if (i >= children.length - trailing) return originalChildren[oldChildren.length - children.length + i];
    return source.indent + line;
  });
  return [nextHeading, ...nextChildren].join("\n");
}

module.exports = { applyCellDraft, findGroups, groupSize, parseMarker };
