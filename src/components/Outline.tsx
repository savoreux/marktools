import { useCallback, useEffect, useState, type RefObject } from "react";
import type { Editor } from "@tiptap/react";
import { t } from "../lib/i18n";

type Heading = { level: number; text: string };

/** Top-level H1–H3 elements in document order; matches the list built from the editor state. */
const HEADING_SELECTOR = ".ProseMirror > h1, .ProseMirror > h2, .ProseMirror > h3";

export function Outline({ editor, scrollerRef }: { editor: Editor | null; scrollerRef: RefObject<HTMLDivElement | null> }) {
  const [heads, setHeads] = useState<Heading[]>([]);
  const [active, setActive] = useState(0);

  // Read headings from the rendered page: it is always the live DOM the user is looking at.
  const headingEls = useCallback(
    () => [...(scrollerRef.current?.querySelectorAll<HTMLElement>(HEADING_SELECTOR) ?? [])],
    [scrollerRef],
  );

  useEffect(() => {
    if (!editor) { setHeads([]); return; }
    const collect = () => {
      const list: Heading[] = [];
      editor.state.doc.forEach((node) => {
        if (node.type.name === "heading" && node.attrs.level <= 3) {
          list.push({ level: node.attrs.level, text: node.textContent.trim() || t("untitled") });
        }
      });
      setHeads(list);
    };
    collect();
    editor.on("update", collect);
    return () => { editor.off("update", collect); };
  }, [editor]);

  useEffect(() => {
    const scroller = scrollerRef.current;
    if (!scroller) return;
    const sync = () => {
      const line = scroller.getBoundingClientRect().top + 120;
      let a = 0;
      headingEls().forEach((el, i) => { if (el.getBoundingClientRect().top < line) a = i; });
      setActive(a);
    };
    sync();
    scroller.addEventListener("scroll", sync, { passive: true });
    return () => scroller.removeEventListener("scroll", sync);
  }, [heads, scrollerRef, headingEls]);

  if (heads.length < 2) return null;

  const jump = (index: number) => {
    const el = headingEls()[index], scroller = scrollerRef.current;
    if (!el || !scroller) return;
    const delta = el.getBoundingClientRect().top - scroller.getBoundingClientRect().top - 32;
    const smooth = !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    scroller.scrollBy({ top: delta, behavior: smooth ? "smooth" : "auto" });
    setActive(index);
  };

  return (
    <nav className="outline" aria-label={t("outline.label")}>
      <div className="otitle">{t("outline.title")}</div>
      {heads.map((h, i) => (
        <button key={`${i}-${h.text}`} className={`oitem l${h.level}${i === active ? " on" : ""}`} onClick={() => jump(i)} title={h.text}>
          {h.text}
        </button>
      ))}
    </nav>
  );
}
