/**
 * Table controls on hover, like Notion:
 * - "+" under the table adds a row at the end, "+" at its right adds a column;
 * - near the border between two columns a marker appears above the table
 *   ("Insert column"), near the border between two rows one appears at its
 *   left ("Insert row"); clicking inserts right at that border.
 */
import { Extension } from "@tiptap/core";
import { Plugin, PluginKey, TextSelection } from "@tiptap/pm/state";
import { addColumnAfter, addRowAfter } from "@tiptap/pm/tables";
import type { EditorView } from "@tiptap/pm/view";
import { t } from "../lib/i18n";

const PLUS = '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>';
/** How close (px) the pointer must be to a border for its marker to appear. */
const NEAR = 7;

type Border = { kind: "row" | "col"; index: number; at: number };

export const TableControls = Extension.create({
  name: "tableControls",
  addProseMirrorPlugins() {
    return [new Plugin({ key: new PluginKey("tableControls"), view: (view) => new ControlsView(view) })];
  },
});

class ControlsView {
  private host: HTMLElement | null;
  private row: HTMLButtonElement;
  private col: HTMLButtonElement;
  private marker: HTMLButtonElement;
  private markerLabel: HTMLSpanElement;
  private line: HTMLDivElement;
  private table: HTMLTableElement | null = null;
  /** The border the marker stands for: insert after row/column `index`. */
  private border: Border | null = null;
  private hideTimer = 0;
  private markerTimer = 0;

  constructor(private view: EditorView) {
    this.host = view.dom.parentElement;
    this.row = this.button("table-add table-add-row", t("table.addRow"), () => this.addAtEnd("row"));
    this.col = this.button("table-add table-add-col", t("table.addColumn"), () => this.addAtEnd("col"));
    this.marker = this.button("table-insert", "", () => this.insertAtBorder());
    this.markerLabel = document.createElement("span");
    this.marker.append(this.markerLabel);
    this.marker.addEventListener("mouseenter", () => window.clearTimeout(this.markerTimer));
    this.marker.addEventListener("mouseleave", this.hideMarkerSoon);
    this.line = document.createElement("div");
    this.line.className = "table-insert-line";
    this.line.hidden = true;
    this.host?.append(this.row, this.col, this.line, this.marker);
    this.host?.addEventListener("mousemove", this.onMove);
    this.host?.addEventListener("mouseleave", this.hideSoon);
  }

  private button(cls: string, label: string, onClick: () => void) {
    const b = document.createElement("button");
    b.type = "button";
    b.className = cls;
    b.innerHTML = PLUS;
    if (label) {
      b.title = label;
      b.setAttribute("aria-label", label);
    }
    b.hidden = true;
    b.addEventListener("mousedown", (e) => e.preventDefault());
    b.addEventListener("click", onClick);
    b.addEventListener("mouseenter", () => window.clearTimeout(this.hideTimer));
    return b;
  }

  private onMove = (e: MouseEvent) => {
    if (!this.view.editable) return;
    const target = e.target as HTMLElement;
    if (target.closest(".table-add, .table-insert")) return;
    const table = target.closest<HTMLTableElement>(".ProseMirror table");
    if (table) {
      window.clearTimeout(this.hideTimer);
      this.table = table;
      this.place();
      this.showMarker(this.borderNear(table, e.clientX, e.clientY));
    } else {
      this.hideSoon();
      this.hideMarkerSoon();
    }
  };

  /** The column or row border closest to the pointer, if it is near one. */
  private borderNear(table: HTMLTableElement, x: number, y: number): Border | null {
    const rows = [...table.rows];
    const first = rows[0];
    if (!first) return null;
    const visible = ((table.closest(".tableWrapper") as HTMLElement | null) ?? table).getBoundingClientRect();
    let best: (Border & { d: number }) | null = null;
    [...first.cells].slice(0, -1).forEach((cell, index) => {
      const at = cell.getBoundingClientRect().right;
      const d = Math.abs(x - at);
      if (d <= NEAR && at > visible.left && at < visible.right && (!best || d < best.d)) best = { kind: "col", index, at, d };
    });
    rows.slice(0, -1).forEach((row, index) => {
      const at = row.getBoundingClientRect().bottom;
      const d = Math.abs(y - at);
      if (d <= NEAR - 1 && (!best || d < best.d)) best = { kind: "row", index, at, d };
    });
    return best;
  }

