import { Extension } from "@tiptap/core";
import type { Node as PMNode } from "@tiptap/pm/model";
import { Plugin, PluginKey } from "@tiptap/pm/state";
import { Decoration, DecorationSet, type EditorView } from "@tiptap/pm/view";
import { t } from "../lib/i18n";

const COPY_ICON = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v1"/></svg>';
const CHECK_ICON = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="m5 12.5 4.5 4.5L19 7.5"/></svg>';

async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    // Fallback for webviews that refuse the async clipboard API.
    const area = Object.assign(document.createElement("textarea"), { value: text });
    area.style.position = "fixed";
    area.style.opacity = "0";
    document.body.appendChild(area);
    area.select();
    const ok = document.execCommand("copy");
    area.remove();
    return ok;
  }
}

function copyButton(view: EditorView, getPos: () => number | undefined): HTMLElement {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "code-copy";
  button.contentEditable = "false";
  button.innerHTML = `${COPY_ICON}<span>${t("code.copy")}</span>`;
  button.title = t("code.copy");
  button.addEventListener("mousedown", (e) => e.preventDefault());
  button.addEventListener("click", async (e) => {
    e.preventDefault();
    e.stopPropagation();
    const pos = getPos();
    if (pos === undefined) return;
    // The widget sits at the start of the code block's content: its parent is the block.
    const block = view.state.doc.resolve(pos).parent;
    if (await copyText(block.textContent)) {
      button.classList.add("done");
      button.innerHTML = `${CHECK_ICON}<span>${t("code.copied")}</span>`;
      window.setTimeout(() => {
        button.classList.remove("done");
        button.innerHTML = `${COPY_ICON}<span>${t("code.copy")}</span>`;
      }, 1600);
    }
  });
  return button;
}

function decorations(doc: PMNode): DecorationSet {
  const widgets: Decoration[] = [];
  doc.descendants((node, pos) => {
    if (node.type.name !== "codeBlock") return true;
    widgets.push(Decoration.widget(pos + 1, copyButton, {
      side: -1,
      ignoreSelection: true,
      // Clicks on the button must not move the caret or start editing.
      stopEvent: () => true,
      key: `code-copy-${pos}`,
    }));
    return false;
  });
  return DecorationSet.create(doc, widgets);
}

/** A "Copy" button in the top-right corner of every code block, in write and read mode. */
export const CodeCopy = Extension.create({
  name: "codeCopy",
  addProseMirrorPlugins() {
    return [
      new Plugin({
        key: new PluginKey("codeCopy"),
        state: {
          init: (_config, state) => decorations(state.doc),
          apply: (tr, old) => (tr.docChanged ? decorations(tr.doc) : old),
        },
        props: {
          decorations(state) {
            return this.getState(state);
          },
        },
      }),
    ];
  },
});
