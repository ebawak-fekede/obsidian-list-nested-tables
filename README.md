# List Nested Tables

An experimental Obsidian plugin that displays sibling list items as a responsive grid. The source stays an ordinary Markdown list: the markers are not task checkboxes.

```markdown
- Sample garden
	- Which plants should go in the beds?
		- {3,col} Herbs
			- Plant basil in a sunny spot
		- Flowers
			- Leave room for the marigolds
		- Vegetables
			- Start peas along the trellis
	- Where should the tools go?
```

`{3,col}` takes three items total: the marked bullet and the next two consecutive siblings at the same indentation. Nested bullets stay with their parent and do not count. The layout fits as many of those columns as the pane allows, wrapping the rest; mobile uses one column. Consecutive legacy `{col}` markers still work. A counted group that runs out of siblings or hits another counted marker is left as a plain list.

## Status

**Experimental:** the grouping logic has automated tests, but the plugin has not yet been verified in a running Obsidian instance. Test on copies of notes before relying on it. Appearance and behavior may vary with Obsidian versions, themes, plugins, and mobile devices.

In Live Preview, click a cell (or focus it and press **Enter**) to open its source lines in Obsidian’s native editor below the grid. The columns stay in place while you type. Move the caret out of the cell’s source lines to refresh its preview. Obsidian handles editing, undo, and saves as usual. Source mode remains plain Markdown.

In both Reading view and Live Preview, use the chevron next to a column heading to collapse or expand its nested bullets. Folding does not change the Markdown file.

Current limitations:

- Blank lines between items or within their children end a Live Preview group; keep a group contiguous.
- The marker must appear at the beginning of a bullet's text and must be followed by a space.
- Code fences are ignored in the editor. Complex fenced blocks, multi-paragraph items, nested column groups, and interactions with other plugins are not yet comprehensively tested.
- Obsidian's editor can render and edit the source differently from reading view. Do not assume the two views behave identically without testing.

## Install with BRAT

1. Install and enable the BRAT community plugin.
2. In BRAT settings, choose **Add Beta plugin** and enter `ebawak-fekede/obsidian-list-nested-tables`.
3. Enable **Nested Column Lists** under Community plugins.
4. Use BRAT to check for plugin updates. This plugin is experimental; test it on a copy of a note first.

## Manual installation

1. Copy `main.js`, `manifest.json`, and `styles.css` into `<vault>/.obsidian/plugins/nested-column-lists/`.
2. Reload Obsidian, then enable **Nested Column Lists** in Community plugins. Community plugins must be enabled for the vault.
3. Add two or more consecutive `{col}` bullets under the same parent and test in reading view and Live Preview.

Download `main.js`, `manifest.json`, and `styles.css` from a GitHub release. `main.js` uses Obsidian and CodeMirror APIs supplied by Obsidian at runtime.

## Development

Run the grouping tests with Node.js:

```sh
npm ci
npm run build
npm test
```

The tests do not substitute for testing in Obsidian, especially editor rendering, accessibility, mobile behavior, and compatibility with other plugins.
