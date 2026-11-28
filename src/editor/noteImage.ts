/**
 * Images in notes.
 *
 * A plain image is kept as `![alt](assets/pic.png)`. Once it has a size, an
 * alignment or a caption, markdown can no longer express it, so it is written
 * as one line of HTML that GitHub and most viewers understand:
 *
 *   <figure align="center"><img src="assets/pic.png" alt="" width="420"><figcaption>My desk</figcaption></figure>
 *
 * The editor shows an image by asking `resolve` for something displayable (the
 * Rust side turns a path inside the open folders into a data: URL); web and
 * data: URLs show as they are. Selecting an image shows corner dots to resize
 * it and a toolbar to crop, draw on it, align it and add a caption.
 */
import Image, { type ImageOptions } from "@tiptap/extension-image";
import type { Editor } from "@tiptap/core";
import type { Node as PMNode } from "@tiptap/pm/model";
import { NodeSelection } from "@tiptap/pm/state";
import type { EditorView, NodeView } from "@tiptap/pm/view";
import { t, type MsgKey } from "../lib/i18n";

export type ResolveImage = (src: string) => Promise<string>;
export type SaveImage = (file: File) => Promise<string | null>;
export type ImageAlign = "left" | "center" | "right";

/** Event the image toolbar fires to open the crop / draw editor; MarkdownEditor shows it. */
export const IMAGE_EDIT_EVENT = "marktools:image-edit";
export type ImageEditRequest = { pos: number; src: string; url: string; tool: "crop" | "pen" };

const DIRECT = /^(https?:|data:|blob:)/i;
const MIN_WIDTH = 48;

const isAlign = (v: unknown): v is ImageAlign => v === "left" || v === "center" || v === "right";
const escAttr = (s: string) => s.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");
const escText = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

const svg = (path: string) =>
  `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">${path}</svg>`;
const ICONS = {
  crop: svg('<path d="M6 2v14a2 2 0 0 0 2 2h14"/><path d="M18 22V8a2 2 0 0 0-2-2H2"/>'),
  draw: svg('<path d="m15 5 4 4"/><path d="M13 7 4.5 15.5 3 21l5.5-1.5L17 11"/><path d="M16 21h5"/>'),
  left: svg('<path d="M4 6h16M4 12h10M4 18h14"/>'),
  center: svg('<path d="M4 6h16M7 12h10M5 18h14"/>'),
  right: svg('<path d="M4 6h16M10 12h10M6 18h14"/>'),
  caption: svg('<rect x="3" y="4" width="18" height="12" rx="2"/><path d="M7 20h10"/>'),
};

export const NoteImage = Image.extend<ImageOptions & { resolve: ResolveImage | null }>({
  addOptions() {
    return { ...(this.parent?.() as ImageOptions), resolve: null };
  },

  addAttributes() {
    return {
      ...this.parent?.(),
      width: {
        default: null,
        parseHTML: (el: HTMLElement) => {
          const img = el.tagName === "FIGURE" ? el.querySelector("img") : el;
          const w = parseInt(img?.getAttribute("width") ?? "", 10);
          return Number.isFinite(w) && w > 0 ? w : null;
        },
      },
      align: {
        default: null,
        parseHTML: (el: HTMLElement) => {
          const v = el.getAttribute("align") ?? el.style.textAlign;
          return isAlign(v) && v !== "left" ? v : null;
        },
        renderHTML: () => ({}),
      },
      caption: {
        default: null,
        parseHTML: (el: HTMLElement) => el.querySelector("figcaption")?.textContent?.trim() || null,
        renderHTML: () => ({}),
      },
    };
  },

  parseHTML() {
    return [
      {
        tag: "figure",
        getAttrs: (el: HTMLElement) => {
          const img = el.querySelector("img[src]");
          if (!img) return false;
          return { src: img.getAttribute("src"), alt: img.getAttribute("alt"), title: img.getAttribute("title") };
        },
      },
      ...(this.parent?.() ?? []),
    ];
  },

  renderMarkdown(node, helpers, ctx) {
    const { src, alt, title, width, align, caption } = node.attrs ?? {};
    if (!width && !isAlign(align) && !caption) return this.parent?.(node, helpers, ctx) ?? "";
    const img = `<img src="${escAttr(src ?? "")}" alt="${escAttr(alt ?? "")}"${title ? ` title="${escAttr(title)}"` : ""}${width ? ` width="${width}"` : ""}>`;
    const cap = caption ? `<figcaption>${escText(caption)}</figcaption>` : "";
    return `<figure${isAlign(align) && align !== "left" ? ` align="${align}"` : ""}>${img}${cap}</figure>`;
  },

  addNodeView() {
    const resolve = this.options.resolve;
    return ({ node, getPos, editor, view }) => new ImageView(node, getPos as () => number | undefined, editor, view, resolve);
  },
}).configure({ inline: false, allowBase64: true });

