import { useEffect, useRef, type RefObject } from "react";
import { EditorContent, useEditor, useEditorState, type Editor } from "@tiptap/react";
import { BubbleMenu } from "@tiptap/react/menus";
import StarterKit from "@tiptap/starter-kit";
import { Markdown } from "@tiptap/markdown";
import { TaskItem, TaskList } from "@tiptap/extension-list";
import { TableKit } from "@tiptap/extension-table";
import { CharacterCount, Focus, Placeholder } from "@tiptap/extensions";
import { SlashCommand } from "./slashCommand";
import { IconCode, IconQuote } from "../components/Icons";
import { t } from "../lib/i18n";

type Props = {
  /** Changes when another file is opened; the editor is rebuilt for it. */
  docKey: string;
  initialMarkdown: string;
  editable: boolean;
  focusMode: boolean;
  scrollerRef: RefObject<HTMLDivElement | null>;
  onChange: (markdown: string) => void;
  onReady: (editor: Editor | null) => void;
};

function extensions() {
  return [
    StarterKit.configure({ link: { openOnClick: false } }),
    Markdown,
    TaskList,
    TaskItem.configure({ nested: true }),
    TableKit.configure({ table: { resizable: false } }),
    Placeholder.configure({
      placeholder: ({ node }) =>
        node.type.name === "heading" ? t("editor.heading", { n: node.attrs.level }) : t("editor.placeholder"),
    }),
    CharacterCount,
    Focus.configure({ className: "has-focus", mode: "shallowest" }),
    SlashCommand,
  ];
}

export function MarkdownEditor({ docKey, initialMarkdown, editable, focusMode, scrollerRef, onChange, onReady }: Props) {
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  const editor = useEditor(
    {
      extensions: extensions(),
      content: initialMarkdown,
      contentType: "markdown",
      editable,
      editorProps: { attributes: { spellcheck: "false", "aria-label": t("editor.label") } },
      onUpdate: ({ editor }) => onChangeRef.current(editor.getMarkdown()),
    },
    [docKey],
  );

  useEffect(() => { editor?.setEditable(editable); }, [editor, editable]);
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
