# Nested Column Lists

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

In Live Preview, click a bullet (or focus a cell and press **Enter**) to edit Markdown inside that cell. Nothing opens below the grid. **Click away** or press **Ctrl/Cmd+Enter** to apply the edit to the note; **Esc** cancels. The cell has its own undo while editing, and the applied edit can be undone in the note. Keep one heading bullet and indent the bullets below it. For structural changes such as adding or removing columns, use Source mode.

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
pnpm install --frozen-lockfile
pnpm build
pnpm test
```

The tests do not substitute for testing in Obsidian, especially editor rendering, accessibility, mobile behavior, and compatibility with other plugins.

Use Node.js 24 and the pnpm version pinned in `package.json`. Vite+ packages the plugin as `main.js`; `pnpm dev` rebuilds on file changes.

- `src/main.cjs` registers the plugin and its view extensions.
- `src/groups.cjs` parses list groups and maps cell drafts back to the note.
- `src/reading-view.cjs` lays out rendered lists.
- `src/live-preview.cjs` manages widgets and document ranges; `src/cell-editor.cjs` handles in-cell editing.
- `src/folding.cjs` provides the shared collapse control.

Obsidian supplies CodeMirror state and view at runtime. Local tests use one copy of each, pinned to the Obsidian development dependency’s declared versions.

## Contributing

### Commits

Use `type(scope): imperative summary`; the scope is optional. Keep commits focused and use the body to explain why a change is needed if the subject isn't enough.

| Type | Use for |
| --- | --- |
| `feat` | New behavior |
| `fix` | Bug fixes |
| `docs` | Documentation |
| `refactor` | Code changes that preserve behavior |
| `test` | Test-only changes |
| `build`, `ci`, `chore` | Tooling, workflows, or maintenance |

Examples: `fix(editor): preserve the cell on blur` and `docs: explain counted column groups`.

### Pull requests

Open a focused PR against `main`. Use the same title format as commits, and describe what changed, why, and how you tested it. Link a related issue if there is one.

- Run `pnpm build`, `pnpm lint`, and `pnpm test`. Add a regression test where practical.
- For visual or editing changes, test both Reading view and Live Preview. Note the Obsidian version, what you checked, and anything you couldn't verify.
- Use invented examples and screenshots from a test vault. Never include actual vault content, filenames, or personal data.
- Commit the lockfile when dependencies change. Don't commit `main.js` or `node_modules/`.