class ImageView implements NodeView {
  dom: HTMLElement;
  /** Image and caption together, as wide as the image. */
  private box: HTMLDivElement;
  private frame: HTMLDivElement;
  private img: HTMLImageElement;
  private caption: HTMLElement;
  private toolbar: HTMLDivElement;
  private alignButtons = new Map<ImageAlign, HTMLButtonElement>();
  private captionOpen = false;
  private shownSrc: string | null = null;

  constructor(
    private node: PMNode,
    private getPos: () => number | undefined,
    private editor: Editor,
    private view: EditorView,
    private resolve: ResolveImage | null,
  ) {
    this.dom = document.createElement("figure");
    this.dom.className = "note-figure";

    this.box = document.createElement("div");
    this.box.className = "img-box";

    this.frame = document.createElement("div");
    this.frame.className = "img-frame";

    this.img = document.createElement("img");
    this.img.className = "note-image";
    this.img.draggable = false;
    this.frame.append(this.img);

    for (const corner of ["nw", "ne", "sw", "se"] as const) {
      const dot = document.createElement("span");
      dot.className = `img-dot ${corner}`;
      dot.addEventListener("mousedown", (e) => this.startResize(e, corner.endsWith("e") ? 1 : -1));
      this.frame.append(dot);
    }

    this.toolbar = document.createElement("div");
    this.toolbar.className = "img-toolbar";
    this.toolbar.append(
      this.tool(ICONS.crop, "image.crop", () => this.openEditor("crop")),
      this.tool(ICONS.draw, "image.draw", () => this.openEditor("pen")),
      this.sep(),
    );
    for (const align of ["left", "center", "right"] as const) {
      const b = this.tool(ICONS[align], `align.${align}` as MsgKey, () => this.setAttrs({ align: align === "left" ? null : align }));
      this.alignButtons.set(align, b);
      this.toolbar.append(b);
    }
    this.toolbar.append(this.sep(), this.tool(ICONS.caption, "image.caption", this.toggleCaption));
    this.frame.append(this.toolbar);

    this.caption = document.createElement("figcaption");
    this.caption.className = "img-caption";
    this.caption.contentEditable = "true";
    this.caption.spellcheck = true;
    this.caption.dataset.placeholder = t("image.captionPlaceholder");
    this.caption.addEventListener("input", this.onCaptionInput);
    this.caption.addEventListener("keydown", this.onCaptionKey);
    this.caption.addEventListener("blur", this.onCaptionBlur);
    this.caption.addEventListener("paste", (e) => {
      e.preventDefault();
      document.execCommand("insertText", false, e.clipboardData?.getData("text/plain").replace(/\s+/g, " ") ?? "");
    });
    this.caption.addEventListener("mousedown", (e) => { if (!this.editor.isEditable) e.preventDefault(); });

    this.box.append(this.frame, this.caption);
    this.dom.append(this.box);
    this.render();
  }

  private tool(icon: string, label: MsgKey, onClick: () => void) {
    const b = document.createElement("button");
    b.type = "button";
    b.innerHTML = icon;
    b.title = t(label);
    b.setAttribute("aria-label", t(label));
    b.addEventListener("mousedown", (e) => e.preventDefault());
    b.addEventListener("click", (e) => { e.preventDefault(); onClick(); });
    return b;
  }

  private sep() {
    const s = document.createElement("span");
    s.className = "img-sep";
    return s;
  }

  private render() {
    const { src, alt, title, width, align, caption } = this.node.attrs;
    if (src !== this.shownSrc) {
      this.shownSrc = src;
      this.img.classList.remove("broken");
      if (src) {
        if (DIRECT.test(src) || !this.resolve) this.img.src = src;
        else this.resolve(src).then((url) => { if (this.shownSrc === src) this.img.src = url; }).catch(() => this.img.classList.add("broken"));
      }
    }
    this.img.alt = alt ?? "";
    if (title) this.img.title = title; else this.img.removeAttribute("title");
    this.box.style.width = width ? `${width}px` : "";
    this.dom.classList.toggle("has-width", !!width);
    const a: ImageAlign = isAlign(align) ? align : "left";
    this.dom.dataset.align = a;
    this.alignButtons.forEach((b, key) => b.setAttribute("aria-pressed", String(key === a)));
    // Never rewrite the caption under the caret.
    if (document.activeElement !== this.caption && this.caption.textContent !== (caption ?? "")) this.caption.textContent = caption ?? "";
    this.caption.hidden = !caption && !this.captionOpen;
  }

