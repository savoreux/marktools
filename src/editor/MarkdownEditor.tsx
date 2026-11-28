import { useCallback, useEffect, useRef, useState, type RefObject } from "react";
import { EditorContent, useEditor, useEditorState, type Editor } from "@tiptap/react";
import { BubbleMenu } from "@tiptap/react/menus";
import StarterKit from "@tiptap/starter-kit";
import { Markdown } from "@tiptap/markdown";
import { TaskItem, TaskList } from "@tiptap/extension-list";
import { TableKit } from "@tiptap/extension-table";
import { CharacterCount, Focus, Placeholder } from "@tiptap/extensions";
import { Mathematics } from "@tiptap/extension-mathematics";
import Link from "@tiptap/extension-link";
import { SlashCommand } from "./slashCommand";
import { BlockHandle } from "./blockHandle";
import { CodeCopy } from "./codeCopy";
import { IMAGE_EDIT_EVENT, NoteImage, imageFiles, insertImages, type ImageEditRequest, type ResolveImage, type SaveImage } from "./noteImage";
import { ImageEditor, type EditResult } from "./ImageEditor";
import { TableControls } from "./tableControls";
import { FoldHeadings } from "./foldHeadings";
import { BLOCK_MENU_EVENT, type BlockMenuRequest } from "./blockHandle";
import { BLOCK_TYPES, blockTypeAt, copyBlock, currentBlockPos, deleteBlock, duplicateBlock, turnInto, type BlockType } from "./blockOps";
import { toBlob } from "html-to-image";
import { AlignedHeading, AlignedParagraph, Alignment, type Alignment as Align } from "./textAlign";
import { MATH_EVENT, MathDialog, type MathEdit, type MathKind } from "./MathDialog";
import { LINK_EVENT, LinkDialog, type LinkEdit } from "./LinkDialog";
import { IconAlignCenter, IconAlignLeft, IconAlignRight, IconCode, IconLink } from "../components/Icons";
import { t } from "../lib/i18n";
import { isWebLink } from "../lib/links";
import { ContextMenu, type MenuItem } from "../components/ContextMenu";

type LinkMenu = { href: string; pos: number; x: number; y: number };
/** Right-click in a table cell (`cell` = a position inside it) or the grip of a block. */
type BlockMenu = { pos: number; x: number; y: number; cell?: number };

async function copyText(text: string) {
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    const area = Object.assign(document.createElement("textarea"), { value: text });
    document.body.appendChild(area);
    area.select();
    document.execCommand("copy");
    area.remove();
  }
}

type Props = {
  /** Path of the open note. Changes when another file is opened; the editor is rebuilt for it. */
  docKey: string;
  initialMarkdown: string;
  editable: boolean;
  focusMode: boolean;
  /** Put the caret in the editor right away (new documents). */
  autoFocus?: boolean;
  scrollerRef: RefObject<HTMLDivElement | null>;
  /** Markdown files in the open folders, offered as link targets. */
  linkFiles: string[];
  /** Follow a link (website, heading, note or file). */
  onOpenLink: (href: string) => void;
  /** Make a pasted/dropped image file part of the note; resolves to the src to store (or null). */
  onSaveImage: SaveImage;
  /** Turn a stored image src into something displayable. */
  onResolveImage: ResolveImage;
  /** Short message for the user (copied, failed…). */
  onNotify: (message: string) => void;
  onChange: (markdown: string) => void;
  onReady: (editor: Editor | null) => void;
};

type OpenMath = (edit: MathEdit) => void;

