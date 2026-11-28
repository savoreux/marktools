/**
 * Operations on one top-level block (the one under the drag handle, or the one
 * holding the caret): change its type, duplicate, copy, cut or delete it.
 */
import type { Editor } from "@tiptap/core";
import { NodeSelection } from "@tiptap/pm/state";
import type { MsgKey } from "../lib/i18n";

export type BlockType = "paragraph" | "h1" | "h2" | "h3" | "h4" | "h5" | "bulletList" | "orderedList" | "taskList" | "blockquote" | "codeBlock";

export const BLOCK_TYPES: { type: BlockType; label: MsgKey; short: string }[] = [
  { type: "paragraph", label: "slash.p", short: "T" },
  { type: "h1", label: "slash.h1", short: "H1" },
  { type: "h2", label: "slash.h2", short: "H2" },
  { type: "h3", label: "slash.h3", short: "H3" },
  { type: "h4", label: "block.h4", short: "H4" },
  { type: "h5", label: "block.h5", short: "H5" },
  { type: "bulletList", label: "slash.ul", short: "•" },
  { type: "orderedList", label: "slash.ol", short: "1." },
  { type: "taskList", label: "slash.todo", short: "☐" },
  { type: "blockquote", label: "slash.quote", short: "❝" },
  { type: "codeBlock", label: "slash.code", short: "</>" },
];

/** Start position of the top-level block containing the selection. */
export function currentBlockPos(editor: Editor): number | null {
  const { $from } = editor.state.selection;
  return $from.depth >= 1 ? $from.before(1) : null;
}

/** What kind of block starts at `pos`. Tables, images, math etc. are not convertible (null). */
export function blockTypeAt(editor: Editor, pos: number): BlockType | null {
  const node = editor.state.doc.nodeAt(pos);
  if (!node) return null;
  if (node.type.name === "heading") return (`h${Math.min(5, node.attrs.level)}` as BlockType);
  return (BLOCK_TYPES.some((b) => b.type === node.type.name) ? node.type.name : null) as BlockType | null;
}

/** Select the whole content of the block at `pos`, so list/quote toggles apply to all of it. */
function selectBlockContent(editor: Editor, pos: number) {
  const node = editor.state.doc.nodeAt(pos);
  if (!node) return false;
  editor.chain().focus().setTextSelection({ from: pos + 1, to: pos + node.nodeSize - 1 }).run();
  return true;
}

/** Turn the block at `pos` into `target` (via plain text, so any type can become any other). */
export function turnInto(editor: Editor, pos: number, target: BlockType) {
  const current = blockTypeAt(editor, pos);
  if (!current || current === target || !selectBlockContent(editor, pos)) return;
  const chain = () => editor.chain().focus();
  const nodeSize = editor.state.doc.nodeAt(pos)?.nodeSize ?? 0;
  const docSize = editor.state.doc.content.size;
  // 1. Back to plain paragraphs.
  if (current === "bulletList") chain().toggleBulletList().run();
  else if (current === "orderedList") chain().toggleOrderedList().run();
  else if (current === "taskList") chain().toggleTaskList().run();
  else if (current === "blockquote") chain().lift("blockquote").run();
  else if (current !== "paragraph") chain().setParagraph().run();
  // 2. Into the target. Step 1 may have changed the size (a list becomes several
  //    paragraphs), so select exactly what it produced before converting.
  if (target === "paragraph") return;
  const end = pos + nodeSize + (editor.state.doc.content.size - docSize);
  editor.chain().focus().setTextSelection({ from: pos + 1, to: Math.max(pos + 1, end - 1) }).run();
  if (target.startsWith("h")) chain().setNode("heading", { level: Number(target.slice(1)) }).run();
  else if (target === "bulletList") chain().toggleBulletList().run();
  else if (target === "orderedList") chain().toggleOrderedList().run();
  else if (target === "taskList") chain().toggleTaskList().run();
  else if (target === "blockquote") chain().toggleBlockquote().run();
  else if (target === "codeBlock") chain().toggleCodeBlock().run();
}

export function duplicateBlock(editor: Editor, pos: number) {
  const node = editor.state.doc.nodeAt(pos);
  if (!node) return;
  editor.chain().focus().insertContentAt(pos + node.nodeSize, node.toJSON()).run();
}

export function deleteBlock(editor: Editor, pos: number) {
  const node = editor.state.doc.nodeAt(pos);
  if (!node) return;
  editor.chain().focus().deleteRange({ from: pos, to: pos + node.nodeSize }).run();
}

/** Copy (or cut) the block to the clipboard the way ProseMirror does: as HTML and text. */
export function copyBlock(editor: Editor, pos: number, cut = false) {
  const { state, view } = editor;
  if (!state.doc.nodeAt(pos)) return;
  view.dispatch(state.tr.setSelection(NodeSelection.create(state.doc, pos)));
  view.focus();
  document.execCommand(cut ? "cut" : "copy");
}
