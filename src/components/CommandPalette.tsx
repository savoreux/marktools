import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { t } from "../lib/i18n";

export type PaletteItem = { group: string; title: string; hint?: string; icon: ReactNode; run: () => void };

type Props = { items: PaletteItem[]; onClose: () => void };

export function CommandPalette({ items, onClose }: Props) {
  const [query, setQuery] = useState("");
  const [index, setIndex] = useState(0);
  const listRef = useRef<HTMLDivElement>(null);

  const filtered = useMemo(() => {
    const q = query.toLowerCase().trim();
    return items.filter((i) => !q || i.title.toLowerCase().includes(q) || (i.hint ?? "").toLowerCase().includes(q));
  }, [items, query]);

  useEffect(() => setIndex(0), [query]);
  useEffect(() => {
    listRef.current?.querySelector(".pitem.active")?.scrollIntoView({ block: "nearest" });
  }, [index]);

  const run = (i: number) => {
    const item = filtered[i];
    onClose();
    item?.run();
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    const n = filtered.length;
    if ((e.key === "ArrowDown" || e.key === "ArrowUp") && n) {
      e.preventDefault();
      setIndex((i) => (i + (e.key === "ArrowDown" ? 1 : -1) + n) % n);
    } else if (e.key === "Enter") {
      e.preventDefault();
      run(index);
    } else if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      onClose();
    }
  };

  let group = "";
  return (
    <div className="pscrim" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="palette" role="dialog" aria-label={t("palette.placeholder")}>
        <input autoFocus placeholder={t("palette.placeholder")} value={query}
          onChange={(e) => setQuery(e.target.value)} onKeyDown={onKeyDown} aria-label={t("palette.placeholder")} />
        <div className="plist" ref={listRef} role="listbox">
          {filtered.map((item, i) => {
            const header = item.group !== group ? (group = item.group) : null;
            return (
              <div key={`${item.group}:${item.title}:${i}`}>
                {header && <div className="group">{header}</div>}
                <div className={`pitem${i === index ? " active" : ""}`} role="option" aria-selected={i === index}
                  onMouseEnter={() => setIndex(i)} onMouseDown={(e) => { e.preventDefault(); run(i); }}>
                  {item.icon}<span>{item.title}</span>{item.hint && <span className="hint">{item.hint}</span>}
                </div>
              </div>
            );
          })}
          {!filtered.length && <div className="empty">{t("palette.empty")}</div>}
        </div>
      </div>
    </div>
  );
}
