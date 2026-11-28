# Marktools

A calm, open-source markdown reader and editor for Windows, macOS and Linux.
Notes stay plain `.md` files in a folder you choose — no account, no cloud, no lock-in.

## Features

- **Notion-style slash menu** — type `/` for headings, lists, task lists, quotes, code blocks, tables and dividers
- **Markdown shortcuts** — `#` , `-` , `[ ]` , `>` , ` ``` ` turn into blocks as you type
- **Three modes** — Write, Read, and Source (the raw markdown on disk)
- **Tabs** for open documents (`Ctrl+Tab` to switch, `Ctrl+W` to close), remembered between launches
- **Math** with KaTeX: `$…$` inline and `$$…$$` blocks, edited in a live-preview dialog; type `/` or `\` there for a list of functions (fractions, roots, sums, integrals, matrices, Greek letters…)
- **Drag handle** to move blocks between other blocks, and **+** to add one below. Click the handle for the block menu: *Turn into* text, heading 1–5, list, task list, quote or code block, or duplicate, copy, cut or delete it
- **Selection toolbar** with a block-type dropdown (Text, H1–H5, lists, quote, code) and an alignment dropdown, next to bold, italic, strikethrough, code and link
- **Images** — paste one copied from a web page or another app, or drop a file in: it is saved next to the note as `assets/pasted-….png` and linked relatively. Click an image to resize it with the corner dots, align it left, centre or right, add a caption, **crop** it (drag the corner brackets or edges), or **draw on it** with a pen or highlighter in any colour and thickness, and erase strokes again. Editing never loses anything: the edited PNG records the original image, the strokes and the crop, so reopening the editor starts from the original and **Reset** brings it back. A resized, aligned or captioned image is saved as `<figure align="center"><img src="…" width="420"><figcaption>…</figcaption></figure>`
- **Tables** — **+** buttons under and beside a table add a row or column, and hovering the border between two columns or rows shows *Insert column* / *Insert row* to add one right there; right-click a cell to insert rows above/below or columns left/right, delete them, toggle the header row or column, or **copy the table as an image**
- **Collapse sections** — the arrow after a heading hides everything under it until the next heading of the same level or a divider (`---`), so a divider keeps the text below it visible; *Collapse all* / *Expand all* in the command palette. Folding only changes the view, never the file
- **Copy button** on every code block
- **Alignment** — left, centre or right for paragraphs and headings (select text, or Ctrl+Shift+L / E / R). Centred and right-aligned blocks are saved as `<p align="center">…</p>`, which GitHub also renders centred
- **Links** to websites, other notes or files (saved as relative paths), and headings in the same note (`#heading`). Ctrl/⌘+click follows a link while writing; a plain click does in Read mode. Links to programs or scripts are never opened
- **Several folders** in the sidebar; right-click a note (or its tab) to open, rename (F2), *Save as…*, export, show it in Explorer/Finder, or delete it (to the Recycle Bin / Trash)
- **Right-click a link** to open it (notes open in a new tab), edit it, copy its address or remove it
- **Export** to a standalone HTML file, or to PDF through the system print dialog (`Ctrl+P`)
- **Focus mode** dims everything but the current block and keeps the caret centred; **Zen mode** goes fullscreen with no UI
- **Home** (press `Esc` or click the Marktools logo): your folders as cards with note previews, or as a list; sort by last modified, date created, title or last opened
- **Command palette** (`Ctrl+K`) to jump between files and run any command
- **Outline** of the current document on wide windows
- **Themes** — Auto (follows the OS), Paper, Sepia, Night, or **Custom**: pick background, text and accent colours and the rest of the palette is derived, with a live contrast check
- **Languages** — English (default) and Bahasa Indonesia
- **About** dialog with update check against GitHub releases (`src-tauri/src/update.rs`)
- **Any installed font** for writing, plus bundled Literata, Inter and JetBrains Mono
- Autosave with atomic writes
- **Opens `.md` files from your OS** — double-click or "Open with" opens the file with its folder as the workspace

## Keyboard


| Shortcut   | Action                        |
| ---------- | ----------------------------- |
| `/`        | Block menu                    |
| `Ctrl+K`   | Search documents and commands |
| `Ctrl+O`   | Open folder                   |
| `Ctrl+N`   | New document                  |
| `Ctrl+S`   | Save now                      |
| `Ctrl+W`   | Close tab                     |
| `Ctrl+Tab` | Next tab                      |
| `Ctrl+P`   | Export as PDF / print         |
| `Ctrl+\`   | Toggle sidebar                |
| `Esc`      | Leave zen mode                |


## Development

Requirements: [Rust](https://rustup.rs), Node.js 20+, and the [Tauri prerequisites](https://tauri.app/start/prerequisites/) for your OS.

```bash
npm install
npm run tauri dev      # desktop app
npm run dev            # UI only, in the browser, with demo notes
npm run tauri build    # installers for the current OS
```

## Project layout

```
src/                  React UI
  editor/             TipTap editor, slash menu
  components/         Sidebar, palette, outline, appearance panel
  lib/                Rust bridge (api.ts), preferences, demo notes
  styles/             Design tokens, layout, editor typography
src-tauri/src/lib.rs  Workspace file access and system font listing
mockup/               Original interactive design mockup
```

The Rust side only reads and writes files inside the folder the user opened.

## Known limitations

- The editor re-serialises markdown when a file is edited, so formatting may be normalised (for example, table columns get padded). Untouched files are never rewritten.
- YAML front matter and raw HTML are not handled specially yet and may be lost when such a file is edited.
- A single `$` pair is read as inline math, so text like "$5 and$10" may be shown as a formula.

