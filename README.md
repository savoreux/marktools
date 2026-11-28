<p align="center">
  <img src="assets/icon.svg" width="88" alt="Marktools icon">
</p>

<h1 align="center">Marktools</h1>

<p align="center">
  <b>A calm markdown editor for notes that stay yours.</b><br>
  Write like in Notion, keep plain <code>.md</code> files like in a text editor.<br>
  No account, no cloud, no lock-in.
</p>

<p align="center">
  <a href="https://github.com/savoreux/marktools/releases/latest"><img alt="Latest release" src="https://img.shields.io/github/v/release/savoreux/marktools?style=flat-square&color=b5652d&label=release"></a>
  <a href="https://github.com/savoreux/marktools/stargazers"><img alt="GitHub stars" src="https://img.shields.io/github/stars/savoreux/marktools?style=flat-square&color=3b2f25&label=stars"></a>
  <img alt="Windows, macOS, Linux" src="https://img.shields.io/badge/platform-Windows%20%7C%20macOS%20%7C%20Linux-b5652d?style=flat-square">
  <img alt="Built with Tauri and Rust" src="https://img.shields.io/badge/built%20with-Tauri%202%20%2B%20Rust-3b2f25?style=flat-square">
</p>

<p align="center">
  <a href="https://savoreux.github.io/marktools/"><b>Website and live demo</b></a> ·
  <a href="#download"><b>Download</b></a> ·
  <a href="#features">Features</a> ·
  <a href="#keyboard-shortcuts">Shortcuts</a> ·
  <a href="#how-your-notes-are-stored">File format</a> ·
  <a href="#support-the-project">Support</a>
</p>

<p align="center">
  <img src="docs/motion/marktools-features.gif" width="820" alt="Marktools in 30 seconds: slash menu, block types, tables, images, collapsible sections, home and themes">
</p>

---

## Why Marktools

- **Your notes are just files.** Point Marktools at any folder. Every note is a normal `.md` file you can open in VS Code, Obsidian, GitHub or Notepad, today and in twenty years.
- **Writing feels modern.** Type `/` for any block, drag blocks around, paste images, build tables, fold long sections. No markdown syntax to remember unless you want it.
- **Quiet by design.** Warm paper colours, a serif made for reading, focus and zen modes. Nothing blinks, nothing nags, nothing is sent anywhere.
- **Small and fast.** Built with Rust and Tauri on your system's own web view, so the download is a few megabytes and it starts in an instant.

## Download

