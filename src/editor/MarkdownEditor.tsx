import { useEffect, useRef, useState, type RefObject } from "react";
import { EditorContent, useEditor, useEditorState, type Editor } from "@tiptap/react";
import { BubbleMenu } from "@tiptap/react/menus";
import StarterKit from "@tiptap/starter-kit";
import { Markdown } from "@tiptap/markdown";
import { TaskItem, TaskList } from "@tiptap/extension-list";
import { TableKit } from "@tiptap/extension-table";
import { CharacterCount, Focus, Placeholder } from "@tiptap/extensions";
import { Mathematics } from "@tiptap/extension-mathematics";
import { SlashCommand } from "./slashCommand";
import { BlockHandle } from "./blockHandle";
import { CodeCopy } from "./codeCopy";
import { MATH_EVENT, MathDialog, type MathEdit, type MathKind } from "./MathDialog";
import { IconCode, IconQuote } from "../components/Icons";
import { t } from "../lib/i18n";

type Props = {
  /** Changes when another file is opened; the editor is rebuilt for it. */
  docKey: string;
  initialMarkdown: string;
  editable: boolean;
  focusMode: boolean;
  /** Put the caret in the editor right away (new documents). */
  autoFocus?: boolean;
  scrollerRef: RefObject<HTMLDivElement | null>;
  onChange: (markdown: string) => void;
  onReady: (editor: Editor | null) => void;
};

type OpenMath = (edit: MathEdit) => void;

function extensions(openMath: { current: OpenMath }) {
  return [
    StarterKit.configure({ link: { openOnClick: false } }),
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
    SlashCommand,
    BlockHandle,
    CodeCopy,
  ];
}

export function MarkdownEditor({ docKey, initialMarkdown, editable, focusMode, autoFocus, scrollerRef, onChange, onReady }: Props) {
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;
  const [math, setMath] = useState<MathEdit | null>(null);
  // Math nodes call this when clicked; read-only mode ignores clicks.
  const openMath = useRef<OpenMath>(() => {});

  const editor = useEditor(
    {
      extensions: extensions(openMath),
      content: initialMarkdown,
      contentType: "markdown",
      editable,
      autofocus: autoFocus ? "end" : false,
      editorProps: { attributes: { spellcheck: "false", "aria-label": t("editor.label") } },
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

  // Slash commands ask for a new formula through a window event.
  useEffect(() => {
    const onInsert = (e: Event) => setMath({ kind: (e as CustomEvent<MathKind>).detail, latex: "", pos: null });
    window.addEventListener(MATH_EVENT, onInsert);
    return () => window.removeEventListener(MATH_EVENT, onInsert);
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
      {editor && <FormatBubble editor={editor} />}
      <EditorContent editor={editor} className={focusMode ? "editor focus" : "editor"} />
      {math && (
        <MathDialog edit={math} onSave={saveMath} onCancel={() => { setMath(null); editor?.commands.focus(); }}
          onDelete={math.pos === null ? undefined : deleteMath} />
      )}
    </>
  );
}

function FormatBubble({ editor }: { editor: Editor }) {
  const state = useEditorState({
    editor,
    selector: ({ editor: e }) => ({
      bold: e.isActive("bold"),
      italic: e.isActive("italic"),
      strike: e.isActive("strike"),
      code: e.isActive("code"),
      h2: e.isActive("heading", { level: 2 }),
      quote: e.isActive("blockquote"),
    }),
  });
  const run = (fn: () => void) => (ev: React.MouseEvent) => { ev.preventDefault(); fn(); };
  const chain = () => editor.chain().focus();

  return (
    <BubbleMenu editor={editor} className="bubble" shouldShow={({ editor: e, state: s }) =>
      e.isEditable && !s.selection.empty && !e.isActive("codeBlock")}>
      <button className={state.bold ? "on" : ""} title={t("bubble.bold")} onMouseDown={run(() => chain().toggleBold().run())}><b>B</b></button>
      <button className={state.italic ? "on" : ""} title={t("bubble.italic")} onMouseDown={run(() => chain().toggleItalic().run())}>
        <i style={{ fontFamily: "var(--font-serif)" }}>I</i>
      </button>
      <button className={state.strike ? "on" : ""} title={t("bubble.strike")} onMouseDown={run(() => chain().toggleStrike().run())}><s>S</s></button>
      <button className={state.code ? "on" : ""} title={t("bubble.code")} onMouseDown={run(() => chain().toggleCode().run())}><IconCode /></button>
      <span className="sep" />
      <button className={state.h2 ? "on" : ""} title={t("bubble.h2")} style={{ fontSize: 12.5, fontWeight: 600 }}
        onMouseDown={run(() => chain().toggleHeading({ level: 2 }).run())}>H2</button>
      <button className={state.quote ? "on" : ""} title={t("bubble.quote")} onMouseDown={run(() => chain().toggleBlockquote().run())}><IconQuote /></button>
    </BubbleMenu>
  );
}
