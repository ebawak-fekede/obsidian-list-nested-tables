"use strict";

const assert = require("node:assert/strict");
const { test } = require("node:test");
const { enableFold } = require("../src/folding.cjs");

function element(tagName) {
  const attributes = new Map();
  const listeners = new Map();
  const classes = new Set();
  return {
    tagName, attributes, listeners, classes, children: [],
    prepend(child) { this.children.unshift(child); },
    setAttribute(name, value) { attributes.set(name, value); },
    addEventListener(name, callback) { listeners.set(name, callback); },
    classList: {
      add(name) { classes.add(name); },
      toggle(name, on) { if (on) classes.add(name); else classes.delete(name); }
    },
    matches() { return ["OL", "UL"].includes(tagName); },
    ownerDocument: { createElement: name => element(name.toUpperCase()) }
  };
}

test("column header toggles only the nested list and reports its state", () => {
  const item = element("LI");
  const title = element("P");
  const childList = element("UL");
  item.children.push(title, childList);
  const changes = [];
  enableFold(item, false, folded => changes.push(folded));
  const [button] = title.children;
  assert.equal(button.attributes.get("aria-expanded"), "true");
  assert.ok(childList.classes.has("ncl-fold-target"));
  assert.ok(!title.classes.has("ncl-fold-target"));
  button.listeners.get("click")({ stopPropagation() {} });
  assert.equal(button.attributes.get("aria-expanded"), "false");
  assert.ok(item.classes.has("ncl-folded"));
  button.listeners.get("click")({ stopPropagation() {} });
  assert.deepEqual(changes, [true, false]);
});
