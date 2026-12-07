import { defineConfig } from "vite-plus";

// Obsidian loads a CommonJS main.js from the plugin root. Never clean the
// root output directory: it also contains source files and user work.
export default defineConfig({
  pack: {
    entry: { main: "src/main.cjs" },
    format: ["cjs"],
    outDir: ".",
    clean: false,
    dts: false,
    platform: "neutral",
    target: "es2021",
    minify: true,
    deps: {
      neverBundle: ["obsidian", "electron", "@codemirror/state", "@codemirror/view"],
      onlyBundle: false
    },
    outputOptions: { entryFileNames: "main.js" }
  }
});
