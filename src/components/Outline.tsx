import { useCallback, useEffect, useState, type RefObject } from "react";
import type { Editor } from "@tiptap/react";
import { t } from "../lib/i18n";

type Heading = { level: number; text: string; pos: number };

export function Outline({ editor, scrollerRef }: { editor: Editor | null; scrollerRef: RefObject<HTMLDivElement | null> }) {
  const [heads, setHeads] = useState<Heading[]>([]);
  const [active, setActive] = useState(0);

  const domFor = useCallback((pos: number) => editor?.view.nodeDOM(pos) as HTMLElement | null, [editor]);

  useEffect(() => {
    if (!editor) { setHeads([]); return; }
    const collect = () => {
      const list: Heading[] = [];
      editor.state.doc.forEach((node, offset) => {
        if (node.type.name === "heading" && node.attrs.level <= 3) {
          list.push({ level: node.attrs.level, text: node.textContent.trim() || t("untitled"), pos: offset });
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
      heads.forEach((h, i) => {
        const el = domFor(h.pos);
        if (el && el.getBoundingClientRect().top < line) a = i;
      });
      setActive(a);
    };
    sync();
    scroller.addEventListener("scroll", sync, { passive: true });
    return () => scroller.removeEventListener("scroll", sync);
  }, [heads, scrollerRef, domFor]);

  if (heads.length < 2) return null;

  const jump = (h: Heading) => {
    const el = domFor(h.pos), scroller = scrollerRef.current;
    if (!el || !scroller) return;
    const delta = el.getBoundingClientRect().top - scroller.getBoundingClientRect().top - 32;
    const smooth = !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    scroller.scrollBy({ top: delta, behavior: smooth ? "smooth" : "auto" });
  };

  return (
    <nav className="outline" aria-label={t("outline.label")}>
      <div className="otitle">{t("outline.title")}</div>
      {heads.map((h, i) => (
        <button key={`${h.pos}`} className={`oitem l${h.level}${i === active ? " on" : ""}`} onClick={() => jump(h)} title={h.text}>
          {h.text}
        </button>
      ))}
    </nav>
  );
}
