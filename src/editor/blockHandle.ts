import { Extension } from "@tiptap/core";
import { NodeSelection, Plugin, PluginKey, TextSelection } from "@tiptap/pm/state";
import type { EditorView } from "@tiptap/pm/view";
import { t } from "../lib/i18n";

const PLUS = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>';
const GRIP = '<svg width="12" height="16" viewBox="0 0 12 16" fill="currentColor"><circle cx="3" cy="3" r="1.4"/><circle cx="9" cy="3" r="1.4"/><circle cx="3" cy="8" r="1.4"/><circle cx="9" cy="8" r="1.4"/><circle cx="3" cy="13" r="1.4"/><circle cx="9" cy="13" r="1.4"/></svg>';
const HANDLE_HEIGHT = 26;

/** Event the grip fires to open the block menu; MarkdownEditor shows it. */
export const BLOCK_MENU_EVENT = "marktools:block-menu";
export type BlockMenuRequest = { pos: number; x: number; y: number };

type Block = { pos: number; dom: HTMLElement };

/**
 * Notion-style handle to the left of each top-level block:
 * "+" adds a block below (and opens the slash menu), the grip drags the block.
 *
 * Dropping is handled here rather than by ProseMirror's default, which may put
 * the block *inside* a neighbouring quote or list, and which only empties a
 * dragged table (the table plugin turns a whole-table selection into a cell
 * selection). A dragged block only ever lands between two top-level blocks.
 */
export const BlockHandle = Extension.create({
  name: "blockHandle",
  addProseMirrorPlugins() {
    let handle: HandleView | null = null;
    return [
      new Plugin({
        key: new PluginKey("blockHandle"),
        view: (view) => (handle = new HandleView(view)),
        props: {
          handleDOMEvents: {
            dragover: (_view, event) => handle?.dragOver(event) ?? false,
            dragleave: (_view, event) => handle?.dragLeave(event) ?? false,
          },
          handleDrop: (_view, event) => handle?.drop(event) ?? false,
        },
      }),
    ];
  },
});

class HandleView {
  private el: HTMLDivElement;
  private line: HTMLDivElement;
  private host: HTMLElement | null;
  private pos: number | null = null;
  private block: HTMLElement | null = null;
  /** Start of the block being dragged with the grip, if any. */
  private dragFrom: number | null = null;
  /** Where the dragged block would land: a position between top-level blocks. */
  private dropAt: number | null = null;
  private hideTimer = 0;

  constructor(private view: EditorView) {
    this.el = document.createElement("div");
    this.el.className = "block-handle";
    this.el.contentEditable = "false";

    const plus = document.createElement("button");
    plus.type = "button";
    plus.innerHTML = PLUS;
    plus.title = t("handle.add");
    plus.setAttribute("aria-label", t("handle.add"));
    plus.addEventListener("mousedown", (e) => e.preventDefault());
    plus.addEventListener("click", this.addBelow);

    const grip = document.createElement("button");
    grip.type = "button";
    grip.className = "grip";
    grip.innerHTML = GRIP;
    grip.title = t("handle.drag");
    grip.setAttribute("aria-label", t("handle.drag"));
    // No preventDefault on mousedown here: WebKit (macOS) would then refuse to start the drag.
    grip.draggable = true;
    grip.addEventListener("click", this.selectBlock);
    grip.addEventListener("dragstart", this.onDragStart);
    grip.addEventListener("dragend", this.endDrag);

    this.el.append(plus, grip);
    // While the pointer is on the handle it must stay put.
    this.el.addEventListener("mouseenter", this.keep);
    this.el.addEventListener("mouseleave", this.hide);

    this.line = document.createElement("div");
    this.line.className = "block-drop-line";
    this.line.hidden = true;

    this.host = view.dom.parentElement;
    this.host?.append(this.el, this.line);
    this.host?.addEventListener("mousemove", this.onMove);
    this.host?.addEventListener("mouseleave", this.hide);
  }

  /** Every top-level block with its DOM element, in order. */
  private blocks(): Block[] {
    const list: Block[] = [];
    this.view.state.doc.forEach((_node, offset) => {
      const dom = this.view.nodeDOM(offset);
      if (dom instanceof HTMLElement) list.push({ pos: offset, dom });
    });
    return list;
  }

  /** The top-level block whose vertical extent contains `y`. */
  private blockAt(y: number): Block | null {
    return this.blocks().find(({ dom }) => {
      const r = dom.getBoundingClientRect();
      return y >= r.top - 8 && y <= r.bottom + 8;
    }) ?? null;
  }

  private onMove = (e: MouseEvent) => {
    if (!this.view.editable || this.dragFrom !== null || this.el.contains(e.target as Node)) return;
    this.keep();
    const hit = this.blockAt(e.clientY);
    if (!hit || !this.host) return;
    this.pos = hit.pos;
    this.block = hit.dom;
    const hostTop = this.host.getBoundingClientRect().top;
    const r = hit.dom.getBoundingClientRect();
    const line = parseFloat(getComputedStyle(hit.dom).lineHeight) || 28;
    let top = r.top - hostTop + Math.max(0, (Math.min(line, r.height) - HANDLE_HEIGHT) / 2);
    if (hit.dom.tagName === "HR") top = r.top - hostTop - HANDLE_HEIGHT / 2;
    if (hit.dom.tagName === "PRE" || hit.dom.classList.contains("tableWrapper")) top = r.top - hostTop + 6;
    this.el.style.transform = `translateY(${Math.round(top)}px)`;
    this.el.classList.add("show");
  };