  private setAttrs(attrs: Record<string, unknown>) {
    const pos = this.getPos();
    if (pos === undefined) return;
    const tr = this.view.state.tr.setNodeMarkup(pos, undefined, { ...this.node.attrs, ...attrs });
    // Keep the image selected so the toolbar stays.
    tr.setSelection(NodeSelection.create(tr.doc, pos));
    this.view.dispatch(tr);
  }

  private openEditor(tool: "crop" | "pen") {
    const pos = this.getPos();
    if (pos === undefined || !this.img.src) return;
    window.dispatchEvent(new CustomEvent<ImageEditRequest>(IMAGE_EDIT_EVENT, {
      detail: { pos, src: this.node.attrs.src, url: this.img.src, tool },
    }));
  }

  private toggleCaption = () => {
    if (this.node.attrs.caption) {
      this.caption.focus();
      return;
    }
    this.captionOpen = !this.captionOpen;
    this.render();
    if (this.captionOpen) this.caption.focus();
  };

  private onCaptionInput = () => {
    const pos = this.getPos();
    if (pos === undefined) return;
    const text = (this.caption.textContent ?? "").replace(/\s+/g, " ").trim();
    this.view.dispatch(this.view.state.tr.setNodeMarkup(pos, undefined, { ...this.node.attrs, caption: text || null }));
  };

  private onCaptionKey = (e: KeyboardEvent) => {
    if (e.key === "Enter" || e.key === "Escape") {
      e.preventDefault();
      this.caption.blur();
      const pos = this.getPos();
      if (pos !== undefined) {
        this.view.dispatch(this.view.state.tr.setSelection(NodeSelection.create(this.view.state.doc, pos)));
        this.view.focus();
      }
    }
  };

  private onCaptionBlur = () => {
    this.captionOpen = false;
    this.render();
  };

  /** Drag a corner dot: the width follows the pointer (twice as fast when centred), height keeps the ratio. */
  private startResize(e: MouseEvent, dir: 1 | -1) {
    if (!this.editor.isEditable) return;
    e.preventDefault();
    e.stopPropagation();
    const startX = e.clientX;
    const startW = this.frame.getBoundingClientRect().width;
    const maxW = this.dom.clientWidth;
    const factor = this.dom.dataset.align === "center" ? 2 : 1;
    let width = startW;
    this.dom.classList.add("resizing");
    const move = (ev: MouseEvent) => {
      width = Math.round(Math.min(maxW, Math.max(MIN_WIDTH, startW + (ev.clientX - startX) * dir * factor)));
      this.box.style.width = `${width}px`;
      this.frame.dataset.size = `${width} px`;
    };
    const up = () => {
      window.removeEventListener("mousemove", move);
      window.removeEventListener("mouseup", up);
      this.dom.classList.remove("resizing");
      delete this.frame.dataset.size;
      if (Math.abs(width - startW) >= 1) this.setAttrs({ width: width >= maxW ? null : width });
    };
    window.addEventListener("mousemove", move);
    window.addEventListener("mouseup", up);
  }

  update(node: PMNode) {
    if (node.type !== this.node.type) return false;
    this.node = node;
    this.render();
    return true;
  }

  selectNode() {
    this.dom.classList.add("is-selected");
  }

  deselectNode() {
    this.dom.classList.remove("is-selected");
  }

  /** The caption, toolbar and dots handle their own events. */
  stopEvent(e: Event) {
    const target = e.target as HTMLElement | null;
    return !!target?.closest(".img-caption, .img-toolbar, .img-dot");
  }

  ignoreMutation() {
    return true;
  }
}

/** Image files carried by a paste or drop, if any. */
export function imageFiles(data: DataTransfer | null): File[] {
  return [...(data?.files ?? [])].filter((f) => f.type.startsWith("image/"));
}

/** Save each file (see SaveImage) and insert it as an image block at `pos` (or the selection). */
export async function insertImages(view: EditorView, files: File[], save: SaveImage, pos?: number | null) {
  for (const file of files) {
    const src = await save(file);
    if (!src || view.isDestroyed) continue;
    const { state } = view;
    const stem = file.name.replace(/\.[a-z0-9]+$/i, "");
    const node = state.schema.nodes.image.create({ src, alt: stem === "image" ? "" : stem });
    const tr = typeof pos === "number" ? state.tr.insert(Math.min(pos, state.doc.content.size), node) : state.tr.replaceSelectionWith(node);
    view.dispatch(tr.scrollIntoView());
  }
}
