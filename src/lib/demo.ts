/** Sample notes used when the UI runs in a plain browser instead of the desktop app. */
export const DEMO_ROOT = "Examples";

const welcome = [
  "# Welcome to Marktools",
  "",
  "A calm markdown editor: no wall of toolbar icons, no popups breaking your focus. Every command is at your fingertips.",
  "",
  "## Try it now",
  "",
  "- [x] Open this document",
  "- [ ] Click an empty line below and type `/` to open the block menu",
  "- [ ] Type `##` and a space at the start of a line to make a heading",
  "- [ ] Select a few words to bring up the format menu",
  "- [ ] Click the arrow after a heading to fold its section",
  "- [ ] Right-click a cell in the table below to add rows and columns",
  "- [ ] Paste an image, then click it to resize, crop or draw on it",
  "- [ ] Press `Ctrl` + `K` to search documents or run a command",
  "",
  "## Markdown shortcuts",
  "",
  "| Type at line start | Result |",
  "| --- | --- |",
  "| `#` + space | Heading 1 |",
  "| `-` + space | Bulleted list |",
  "| `[ ]` + space | Task list |",
  "| `>` + space | Quote |",
  "",
  "> Good writing comes from a quiet screen.",
  "",
  "### Your files stay yours",
  "",
  "Everything you write is saved as a plain **.md** file in your own folder. Choose *Source* at the top right to see the raw markdown.",
  "",
  "```",
  "npm install",
  "npm run tauri dev",
  "```",
  "",
].join("\n");

const plan = [
  "# Release plan v0.1",
  "",
  "Goal: a first version comfortable enough to write in every day.",
  "",
  "- [x] Open a folder and show the file tree",
  "- [x] Slash menu for headings, lists, quotes and code",
  "- [ ] Drag handle to move blocks",
  "- [ ] Markdown round-trip tests for every block type",
  "",
].join("\n");

const journal = [
  "# Saturday, 14 November 2026",
  "",
  "Started building Marktools with Tauri 2. One goal: a screen people enjoy writing on for hours.",
  "",
].join("\n");

export const DEMO_FILES: Record<string, string> = {
  [`${DEMO_ROOT}/Welcome.md`]: welcome,
  [`${DEMO_ROOT}/Release plan v0.1.md`]: plan,
  [`${DEMO_ROOT}/Journal/2026-11-14.md`]: journal,
};