function extensions(openMath: { current: OpenMath }, resolveImage: ResolveImage) {
  return [
    // Paragraph and heading come from textAlign.ts so aligned blocks survive as markdown.
    StarterKit.configure({
      paragraph: false,
      heading: false,
      link: false,
    }),
    // Text typed right after a link must not become part of it (autolink would make it "inclusive").
    Link.extend({ inclusive: () => false }).configure({
      openOnClick: false,
      autolink: true,
      linkOnPaste: true,
      protocols: ["file", "mailto", "tel"],
      // Links open through Marktools (see handleClick), never as a new webview window.
      HTMLAttributes: { target: null, rel: "noopener noreferrer" },
    }),
    AlignedParagraph,
    AlignedHeading,
    Alignment,
    Markdown,
    TaskList,
    TaskItem.configure({ nested: true }),
    TableKit.configure({ table: { resizable: false } }),
    Placeholder.configure({
      placeholder: ({ node }) =>
        node.type.name === "heading" ? t("editor.heading", { n: node.attrs.level })
          // Slash commands do nothing inside code, so don't suggest them there.
          : node.type.name === "codeBlock" ? t("editor.codePlaceholder")
          : t("editor.placeholder"),
    }),
    CharacterCount,
    Focus.configure({ className: "has-focus", mode: "shallowest" }),
    Mathematics.configure({
      katexOptions: { throwOnError: false },
      inlineOptions: { onClick: (node, pos) => openMath.current({ kind: "inline", latex: node.attrs.latex ?? "", pos }) },
      blockOptions: { onClick: (node, pos) => openMath.current({ kind: "block", latex: node.attrs.latex ?? "", pos }) },
    }),
    NoteImage.configure({ resolve: resolveImage }),
    SlashCommand,
    BlockHandle,
    CodeCopy,
    TableControls,
    FoldHeadings,
  ];
}

/** Top-level headings of the document, for the link dialog. */
function headingsOf(editor: Editor) {
  const list: { level: number; text: string }[] = [];
  editor.state.doc.forEach((node) => {
    if (node.type.name === "heading" && node.textContent.trim()) list.push({ level: node.attrs.level, text: node.textContent.trim() });
  });
  return list;
}