  private showMarker(border: Border | null) {
    if (!border) { this.hideMarkerSoon(); return; }
    window.clearTimeout(this.markerTimer);
    if (!this.table || !this.host) return;
    this.border = border;
    const host = this.host.getBoundingClientRect();
    const r = this.table.getBoundingClientRect();
    const label = t(border.kind === "col" ? "table.insertColumn" : "table.insertRow");
    this.markerLabel.textContent = label;
    this.marker.setAttribute("aria-label", label);
    this.marker.classList.toggle("table-insert-row", border.kind === "row");
    if (border.kind === "col") {
      Object.assign(this.marker.style, { left: `${border.at - host.left}px`, top: `${r.top - host.top}px` });
      Object.assign(this.line.style, { left: `${border.at - host.left - 1}px`, top: `${r.top - host.top}px`, width: "2px", height: `${r.height}px` });
    } else {
      Object.assign(this.marker.style, { left: `${r.left - host.left - 6}px`, top: `${border.at - host.top}px` });
      Object.assign(this.line.style, { left: `${r.left - host.left}px`, top: `${border.at - host.top - 1}px`, width: `${r.width}px`, height: "2px" });
    }
    this.marker.hidden = false;
    this.line.hidden = false;
  }

  private hideMarkerSoon = () => {
    window.clearTimeout(this.markerTimer);
    this.markerTimer = window.setTimeout(this.hideMarker, 180);
  };

  private hideMarker = () => {
    window.clearTimeout(this.markerTimer);
    this.marker.hidden = true;
    this.line.hidden = true;
    this.border = null;
  };

  private place() {
    if (!this.table || !this.host) return;
    const host = this.host.getBoundingClientRect();
    // The wrapper scrolls wide tables; keep the buttons within what is visible.
    const wrap = (this.table.closest(".tableWrapper") as HTMLElement | null) ?? this.table;
    const r = this.table.getBoundingClientRect();
    const w = wrap.getBoundingClientRect();
    const right = Math.min(r.right, w.right);
    Object.assign(this.row.style, { left: `${r.left - host.left}px`, top: `${r.bottom - host.top + 4}px`, width: `${right - r.left}px` });
    Object.assign(this.col.style, { left: `${right - host.left + 4}px`, top: `${r.top - host.top}px`, height: `${r.height}px` });
    this.row.hidden = false;
    this.col.hidden = false;
  }

  private hideSoon = () => {
    window.clearTimeout(this.hideTimer);
    this.hideTimer = window.setTimeout(() => {
      this.row.hidden = true;
      this.col.hidden = true;
    }, 250);
  };

  /** Put the caret in `cell`, then add a row or column after it. */
  private addAfter(cell: Element | undefined, what: "row" | "col") {
    if (!cell) return;
    const pos = this.view.posAtDOM(cell, 0);
    const { state } = this.view;
    this.view.dispatch(state.tr.setSelection(TextSelection.near(state.doc.resolve(pos))));
    (what === "row" ? addRowAfter : addColumnAfter)(this.view.state, this.view.dispatch);
    this.view.focus();
    requestAnimationFrame(() => this.place());
  }

  private addAtEnd(what: "row" | "col") {
    const cells = this.table?.querySelectorAll("td, th");
    this.addAfter(cells?.[cells.length - 1], what);
  }

  private insertAtBorder() {
    const table = this.table;
    const border = this.border;
    if (!table || !border) return;
    const cell = border.kind === "col" ? table.rows[0]?.cells[border.index] : table.rows[border.index]?.cells[0];
    this.hideMarker();
    this.addAfter(cell, border.kind);
  }

  update() {
    if (this.table && !this.table.isConnected) {
      this.table = null;
      this.row.hidden = true;
      this.col.hidden = true;
      this.hideMarker();
    } else if (!this.row.hidden) {
      this.place();
    }
  }

  destroy() {
    window.clearTimeout(this.hideTimer);
    window.clearTimeout(this.markerTimer);
    this.host?.removeEventListener("mousemove", this.onMove);
    this.host?.removeEventListener("mouseleave", this.hideSoon);
    this.row.remove();
    this.col.remove();
    this.marker.remove();
    this.line.remove();
  }
}
