"use strict";

function enableFold(item, folded = false, onToggle = () => {}) {
  const children = Array.from(item.children).filter(child => child.matches("ul, ol, .el-ul, .el-ol"));
  if (!children.length) return;
  const button = item.ownerDocument.createElement("button");
  button.type = "button";
  button.className = "ncl-fold";
  const heading = Array.from(item.children).find(child => child.tagName === "P") ?? item;
  heading.prepend(button);
  for (const child of children) child.classList.add("ncl-fold-target");
  const refresh = () => {
    button.setAttribute("aria-expanded", String(!folded));
    button.setAttribute("aria-label", folded ? "Expand nested bullets" : "Collapse nested bullets");
    item.classList.toggle("ncl-folded", folded);
  };
  button.addEventListener("click", event => {
    event.stopPropagation();
    folded = !folded;
    refresh();
    onToggle(folded);
  });
  refresh();
}

module.exports = { enableFold };