export function MarkdownEditor({
  docKey, initialMarkdown, editable, focusMode, autoFocus, scrollerRef, linkFiles, onOpenLink,
  onSaveImage, onResolveImage, onNotify, onChange, onReady,
}: Props) {
  const saveImageRef = useRef(onSaveImage);
  saveImageRef.current = onSaveImage;
  const resolveImageRef = useRef(onResolveImage);
  resolveImageRef.current = onResolveImage;
  const notifyRef = useRef(onNotify);
  notifyRef.current = onNotify;
  const [blockMenu, setBlockMenu] = useState<BlockMenu | null>(null);
  const [imageEdit, setImageEdit] = useState<ImageEditRequest | null>(null);
  const resolveForEditor = useCallback(
    (src: string) => (/^(https?:|data:|blob:)/i.test(src) ? Promise.resolve(src) : resolveImageRef.current(src)), []);
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;
  const onOpenLinkRef = useRef(onOpenLink);
  onOpenLinkRef.current = onOpenLink;
  const [math, setMath] = useState<MathEdit | null>(null);
  const [link, setLink] = useState<LinkEdit | null>(null);
  const [linkMenu, setLinkMenu] = useState<LinkMenu | null>(null);
  // Math nodes call this when clicked; read-only mode ignores clicks.
  const openMath = useRef<OpenMath>(() => {});

  const editor = useEditor(
    {
      extensions: extensions(openMath, (src) => resolveImageRef.current(src)),
      content: initialMarkdown,
      contentType: "markdown",
      editable,
      autofocus: autoFocus ? "end" : false,
      editorProps: {
        attributes: { spellcheck: "false", "aria-label": t("editor.label") },
        // Never let the webview itself follow an <a>: a relative href would navigate the whole
        // app away. Links are opened by handleClick below instead.
        handleDOMEvents: {
          click: (_view, event) => {
            if ((event.target as HTMLElement | null)?.closest("a[href]")) event.preventDefault();
            return false;
          },
          // Right-click on a link: open it (in a new tab for notes), edit, copy or remove it.
          // Right-click in a table cell: rows, columns, headers, copy as image.
          contextmenu: (view, event) => {
            const target = event.target as HTMLElement | null;
            const cell = target?.closest("td, th");
            if (cell && view.dom.contains(cell) && !target?.closest("a[href]")) {
              event.preventDefault();
              const inside = view.posAtCoords({ left: event.clientX, top: event.clientY })?.pos ?? view.posAtDOM(cell, 0);
              const $pos = view.state.doc.resolve(inside);
              const tablePos = $pos.depth >= 1 ? $pos.before(1) : null;
              if (tablePos !== null) setBlockMenu({ pos: tablePos, x: event.clientX, y: event.clientY, cell: inside });
              return true;
            }
            const anchor = target?.closest("a[href]");
            if (!anchor || !view.dom.contains(anchor)) return false;
            event.preventDefault();
            // A position just inside the link, so link commands find its mark.
            const start = view.posAtDOM(anchor, 0);
            const pos = start + Math.min(1, anchor.textContent?.length ?? 0);
            setLinkMenu({ href: anchor.getAttribute("href") ?? "", pos, x: event.clientX, y: event.clientY });
            return true;
          },
        },
        // Images pasted from a browser or dropped from disk are saved next to the note.
        handlePaste: (view, event) => {
          const files = imageFiles(event.clipboardData);
          if (!files.length || !view.editable) return false;
          event.preventDefault();
          void insertImages(view, files, (file) => saveImageRef.current(file));
          return true;
        },
        handleDrop: (view, event, _slice, moved) => {
          const files = moved ? [] : imageFiles(event.dataTransfer);
          if (!files.length || !view.editable) return false;
          event.preventDefault();
          const at = view.posAtCoords({ left: event.clientX, top: event.clientY });
          const $pos = at ? view.state.doc.resolve(at.pos) : null;
          // Drop between blocks, never inside a paragraph.
          const pos = $pos && $pos.depth >= 1 ? $pos.after(1) : null;
          void insertImages(view, files, (file) => saveImageRef.current(file), pos);
          return true;
        },
        // Links: a plain click follows them in Read mode; Ctrl/⌘+click does in Write mode.
        handleClick: (view, _pos, event) => {
          const anchor = (event.target as HTMLElement | null)?.closest("a[href]");
          if (!anchor || (view.editable && !(event.ctrlKey || event.metaKey))) return false;
          event.preventDefault();
          onOpenLinkRef.current(anchor.getAttribute("href") ?? "");
          return true;
        },
      },
      onUpdate: ({ editor }) => onChangeRef.current(editor.getMarkdown()),
    },
    [docKey],
  );

  useEffect(() => { editor?.setEditable(editable); }, [editor, editable]);

  // New documents: put the caret in the editor once it is attached to the page.
  useEffect(() => {
    if (!editor || !autoFocus) return;
    const id = window.setTimeout(() => {
      // view.focus() is synchronous; commands.focus() then places the caret at the end.
      editor.view.focus();
      editor.commands.focus("end");
    }, 0);
    return () => window.clearTimeout(id);
  }, [editor, autoFocus]);
  openMath.current = (edit) => { if (editor?.isEditable) setMath(edit); };

  // Slash commands ask for a new formula or link through window events.
  useEffect(() => {
    const onMath = (e: Event) => setMath({ kind: (e as CustomEvent<MathKind>).detail, latex: "", pos: null });
    const onLink = () => setLink({ href: "", needsText: true });
    const onBlockMenu = (e: Event) => setBlockMenu((e as CustomEvent<BlockMenuRequest>).detail);
    const onImageEdit = (e: Event) => setImageEdit((e as CustomEvent<ImageEditRequest>).detail);
    window.addEventListener(IMAGE_EDIT_EVENT, onImageEdit);
    window.addEventListener(MATH_EVENT, onMath);
    window.addEventListener(LINK_EVENT, onLink);
    window.addEventListener(BLOCK_MENU_EVENT, onBlockMenu);
    return () => {
      window.removeEventListener(MATH_EVENT, onMath);
      window.removeEventListener(LINK_EVENT, onLink);
      window.removeEventListener(BLOCK_MENU_EVENT, onBlockMenu);
      window.removeEventListener(IMAGE_EDIT_EVENT, onImageEdit);
    };
  }, []);

  const saveMath = (latex: string) => {
    if (!editor || !math) return;
    const chain = editor.chain().focus();
    if (math.pos === null) {
      if (latex) (math.kind === "block" ? chain.insertBlockMath({ latex }) : chain.insertInlineMath({ latex })).run();
    } else if (!latex) {
      deleteMath();
      return;
    } else {
      (math.kind === "block" ? chain.updateBlockMath({ latex, pos: math.pos }) : chain.updateInlineMath({ latex, pos: math.pos })).run();
    }
    setMath(null);
  };
  const deleteMath = () => {
    if (!editor || !math || math.pos === null) return;
    const node = editor.state.doc.nodeAt(math.pos);
    if (node) editor.chain().focus().deleteRange({ from: math.pos, to: math.pos + node.nodeSize }).run();
    setMath(null);
  };

  /** Open the link dialog for the selection (or the link under the caret). */
  const editLink = () => {
    if (!editor) return;
    const href = (editor.getAttributes("link").href as string | undefined) ?? "";
    setLink({ href, needsText: editor.state.selection.empty && !href });
  };
  const saveLink = (href: string, text: string) => {
    if (!editor || !link) return;
    const chain = editor.chain().focus();
    if (link.needsText) chain.insertContent({ type: "text", text, marks: [{ type: "link", attrs: { href } }] }).run();
    else chain.extendMarkRange("link").setLink({ href }).run();
    setLink(null);
  };
  const removeLink = () => {
    editor?.chain().focus().extendMarkRange("link").unsetLink().run();
    setLink(null);
  };

  /** Items for the link right-click menu; the "open" wording follows what the link points to. */
  const linkMenuItems = (menu: LinkMenu): MenuItem[] => {
    const { href, pos } = menu;
    const openLabel = isWebLink(href) ? "linkmenu.openBrowser"
      : href.startsWith("#") ? "linkmenu.goHeading"
      : /\.(md|markdown)(#.*)?$/i.test(href) ? "linkmenu.openTab"
      : "linkmenu.openFile";
    const editing = editor?.isEditable ?? false;
    return [
      { label: t(openLabel), onSelect: () => onOpenLinkRef.current(href) },
      { kind: "separator" },
      ...(editing ? [{
        label: t("linkmenu.edit"),
        onSelect: () => { editor?.chain().focus().setTextSelection(pos).run(); editLink(); },
      }] : []),
      { label: t("linkmenu.copy"), onSelect: () => void copyText(href) },
      ...(editing ? [{
        label: t("linkmenu.remove"),
        danger: true,
        onSelect: () => { editor?.chain().focus().setTextSelection(pos).extendMarkRange("link").unsetLink().run(); },
      }] : []),
    ];
  };

  /** Store the edited image as a new file and point the image block at it. */
  const saveEditedImage = async (request: ImageEditRequest, result: EditResult) => {
    setImageEdit(null);
    if (!editor) return;
    const cropped = result.cropChanged;
    // Back to the untouched original needs no new file.
    const src = result.kind === "original"
      ? result.src
      : await saveImageRef.current(new File([result.blob], "edited.png", { type: "image/png" }));
    if (!src || editor.isDestroyed) return;
    // The block may have moved while the dialog was open: find it again by its source.
    let pos: number | null = editor.state.doc.nodeAt(request.pos)?.attrs.src === request.src ? request.pos : null;
    if (pos === null) editor.state.doc.descendants((node, p) => {
      if (pos === null && node.type.name === "image" && node.attrs.src === request.src) pos = p;
      return pos === null;
    });
    if (pos === null) return;
    const node = editor.state.doc.nodeAt(pos)!;
    // A crop changes the proportions, so a set width no longer means the same size.
    editor.view.dispatch(editor.state.tr.setNodeMarkup(pos, undefined, { ...node.attrs, src, width: cropped ? null : node.attrs.width }));
  };

  /** Render the table at `pos` to a PNG and put it on the clipboard. */
  const copyTableImage = async (pos: number) => {
    const dom = editor?.view.nodeDOM(pos);
    const table = dom instanceof HTMLElement ? dom.querySelector("table") ?? dom : null;
    if (!table) return;
    try {
      const blob = await toBlob(table as HTMLElement, {
        pixelRatio: 2,
        backgroundColor: getComputedStyle(document.body).backgroundColor,
        // Selection highlights and controls are not part of the table.
        filter: (node) => !(node instanceof HTMLElement && (node.classList.contains("table-add") || node.classList.contains("column-resize-handle"))),
      });
      if (!blob) throw new Error("empty image");
      await navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]);
      notifyRef.current(t("table.copied"));
    } catch (e) {
      notifyRef.current(t("table.copyFailed", { e: e instanceof Error ? e.message : String(e) }));
    }
  };

  /** Block menu (grip click) or table menu (right-click in a cell). */
  const blockMenuItems = (menu: BlockMenu): MenuItem[] => {
    if (!editor) return [];
    const node = editor.state.doc.nodeAt(menu.pos);
    if (!node) return [];
    const editing = editor.isEditable;
    const common: MenuItem[] = [
      ...(editing ? [{ label: t("block.duplicate"), onSelect: () => duplicateBlock(editor, menu.pos) }] : []),
      { label: t("block.copy"), hint: "Ctrl C", onSelect: () => copyBlock(editor, menu.pos) },
      ...(editing ? [
        { label: t("block.cut"), hint: "Ctrl X", onSelect: () => copyBlock(editor, menu.pos, true) },
        { kind: "separator" as const },
        { label: t(node.type.name === "table" ? "table.delete" : "block.delete"), danger: true, onSelect: () => deleteBlock(editor, menu.pos) },
      ] : []),
    ];

    if (node.type.name === "table") {
      const firstRow = node.firstChild;
      const headerRow = !!firstRow && firstRow.childCount > 0 && [...Array(firstRow.childCount).keys()].every((i) => firstRow.child(i).type.name === "tableHeader");
      const headerCol = node.childCount > 0 && [...Array(node.childCount).keys()].every((i) => node.child(i).firstChild?.type.name === "tableHeader");
      // Row/column commands act on the cell holding the caret: the right-clicked one, else the last cell.
      const inCell = (fn: () => void) => () => {
        let cellPos = menu.cell;
        if (cellPos === undefined) {
          const cells = (editor.view.nodeDOM(menu.pos) as HTMLElement | null)?.querySelectorAll("td, th");
          const last = cells?.[cells.length - 1];
          cellPos = last ? editor.view.posAtDOM(last, 0) : menu.pos + 3;
        }
        editor.chain().focus().setTextSelection(cellPos).run();
        fn();
      };
      const chain = () => editor.chain().focus();
      return [
        ...(editing ? [
          { label: t("table.rowAbove"), onSelect: inCell(() => chain().addRowBefore().run()) },
          { label: t("table.rowBelow"), onSelect: inCell(() => chain().addRowAfter().run()) },
          { label: t("table.colLeft"), onSelect: inCell(() => chain().addColumnBefore().run()) },
          { label: t("table.colRight"), onSelect: inCell(() => chain().addColumnAfter().run()) },
          ...(menu.cell !== undefined ? [
            { label: t("table.deleteRow"), onSelect: inCell(() => chain().deleteRow().run()) },
            { label: t("table.deleteColumn"), onSelect: inCell(() => chain().deleteColumn().run()) },
          ] : []),
          { kind: "separator" as const },
          { label: t("table.headerRow"), checked: headerRow, onSelect: inCell(() => chain().toggleHeaderRow().run()) },
          { label: t("table.headerColumn"), checked: headerCol, onSelect: inCell(() => chain().toggleHeaderColumn().run()) },
          { kind: "separator" as const },
        ] : []),
        { label: t("table.copyImage"), onSelect: () => void copyTableImage(menu.pos) },
        ...common,
      ];
    }

    const type = blockTypeAt(editor, menu.pos);
    return [
      ...(editing && type ? [
        { kind: "label" as const, label: t("block.turnInto") },
        ...BLOCK_TYPES.map((b) => ({
          label: t(b.label), icon: b.short, checked: b.type === type,
          onSelect: () => turnInto(editor, menu.pos, b.type),
        })),
        { kind: "separator" as const },
      ] : []),
      ...common,
    ];
  };

  useEffect(() => { onReady(editor); }, [editor, onReady]);

  // Focus mode keeps the line being written near the middle of the screen.
  useEffect(() => {
    if (!editor || !focusMode) return;
    const center = () => {
      const scroller = scrollerRef.current;
      if (!scroller || !editor.isFocused) return;
      const caret = editor.view.coordsAtPos(editor.state.selection.from);
      const box = scroller.getBoundingClientRect();
      const delta = caret.top - box.top - box.height * 0.42;
      const smooth = !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      if (Math.abs(delta) > 40) scroller.scrollBy({ top: delta, behavior: smooth ? "smooth" : "auto" });
    };
    editor.on("selectionUpdate", center);
    return () => { editor.off("selectionUpdate", center); };
  }, [editor, focusMode, scrollerRef]);

  return (
    <>
      {editor && <FormatBubble editor={editor} onLink={editLink} />}
      <EditorContent editor={editor} className={focusMode ? "editor focus" : "editor"} />
      {math && (
        <MathDialog edit={math} onSave={saveMath} onCancel={() => { setMath(null); editor?.commands.focus(); }}
          onDelete={math.pos === null ? undefined : deleteMath} />
      )}
      {imageEdit && (
        <ImageEditor url={imageEdit.url} src={imageEdit.src} resolve={resolveForEditor} initialTool={imageEdit.tool}
          onCancel={() => setImageEdit(null)} onSave={(result) => void saveEditedImage(imageEdit, result)} />
      )}
      {blockMenu && (
        <ContextMenu x={blockMenu.x} y={blockMenu.y} label={t(blockMenu.cell !== undefined ? "table.menu" : "block.menu")}
          items={blockMenuItems(blockMenu)} onClose={() => setBlockMenu(null)} />
      )}
      {linkMenu && (
        <ContextMenu x={linkMenu.x} y={linkMenu.y} label={t("linkmenu.label")} items={linkMenuItems(linkMenu)}
          onClose={() => setLinkMenu(null)} />
      )}
      {link && editor && (
        <LinkDialog edit={link} docPath={docKey} files={linkFiles} headings={headingsOf(editor)}
          onSave={saveLink} onRemove={link.href ? removeLink : undefined}
          onCancel={() => { setLink(null); editor.commands.focus(); }} />
      )}
    </>
  );
}

