import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from "react";
import type { SuggestionKeyDownProps, SuggestionProps } from "@tiptap/suggestion";
import type { SlashItem } from "./slashItems";

export type SlashMenuProps = SuggestionProps<SlashItem, SlashItem>;
export type SlashMenuHandle = { onKeyDown: (props: SuggestionKeyDownProps) => boolean };

export const SlashMenu = forwardRef<SlashMenuHandle, SlashMenuProps>(function SlashMenu({ items, command, query }, ref) {
  const [index, setIndex] = useState(0);
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => setIndex(0), [items]);
  useEffect(() => {
    listRef.current?.querySelector(".item.active")?.scrollIntoView({ block: "nearest" });
  }, [index]);

  useImperativeHandle(ref, () => ({
    onKeyDown: ({ event }) => {
      if (!items.length) return false;
      if (event.key === "ArrowDown") { setIndex((i) => (i + 1) % items.length); return true; }
      if (event.key === "ArrowUp") { setIndex((i) => (i - 1 + items.length) % items.length); return true; }
      if (event.key === "Enter" || event.key === "Tab") { command(items[index]); return true; }
      return false;
    },
  }), [items, index, command]);

  let group = "";
  return (
    <div className="menu" ref={listRef} role="listbox" aria-label="Perintah blok">
      {items.map((item, i) => {
        const header = item.group !== group ? (group = item.group) : null;
        return (
          <div key={item.id}>
            {header && <div className="group">{header}</div>}
            <div
              className={`item${i === index ? " active" : ""}`}
              role="option"
              aria-selected={i === index}
              onMouseEnter={() => setIndex(i)}
              onMouseDown={(e) => { e.preventDefault(); command(item); }}
            >
              <span className="ico">{item.icon}</span>
              <span className="tx"><span className="t">{item.title}</span><span className="d">{item.desc}</span></span>
              {item.md && <kbd>{item.md}</kbd>}
            </div>
          </div>
        );
      })}
      {!items.length && <div className="empty">Tidak ada perintah untuk “{query}”</div>}
      <div className="foot"><span>↑↓ pilih</span><span>↵ pakai</span><span>esc tutup</span></div>
    </div>
  );
});