  /** Cancel a pending hide, e.g. when the pointer reaches the handle. */
  private keep = () => {
    window.clearTimeout(this.hideTimer);
  };

  /** Hide after a short grace period, so crossing from the text to the handle never loses it. */
  private hide = () => {
    if (this.dragFrom !== null) return;
    window.clearTimeout(this.hideTimer);
    this.hideTimer = window.setTimeout(this.hideNow, 300);
  };

  private hideNow = () => {
    window.clearTimeout(this.hideTimer);
    this.el.classList.remove("show");
  };

  /** Click on the grip: open the block menu (turn into, duplicate, copy, delete; table options for tables). */
  private selectBlock = (e: MouseEvent) => {
    if (this.pos == null) return;
    const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
    window.dispatchEvent(new CustomEvent<BlockMenuRequest>(BLOCK_MENU_EVENT, {
      detail: { pos: this.pos, x: r.left, y: r.bottom + 4 },
    }));
  };

  private addBelow = () => {
    if (this.pos == null) return;
    const { state } = this.view;
    const node = state.doc.nodeAt(this.pos);
    const paragraph = state.schema.nodes.paragraph;
    if (!node || !paragraph) return;
    let tr = state.tr;
    let cursor: number;
    if (node.type === paragraph && node.content.size === 0) {
      // Reuse an empty paragraph instead of stacking another one.
      tr = tr.insertText("/", this.pos + 1);
      cursor = this.pos + 2;
    } else {
      const at = this.pos + node.nodeSize;
      tr = tr.insert(at, paragraph.create(null, state.schema.text("/")));
      cursor = at + 2;
    }
    tr.setSelection(TextSelection.create(tr.doc, cursor));
    this.view.dispatch(tr.scrollIntoView());
    this.view.focus();
  };

  /* ---------- Dragging ---------- */

  private onDragStart = (e: DragEvent) => {
    if (this.pos == null || !e.dataTransfer) return;
    const node = this.view.state.doc.nodeAt(this.pos);
    if (!node) return;
    this.dragFrom = this.pos;
    // ProseMirror must not treat this as its own drag (it would move or copy content itself).
    this.view.dragging = null;
    e.dataTransfer.effectAllowed = "move";
    e.dataTransfer.setData("text/plain", node.textContent);
    if (this.block) e.dataTransfer.setDragImage(this.block, 0, 0);
    this.block?.classList.add("block-dragging");
    document.body.classList.add("block-drag");
  };

  /** Pick the gap between top-level blocks nearest to the pointer and show a line there. */
  dragOver(e: DragEvent): boolean {
    if (this.dragFrom === null || !this.host) return false;
    e.preventDefault();
    if (e.dataTransfer) e.dataTransfer.dropEffect = "move";
    const blocks = this.blocks();
    if (!blocks.length) return true;
    const before = blocks.find(({ dom }) => {
      const r = dom.getBoundingClientRect();
      return e.clientY < r.top + r.height / 2;
    });
    const hostTop = this.host.getBoundingClientRect().top;
    let y: number;
    if (before) {
      this.dropAt = before.pos;
      y = before.dom.getBoundingClientRect().top - hostTop - 6;
    } else {
      const last = blocks[blocks.length - 1];
      this.dropAt = this.view.state.doc.content.size;
      y = last.dom.getBoundingClientRect().bottom - hostTop + 4;
    }
    this.line.style.transform = `translateY(${Math.round(y)}px)`;
    this.line.hidden = false;
    return true;
  }

  dragLeave(e: DragEvent): boolean {
    if (this.dragFrom === null) return false;
    // Only hide when the pointer really left the editor, not when it crossed a child element.
    if (!this.host?.contains(e.relatedTarget as Node | null)) this.line.hidden = true;
    return true;
  }

  /** Move the dragged block to the chosen gap. Returns true so ProseMirror does nothing else. */
  drop(e: DragEvent): boolean {
    if (this.dragFrom === null) return false;
    e.preventDefault();
    const from = this.dragFrom;
    const to = this.dropAt;
    this.endDrag();
    const { state } = this.view;
    const node = state.doc.nodeAt(from);
    if (!node || to === null) return true;
    const end = from + node.nodeSize;
    // Dropping right before or after itself changes nothing.
    if (to === from || to === end) return true;

    const tr = state.tr.delete(from, end);
    const at = tr.mapping.map(to);
    tr.insert(at, node);
    const selection = node.type.spec.selectable === false || node.type.name === "table"
      ? TextSelection.near(tr.doc.resolve(at + 1))
      : NodeSelection.create(tr.doc, at);
    this.view.dispatch(tr.setSelection(selection).scrollIntoView());
    this.view.focus();
    return true;
  }

  private endDrag = () => {
    this.block?.classList.remove("block-dragging");
    document.body.classList.remove("block-drag");
    this.dragFrom = null;
    this.dropAt = null;
    this.line.hidden = true;
    this.hideNow();
  };

  update(view: EditorView, prev: { doc: unknown }) {
    // Positions are stale after an edit; the next mouse move places the handle again.
    if (view.state.doc !== prev.doc && this.dragFrom === null) {
      this.pos = null;
      this.hideNow();
    }
  }

  destroy() {
    window.clearTimeout(this.hideTimer);
    this.host?.removeEventListener("mousemove", this.onMove);
    this.host?.removeEventListener("mouseleave", this.hide);
    this.el.remove();
    this.line.remove();
  }
}