const ALIGN_BUTTONS: { align: Align; icon: typeof IconAlignLeft; label: Parameters<typeof t>[0]; title: Parameters<typeof t>[0] }[] = [
  { align: "left", icon: IconAlignLeft, label: "align.left", title: "bubble.alignLeft" },
  { align: "center", icon: IconAlignCenter, label: "align.center", title: "bubble.alignCenter" },
  { align: "right", icon: IconAlignRight, label: "align.right", title: "bubble.alignRight" },
];

const Caret = () => (
  <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6" /></svg>
);

/** Formatting toolbar over a selection: block type ▾, alignment ▾, then inline styles and link. */
function FormatBubble({ editor, onLink }: { editor: Editor; onLink: () => void }) {
  const [open, setOpen] = useState<"type" | "align" | null>(null);
  const state = useEditorState({
    editor,
    selector: ({ editor: e }) => {
      const { $from } = e.state.selection;
      const pos = currentBlockPos(e);
      return {
        bold: e.isActive("bold"),
        italic: e.isActive("italic"),
        strike: e.isActive("strike"),
        code: e.isActive("code"),
        link: e.isActive("link"),
        blockPos: pos,
        blockType: pos === null ? null : blockTypeAt(e, pos),
        // Alignment is offered for top-level paragraphs and headings only (not inside lists, quotes or tables).
        canAlign: $from.depth === 1 && ["paragraph", "heading"].includes($from.parent.type.name),
        align: ($from.parent.attrs.textAlign as Align | null) ?? "left",
      };
    },
  });
  // A new selection closes any open dropdown.
  useEffect(() => setOpen(null), [state.blockPos]);
  const run = (fn: () => void) => (ev: React.MouseEvent) => { ev.preventDefault(); fn(); };
  const chain = () => editor.chain().focus();
  const current = BLOCK_TYPES.find((b) => b.type === state.blockType);
  const AlignIcon = ALIGN_BUTTONS.find((a) => a.align === state.align)?.icon ?? IconAlignLeft;

  return (
    <BubbleMenu editor={editor} className="bubble" shouldShow={({ editor: e, state: s }) =>
      e.isEditable && !s.selection.empty && !("node" in s.selection) && !e.isActive("codeBlock")}>
      {current && state.blockPos !== null && (
        <div className="bubble-drop">
          <button className="bubble-type" title={t("block.turnInto")} aria-expanded={open === "type"}
            onMouseDown={run(() => setOpen((o) => (o === "type" ? null : "type")))}>
            <span>{current.short}</span><Caret />
          </button>
          {open === "type" && (
            <div className="bubble-menu" role="menu">
              {BLOCK_TYPES.map((b) => (
                <button key={b.type} role="menuitemradio" aria-checked={b.type === state.blockType}
                  onMouseDown={run(() => { setOpen(null); if (state.blockPos !== null) turnInto(editor, state.blockPos, b.type as BlockType); })}>
                  <span className="bm-icon">{b.short}</span><span className="bm-label">{t(b.label)}</span>
                  {b.type === state.blockType && <span className="bm-check">✓</span>}
                </button>
              ))}
            </div>
          )}
        </div>
      )}
      {state.canAlign && (
        <div className="bubble-drop">
          <button className="bubble-type" title={t("bubble.align")} aria-expanded={open === "align"}
            onMouseDown={run(() => setOpen((o) => (o === "align" ? null : "align")))}>
            <AlignIcon /><Caret />
          </button>
          {open === "align" && (
            <div className="bubble-menu narrow" role="menu">
              {ALIGN_BUTTONS.map(({ align, icon: Icon, label, title }) => (
                <button key={align} role="menuitemradio" aria-checked={state.align === align} title={t(title)}
                  onMouseDown={run(() => { setOpen(null); (align === "left" ? chain().unsetTextAlign() : chain().setTextAlign(align)).run(); })}>
                  <span className="bm-icon"><Icon /></span><span className="bm-label">{t(label)}</span>
                  {state.align === align && <span className="bm-check">✓</span>}
                </button>
              ))}
            </div>
          )}
        </div>
      )}
      {(current || state.canAlign) && <span className="sep" />}
      <button className={state.bold ? "on" : ""} title={t("bubble.bold")} onMouseDown={run(() => chain().toggleBold().run())}><b>B</b></button>
      <button className={state.italic ? "on" : ""} title={t("bubble.italic")} onMouseDown={run(() => chain().toggleItalic().run())}>
        <i style={{ fontFamily: "var(--font-serif)" }}>I</i>
      </button>
      <button className={state.strike ? "on" : ""} title={t("bubble.strike")} onMouseDown={run(() => chain().toggleStrike().run())}><s>S</s></button>
      <button className={state.code ? "on" : ""} title={t("bubble.code")} onMouseDown={run(() => chain().toggleCode().run())}><IconCode /></button>
      <button className={state.link ? "on" : ""} title={t("bubble.link")} onMouseDown={run(onLink)}><IconLink /></button>
    </BubbleMenu>
  );
}
