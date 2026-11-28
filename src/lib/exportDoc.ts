/**
 * Export helpers. Both HTML and PDF start from the same clean copy of the
 * rendered document: no editor placeholders, drag handles, copy buttons or
 * theme colours — just the content in a light, print-friendly layout.
 */
import { invoke } from "@tauri-apps/api/core";
import { isTauri } from "./api";

const KATEX_CSS = "https://cdn.jsdelivr.net/npm/katex@0.18.9/dist/katex.min.css";
const CHECK_SVG = "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='white' stroke-width='3.4' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='m6 12.5 4 4 8-9'/%3E%3C/svg%3E\")";

/**
 * Typography for exported documents. `s` scopes every rule: "" for a standalone
 * HTML file, "#print-root" for the in-app page that PDF export prints.
 */
function documentCss(s: string, textFont: string, codeFont: string): string {
  return `
${s} { color: #2b2b2b; font: 18px/1.72 ${textFont}; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
${s} main { max-width: 68ch; margin: 0 auto; padding: 56px 24px 96px; }
${s} h1, ${s} h2, ${s} h3, ${s} h4 { line-height: 1.25; text-wrap: balance; color: #1d1d1d; }
${s} h1 { font-size: 2.15em; letter-spacing: -.02em; margin: 0 0 .55em; }
${s} h2 { font-size: 1.45em; margin: 1.55em 0 .45em; }
${s} h3 { font-size: 1.15em; margin: 1.3em 0 .35em; }
${s} p { margin: 0 0 .8em; }
${s} p:empty { display: none; }
${s} a { color: #2f6feb; }
${s} ul, ${s} ol { padding-left: 1.45em; margin: 0 0 .8em; }
${s} li p, ${s} td p, ${s} th p { margin: 0; }
${s} ul[data-type="taskList"] { list-style: none; padding-left: 0; }
${s} ul[data-type="taskList"] li { display: flex; gap: .6em; align-items: flex-start; }
${s} ul[data-type="taskList"] li > label { flex: none; margin-top: .36em; }
${s} ul[data-type="taskList"] li > div { flex: 1; min-width: 0; }
${s} ul[data-type="taskList"] input[type="checkbox"] { appearance: none; -webkit-appearance: none; display: block; width: 1em; height: 1em; margin: 0; border: 1.5px solid #8c8a86; border-radius: 4px; background: #fff; }
${s} ul[data-type="taskList"] input[type="checkbox"]:checked { background: #2f6feb ${CHECK_SVG} center / 82% no-repeat; border-color: #2f6feb; }
${s} ul[data-type="taskList"] li[data-checked="true"] > div { color: #8c8a86; text-decoration: line-through; }
${s} blockquote { margin: 0 0 .8em; border-left: 3px solid #e6e4e0; padding-left: 1em; color: #55534f; font-style: italic; }
${s} code { font: .84em ${codeFont}; background: #f1f0ed; padding: .12em .36em; border-radius: 4px; }
${s} pre { background: #f3f2ef; border-radius: 8px; padding: 1em 1.2em; overflow-x: auto; line-height: 1.6; white-space: pre-wrap; word-break: break-word; }
${s} pre code { background: none; padding: 0; font-size: .82em; }
${s} hr { border: 0; height: 1px; background: #e6e4e0; margin: 2.2em 0; }
${s} .tableWrapper { overflow-x: auto; margin: 0 0 1em; }
${s} table { border-collapse: collapse; font-size: .9em; }
${s} th, ${s} td { border: 1px solid #e6e4e0; padding: .5em .8em; text-align: left; vertical-align: top; }
${s} th { background: #f3f2ef; }
${s} img { max-width: 100%; }
${s} figure { margin: .6em 0 1.1em; text-align: left; }
${s} figure[data-align="center"] { text-align: center; }
${s} figure[data-align="right"] { text-align: right; }
${s} .img-box { display: inline-block; max-width: 100%; vertical-align: top; }
${s} .img-frame img { display: block; max-width: 100%; height: auto; border-radius: 6px; }
${s} .img-box[style*="width"] img { width: 100%; }
${s} figcaption { width: 0; min-width: 100%; margin-top: .5em; color: #6b6b6b; font-size: .88em; text-align: center; }
${s} [data-type="block-math"] { margin: 1em 0; text-align: center; overflow-x: auto; }
${s} pre, ${s} table, ${s} blockquote, ${s} [data-type="block-math"], ${s} li { break-inside: avoid; }
${s} h1, ${s} h2, ${s} h3 { break-after: avoid; }
`;
}

/** The fonts chosen in the Aa panel, as CSS stacks (with system fallbacks for other computers). */
function chosenFonts(): { text: string; code: string } {
  const css = getComputedStyle(document.documentElement);
  return {
    // The app's stacks already end in generic fallbacks (serif / monospace).
    text: css.getPropertyValue("--font-read").trim() || "Georgia, serif",
    code: css.getPropertyValue("--font-mono").trim() || "ui-monospace, monospace",
  };
}

