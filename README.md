# List Nested Tables

An experimental Obsidian plugin that displays consecutive `{col}` list items as a responsive two-column grid. The source stays an ordinary Markdown list: the markers are not task checkboxes.

```markdown
- Sample garden
	- Which plants should go in the beds?
		- {col} Herbs
			- Plant basil in a sunny spot
		- {col} Flowers
			- Leave room for the marigolds
	- Where should the tools go?
```

Groups must contain at least two consecutive marked siblings at the same indentation level. Their nested bullets stay with their parent. The grid falls back to one column on screens 700px wide or narrower.

## Status

**Experimental:** the grouping logic has automated tests, but the plugin has not yet been verified in a running Obsidian instance. Test on copies of notes before relying on it. Appearance and behavior may vary with Obsidian versions, themes, plugins, and mobile devices.

In Live Preview, the plugin replaces a group with a rendered widget when the cursor is outside it. Activate the widget to return to the underlying Markdown for editing. Source mode remains plain Markdown. Reading view transforms the rendered list without changing the file.

Current limitations:

- Blank lines between marked items or within their children end a Live Preview group; keep a group contiguous.
- The marker must appear at the beginning of a bullet's text and must be followed by a space.
- Code fences are ignored in the editor. Complex fenced blocks, multi-paragraph items, nested column groups, and interactions with other plugins are not yet comprehensively tested.
- Grids are two columns on wider screens, with additional items flowing into subsequent rows.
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
