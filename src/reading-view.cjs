"use strict";

const { groupSize, parseMarker } = require("./groups.cjs");
const { enableFold } = require("./folding.cjs");

function isListItem(item) {
  return item.tagName === "LI" && !item.classList.contains("ncl-container");
}

function markerInItem(item) {
  if (!isListItem(item)) return null;
  const { NodeFilter } = item.ownerDocument.defaultView ?? globalThis;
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
      if (!size || !items.slice(i, i + size).every(isListItem)) {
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

module.exports = { renderLists };