const escapeHtml = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** Copy of the editor's rendered content without editing attributes and UI decorations. */
function cleanContent(source: HTMLElement): HTMLElement {
  const clone = source.cloneNode(true) as HTMLElement;
  clone.querySelectorAll(".ProseMirror-separator, .ProseMirror-trailingBreak, .ProseMirror-gapcursor, .block-handle, .block-drop-line, .code-copy, .fold-toggle, .table-add, .table-insert, .table-insert-line, .img-toolbar, .img-dot")
    .forEach((n) => n.remove());
  clone.querySelectorAll("figcaption").forEach((c) => { if (!c.textContent?.trim()) c.remove(); else c.removeAttribute("hidden"); });
  // Screen-reader labels inside task checkboxes would end up as stray text in a PDF.
  clone.querySelectorAll('ul[data-type="taskList"] li > label > span').forEach((n) => n.remove());
  clone.querySelectorAll<HTMLElement>("*").forEach((el) => {
    el.removeAttribute("contenteditable");
    el.removeAttribute("draggable");
    el.removeAttribute("data-placeholder");
    el.classList.remove("has-focus", "is-empty", "is-editor-empty", "ProseMirror-selectednode", "selectedCell", "block-dragging", "fold-hidden", "is-folded", "is-selected");
    if (!el.className) el.removeAttribute("class");
  });
  // Keep each task's state as an attribute so it survives serialisation.
  const live = source.querySelectorAll<HTMLInputElement>('input[type="checkbox"]');
  clone.querySelectorAll<HTMLInputElement>('input[type="checkbox"]').forEach((box, i) => {
    box.disabled = true;
    if (live[i]?.checked || box.closest('li[data-checked="true"]')) box.setAttribute("checked", "");
    else box.removeAttribute("checked");
  });
  return clone;
}

/** A complete, self-contained HTML page for the document shown in `editorDom`. */
export function buildHtmlDocument(title: string, editorDom: HTMLElement, lang: string): string {
  const content = cleanContent(editorDom);
  const hasMath = content.querySelector(".katex") !== null;
  const fonts = chosenFonts();
  return `<!doctype html>
<html lang="${lang}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="generator" content="Marktools">
<title>${escapeHtml(title)}</title>
${hasMath ? `<link rel="stylesheet" href="${KATEX_CSS}">\n` : ""}<style>
:root { color-scheme: light; }
body { margin: 0; background: #fbfaf8; }
@media print { body { background: #fff; } main { padding: 0 !important; max-width: none !important; } }
${documentCss("body", fonts.text, fonts.code)}
</style>
</head>
<body>
<main>
${content.innerHTML}
</main>
</body>
</html>
`;
}

/** Save `html` through the native save dialog. Resolves to the saved path, or null if cancelled. */
export async function saveHtml(noteName: string, html: string): Promise<string | null> {
  if (!isTauri()) {
    // Browser preview: download the file instead.
    const url = URL.createObjectURL(new Blob([html], { type: "text/html" }));
    const a = Object.assign(document.createElement("a"), { href: url, download: noteName.replace(/\.(md|markdown)$/i, "") + ".html" });
    a.click();
    URL.revokeObjectURL(url);
    return a.download;
  }
  return invoke<string | null>("export_html", { noteName, html });
}

/* ---------- PDF ---------- */
const PRINT_STYLE_ID = "print-root-style";

/**
 * Put a clean copy of the document in #print-root. In print media only that
 * element is shown (see app.css), so whatever prints it — WebView2's
 * PrintToPdf or the system print dialog — gets the document and nothing else.
 */
function mountPrintRoot(editorDom: HTMLElement): HTMLElement {
  if (!document.getElementById(PRINT_STYLE_ID)) {
    const style = Object.assign(document.createElement("style"), { id: PRINT_STYLE_ID, textContent: documentCss("#print-root", "var(--font-read)", "var(--font-mono)") });
    document.head.appendChild(style);
  }
  document.getElementById("print-root")?.remove();
  const root = document.createElement("div");
  root.id = "print-root";
  const main = document.createElement("main");
  main.append(...Array.from(cleanContent(editorDom).childNodes));
  root.appendChild(main);
  document.body.appendChild(root);
  document.body.classList.add("printing");
  return root;
}

function unmountPrintRoot() {
  document.getElementById("print-root")?.remove();
  document.body.classList.remove("printing");
}

export type PdfResult = { path: string | null; usedPrintDialog: boolean };

/**
 * Export the document in `editorDom` as a PDF. On Windows this asks where to save
 * and writes the file directly; elsewhere the system print dialog opens.
 */
export async function exportPdf(noteName: string, editorDom: HTMLElement): Promise<PdfResult> {
  mountPrintRoot(editorDom);
  try {
    // Give the browser a frame to lay out the print copy.
    await new Promise((r) => setTimeout(r, 60));
    if (!isTauri()) {
      window.print();
      return { path: null, usedPrintDialog: true };
    }
    return await invoke<PdfResult>("export_pdf", { noteName });
  } finally {
    unmountPrintRoot();
  }
}
