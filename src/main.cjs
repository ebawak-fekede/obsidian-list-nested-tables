"use strict";

const { Plugin } = require("obsidian");
const { renderLists } = require("./reading-view.cjs");
const { createLivePreviewExtension } = require("./live-preview.cjs");

module.exports = class NestedColumnLists extends Plugin {
  onload() {
    this.registerMarkdownPostProcessor(renderLists);
    this.registerEditorExtension(createLivePreviewExtension(this));
  }
};
