"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const source = fs.readFileSync(path.join(__dirname, "../src/columns.cjs"), "utf8");
const context = {
  module: { exports: {} },
  require(name) {
    if (name === "obsidian") return { Plugin: class {} };
    if (name === "@codemirror/view") return { WidgetType: class {} };
    return {};
  }
};
vm.runInNewContext(source + "\nthis.findGroups = findGroups;", context);

function documentFor(text) {
  let offset = 0;
  const lines = text.split("\n").map(line => {
    const result = { text: line, from: offset, to: offset + line.length };
    offset += line.length + 1;
    return result;
  });
  return { lines: lines.length, line: n => lines[n - 1] };
}

const input = [
  "- Parent",
  "\t- Question",
  "\t\t- {col} Herbs",
  "\t\t\t- Benefit",
  "\t\t- {col} Flowers",
  "\t\t\t- Risk",
  "\t- Other",
  "```markdown",
  "- {col} Not a real group",
  "- {col} Still code",
  "```"
].join("\n");
const groups = context.findGroups(documentFor(input));
assert.equal(groups.length, 1);
assert.equal(groups[0].depth, 8);
assert.equal(groups[0].cells.length, 2);
assert.match(groups[0].cells[0], /Benefit/);
assert.match(groups[0].cells[1], /Risk/);
assert.equal(context.findGroups(documentFor("- {col} Single")).length, 0);
assert.equal(context.findGroups(documentFor("- {col} A\n- ordinary\n- {col} B")).length, 0);
console.log("Grouping tests passed.");
