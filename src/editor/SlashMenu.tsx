import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from "react";
import type { SuggestionKeyDownProps, SuggestionProps } from "@tiptap/suggestion";
import { slashDesc, slashTitle, type SlashItem } from "./slashItems";
import { t } from "../lib/i18n";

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
    <div className="menu" ref={listRef} role="listbox" aria-label={t("slash.label")}>
      {items.map((item, i) => {
        const header = item.group !== group ? t((group = item.group) as SlashItem["group"]) : null;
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
              <span className="tx"><span className="t">{slashTitle(item)}</span><span className="d">{slashDesc(item)}</span></span>
              {item.md && <kbd>{item.md}</kbd>}
            </div>
          </div>
        );
      })}
      {!items.length && <div className="empty">{t("slash.none", { q: query })}</div>}
      <div className="foot"><span>{t("slash.select")}</span><span>{t("slash.apply")}</span><span>{t("slash.close")}</span></div>
    </div>
  );
});