Get the latest version from **[Releases](https://github.com/savoreux/marktools/releases/latest)**:

| Platform | File |
| --- | --- |
| Windows 10/11 | `Marktools_*_x64-setup.exe` (recommended) or `.msi` |
| macOS, Apple Silicon (M1 and newer) | `Marktools_*_aarch64.dmg` |
| macOS, Intel | `Marktools_*_x64.dmg` |
| Linux | `.AppImage` (any distro), `.deb` (Ubuntu/Debian) or `.rpm` (Fedora) |

<details>
<summary><b>First launch: “Windows protected your PC” / “cannot be opened”</b></summary>

The builds are not signed with a paid certificate yet, so your system asks once:

- **Windows:** click **More info → Run anyway**.
- **macOS:** open Marktools once and close the warning, then go to **System Settings → Privacy & Security** and click **Open Anyway**. If macOS says the app “is damaged”, run `xattr -cr /Applications/Marktools.app` in Terminal.
- **Linux (AppImage):** `chmod +x Marktools_*.AppImage`, then run it.

To open `.md` files with Marktools by double-clicking: **Windows** → right-click a `.md` file → *Open with → Choose another app* → Marktools → *Always*. **macOS** → *Get Info* → *Open with*: Marktools → *Change All…*
</details>

## Features

### ✍️ Writing

- **Slash menu**: type `/` for headings, lists, task lists, quotes, code, tables, math, links and dividers.
- **Markdown shortcuts**: `#`, `-`, `[ ]`, `>` and ` ``` ` turn into blocks as you type.
- **Selection toolbar**: bold, italic, strikethrough, code, link, plus dropdowns to change the block type (Text, H1–H5, lists, quote, code) and the alignment.
- **Math** with KaTeX: `$…$` inline and `$$…$$` blocks, edited in a live-preview dialog with a searchable list of functions.
- **Links** to websites, other notes, files, or headings in the same note. `Ctrl`/`⌘`+click follows them while writing.
- **Three modes**: Write, Read, and Source (the exact markdown on disk).

### 🧱 Blocks

- **Drag handle** to move any block, **+** to add one below.
- **Block menu** on the handle: *Turn into* text, heading 1–5, list, task list, quote or code; duplicate, copy, cut or delete.
- **Collapse sections**: the arrow after a heading folds everything under it. A divider (`---`) ends a section. *Collapse all* / *Expand all* are in the command palette. Folding never changes the file.
- **Copy button** on every code block.

### 🖼️ Images

- **Paste** an image copied from a web page or another app, or **drop** a file: it is saved next to the note in `assets/`.
- **Resize** with the corner dots, **align** left, centre or right, add a **caption**.
- **Crop** with corner brackets, **draw** with a pen or **highlighter** in any colour and thickness, and **erase** strokes again.
- **Nothing is lost**: the original image is kept, so *Reset* always brings it back.

### 📊 Tables

- **+** buttons under and beside a table, and *Insert column* / *Insert row* markers right on the borders.
- Right-click a cell to insert or delete rows and columns, or toggle the header row or column.
- **Copy a table as an image** to paste into chats, slides or emails.

### 🗂️ Your notes

- **Home** (`Esc` or click the logo): all your folders as cards with previews, or as a list; sort by modified, created, title or last opened.
- **Several folders** in the sidebar, **tabs** that are remembered between launches, and a **command palette** (`Ctrl+K`) for every file and command.
- Rename, duplicate, *Save as…*, show in Explorer/Finder, or delete to the Recycle Bin / Trash.
- **Outline** of the current note on wide windows.
- **Autosave** with atomic writes. Untouched files are never rewritten.

### 🎨 Look and feel

- **Themes**: Auto (follows your system), Paper, Sepia, Night, or **Custom** with a live contrast check.
- **Focus mode** dims everything but the current paragraph; **zen mode** goes fullscreen with nothing else on screen.
- **Any installed font** for text and code, plus bundled Literata, Inter and JetBrains Mono.
- **English** and **Bahasa Indonesia**.

### 📤 Export

- A standalone **HTML** file, or **PDF** through the print dialog (`Ctrl+P`).
- Exports include folded sections and leave out every editing control.

## Keyboard shortcuts

| Shortcut | Action |
| --- | --- |
| `/` | Block menu |
| `Ctrl+K` | Search notes and commands |
| `Ctrl+N` | New note |
| `Ctrl+O` | Add a folder |
| `Ctrl+S` | Save now |
| `Ctrl+W` / `Ctrl+Tab` | Close tab / next tab |
| `Ctrl+B` / `Ctrl+I` / `Ctrl+E` | Bold / italic / inline code |
| `Ctrl+Shift+L` / `E` / `R` | Align left / centre / right |
| `F2` | Rename the note |
| `Ctrl+P` | Export as PDF / print |
| `Ctrl+\` | Show or hide the sidebar |
| `Esc` | Home, or leave zen mode |

On macOS, use `⌘` instead of `Ctrl`.

## How your notes are stored

Marktools writes standard markdown, and plain HTML only where markdown has no syntax, so other apps and GitHub show your notes the same way:

| In the editor | In the `.md` file |
| --- | --- |
| Centred or right-aligned text | `<p align="center">…</p>` |
| A plain image | `![alt](assets/pasted-1732612345.png)` |
| A resized, aligned or captioned image | `<figure align="center"><img src="assets/…" width="420"><figcaption>…</figcaption></figure>` |
| A cropped or marked-up image | a new PNG in `assets/`; the original file stays, and the edit is recorded inside the new PNG |

The app only reads and writes inside the folders you open, and never runs programs that notes link to.

## Development

Requirements: [Rust](https://rustup.rs), Node.js 20+, and the [Tauri prerequisites](https://tauri.app/start/prerequisites/) for your OS.

```bash
npm install
npm run tauri dev      # desktop app
npm run dev            # UI only, in the browser, with demo notes
npm run tauri build    # installers for the current OS
```

The feature animation is a [Lottie](https://lottiefiles.com) file generated from code:

```bash
node scripts/motion/build-motion.mjs     # → docs/motion/marktools-features.json
```

Open `docs/motion/index.html` through a local web server to play it with a timeline, and see `scripts/motion/render-frames.mjs` to turn it into a GIF or video.

<details>
<summary><b>Project layout</b></summary>

```
src/                    React UI
  editor/               TipTap editor: slash menu, blocks, images, tables, folding
  components/           Sidebar, tabs, home, palette, dialogs
  lib/                  Rust bridge (api.ts), preferences, i18n, export
  styles/               Design tokens, layout, editor typography
src-tauri/src/          Workspace file access, images, fonts, update check
docs/motion/            Lottie feature animation and its preview page
scripts/motion/         Generator and renderer for the animation
```
</details>

### Known limitations

- Markdown is re-serialised when a note is edited, so formatting may be normalised (for example, table columns get padded).
- YAML front matter and other raw HTML are not handled yet and may be lost when such a file is edited.
- A pair of `$` signs is read as inline math, so text like “$5 and $10” may turn into a formula.

## Support the project

Marktools is free and made in spare time. If it makes your writing a little calmer:

- ⭐ **Star the repository**, it helps others find it.
- 🐞 **[Open an issue](https://github.com/savoreux/marktools/issues)** for bugs and ideas.
- ☕ **Buy me a coffee** on [Ko-fi](https://ko-fi.com/savoreux) or [Saweria](https://saweria.co/davidhandy).

<p align="center"><sub>Made with care by <a href="https://github.com/savoreux">savoreux</a>.</sub></p>
