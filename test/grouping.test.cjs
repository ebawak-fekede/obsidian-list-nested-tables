"use strict";

const assert = require("node:assert/strict");
const { applyCellDraft, findGroups, groupSize, parseMarker } = require("../src/groups.cjs");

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
const groups = findGroups(documentFor(input));
assert.equal(groups.length, 1);
assert.equal(groups[0].depth, 8);
assert.equal(groups[0].cells.length, 2);
assert.match(groups[0].cells[0].text, /Benefit/);
assert.match(groups[0].cells[1].text, /Risk/);
assert.equal(findGroups(documentFor("- {col} Single")).length, 0);
assert.equal(findGroups(documentFor("- {col} A\n- ordinary\n- {col} B")).length, 0);
const countedInput = [
  "- Parent",
  "\t- Question",
  "\t\t- {3,col} Herbs",
  "\t\t\t- ",
  "\t\t- Flowers",
  "\t\t\t- ",
  "\t\t- Vegetables",
  "\t\t\t- ",
  "\t\t- Watering schedule"
].join("\n");
const [counted] = findGroups(documentFor(countedInput));
assert.deepEqual(counted.cells.map(cell => cell.text), ["- Herbs\n\t- ", "- Flowers\n\t- ", "- Vegetables\n\t- "]);
const [left, middle] = counted.cells;
assert.equal(countedInput.slice(left.from, left.to), left.original);
assert.equal(applyCellDraft(left, "- Basil\n  - New leaf"), "\t\t- {3,col} Basil\n\t\t  - New leaf");
assert.equal(applyCellDraft(middle, "- Roses\n\t- "), "\t\t- Roses\n\t\t\t- ");
assert.equal(applyCellDraft(left, "- Basil\n- Another sibling"), null);
assert.equal(applyCellDraft(left, left.text), left.original);
assert.equal(findGroups(documentFor("- {3,col} A\n  - A child\n- B")).length, 0);
assert.equal(findGroups(documentFor("- {2,col} A\n\n# Heading\n- B")).length, 0);
assert.equal(findGroups(documentFor("- {2,col} A\n- {2,col} B\n- C")).length, 1);
assert.equal(groupSize(["{4,col} A", "B", "C"].map(parseMarker), 0), 0);
assert.equal(groupSize(["{2,col} A", "B", "C"].map(parseMarker), 0), 2);
console.log("Grouping tests passed.");
