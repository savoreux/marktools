/**
 * Collapse a heading to hide everything under it (until the next heading of the
 * same or a higher level, or until a divider), like folding in Obsidian. A
 * divider (---) is how to keep text out of the section above it. Folding only
 * changes the view: the markdown file keeps all the text, and exports include everything.
 */
import { Extension } from "@tiptap/core";
import type { Node as PMNode } from "@tiptap/pm/model";
import { Plugin, PluginKey, type EditorState, type Transaction } from "@tiptap/pm/state";
import { Decoration, DecorationSet } from "@tiptap/pm/view";
import { t } from "../lib/i18n";

type FoldMeta = { toggle: number } | { all: boolean };
export const foldKey = new PluginKey<number[]>("foldHeadings");

const CHEVRON = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="m6 9 6 6 6-6"/></svg>';

/** Top-level headings with their positions. */
function headings(doc: PMNode): { pos: number; level: number }[] {
  const list: { pos: number; level: number }[] = [];
  doc.forEach((node, pos) => { if (node.type.name === "heading") list.push({ pos, level: node.attrs.level }); });
  return list;
}

/** Does the section of the heading at child `index` contain any block? */
function hasContent(doc: PMNode, index: number): boolean {
  const next = index + 1 < doc.childCount ? doc.child(index + 1) : null;
  if (!next || next.type.name === "horizontalRule") return false;
  return !(next.type.name === "heading" && next.attrs.level <= doc.child(index).attrs.level);
}

function decorations(state: EditorState, folded: number[]): DecorationSet {
  const decos: Decoration[] = [];
  const set = new Set(folded);
  let hideUntilLevel: number | null = null;
  state.doc.forEach((node, pos, index) => {
    const isHeading = node.type.name === "heading";
    // A divider ends every section; a heading ends those of its level and below.
    if (node.type.name === "horizontalRule") hideUntilLevel = null;
    if (isHeading && hideUntilLevel !== null && node.attrs.level <= hideUntilLevel) hideUntilLevel = null;
    if (hideUntilLevel !== null) {
      decos.push(Decoration.node(pos, pos + node.nodeSize, { class: "fold-hidden" }));
      return;
    }
    if (!isHeading || !hasContent(state.doc, index)) return;
    const isFolded = set.has(pos);
    if (isFolded) {
      hideUntilLevel = node.attrs.level;
      decos.push(Decoration.node(pos, pos + node.nodeSize, { class: "is-folded" }));
    }
    // Toggle at the end of the heading text.
    decos.push(Decoration.widget(pos + node.nodeSize - 1, (view) => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = `fold-toggle${isFolded ? " folded" : ""}`;
      b.contentEditable = "false";
      b.innerHTML = CHEVRON;
      const label = t(isFolded ? "fold.expand" : "fold.collapse");
      b.title = label;
      b.setAttribute("aria-label", label);
      b.setAttribute("aria-expanded", String(!isFolded));
      b.addEventListener("mousedown", (e) => e.preventDefault());
      b.addEventListener("click", (e) => {
        e.preventDefault();
        view.dispatch(view.state.tr.setMeta(foldKey, { toggle: pos } satisfies FoldMeta));
      });
      return b;
    }, { side: 1, ignoreSelection: true, stopEvent: () => true, key: `fold-${pos}-${isFolded}` }));
  });
  return DecorationSet.create(state.doc, decos);
}

/** Map folded positions through an edit; drop any that no longer start a heading. */
function mapFolds(folded: number[], tr: Transaction): number[] {
  if (!tr.docChanged) return folded;
  return folded
    .map((pos) => tr.mapping.mapResult(pos))
    .filter((r) => !r.deleted)
    .map((r) => r.pos)
    .filter((pos) => tr.doc.nodeAt(pos)?.type.name === "heading");
}

export const FoldHeadings = Extension.create({
  name: "foldHeadings",
  addProseMirrorPlugins() {
    return [
      new Plugin<number[]>({
        key: foldKey,
        state: {
          init: () => [],
          apply(tr, folded) {
            let next = mapFolds(folded, tr);
            const meta = tr.getMeta(foldKey) as FoldMeta | undefined;
            if (meta && "toggle" in meta) next = next.includes(meta.toggle) ? next.filter((p) => p !== meta.toggle) : [...next, meta.toggle];
            if (meta && "all" in meta) next = meta.all ? headings(tr.doc).map((h) => h.pos) : [];
            return next;
          },
        },
        props: {
          decorations(state) {
            return decorations(state, foldKey.getState(state) ?? []);
          },
        },
      }),
    ];
  },
});

/** Fold or unfold every heading in the editor's view. */
export function foldAll(view: { state: EditorState; dispatch: (tr: Transaction) => void }, fold: boolean) {
  view.dispatch(view.state.tr.setMeta(foldKey, { all: fold } satisfies FoldMeta));
}
