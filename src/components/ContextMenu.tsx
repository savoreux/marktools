import { useEffect, useLayoutEffect, useRef, useState } from "react";

export type MenuItem =
  | { kind?: "item"; label: string; hint?: string; danger?: boolean; checked?: boolean; icon?: string; onSelect: () => void }
  | { kind: "separator" }
  | { kind: "label"; label: string };

type Props = { x: number; y: number; items: MenuItem[]; label: string; onClose: () => void };

/** Right-click menu at the pointer. Closes on outside click, scroll, Escape or after a choice. */
export function ContextMenu({ x, y, items, label, onClose }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState({ left: x, top: y });

  // Keep the menu inside the window.
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const { width, height } = el.getBoundingClientRect();
    setPos({
      left: Math.max(8, Math.min(x, window.innerWidth - width - 8)),
      top: Math.max(8, Math.min(y, window.innerHeight - height - 8)),
    });
    el.querySelector<HTMLButtonElement>("button")?.focus();
  }, [x, y]);

  useEffect(() => {
    const away = (e: Event) => { if (!ref.current?.contains(e.target as Node)) onClose(); };
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); onClose(); return; }
      if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
      e.preventDefault();
      const buttons = [...(ref.current?.querySelectorAll<HTMLButtonElement>("button") ?? [])];
      const i = buttons.indexOf(document.activeElement as HTMLButtonElement);
      buttons[(i + (e.key === "ArrowDown" ? 1 : -1) + buttons.length) % buttons.length]?.focus();
    };
    document.addEventListener("mousedown", away, true);
    document.addEventListener("contextmenu", away, true);
    window.addEventListener("keydown", key, true);
    window.addEventListener("blur", onClose);
    window.addEventListener("resize", onClose);
    document.addEventListener("scroll", onClose, true);
    return () => {
      document.removeEventListener("mousedown", away, true);
      document.removeEventListener("contextmenu", away, true);
      window.removeEventListener("keydown", key, true);
      window.removeEventListener("blur", onClose);
      window.removeEventListener("resize", onClose);
      document.removeEventListener("scroll", onClose, true);
    };
  }, [onClose]);

  return (
    <div ref={ref} className="ctxmenu" role="menu" aria-label={label} style={pos}
      onContextMenu={(e) => e.preventDefault()}>
      {items.map((item, i) =>
        item.kind === "separator" ? (
          <div key={`sep-${i}`} className="ctx-sep" role="separator" />
        ) : item.kind === "label" ? (
          <div key={`label-${i}`} className="ctx-label">{item.label}</div>
        ) : (
          <button key={`${i}-${item.label}`} role={item.checked === undefined ? "menuitem" : "menuitemcheckbox"}
            aria-checked={item.checked} className={item.danger ? "danger" : undefined}
            onClick={() => { onClose(); item.onSelect(); }}>
            <span className="ctx-main">
              {item.icon !== undefined && <span className="ctx-icon" aria-hidden="true">{item.icon}</span>}
              {item.label}
            </span>
            {item.hint && <kbd>{item.hint}</kbd>}
            {item.checked && (
              <svg className="ctx-check" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m5 12.5 4.5 4.5L19 7.5" /></svg>
            )}
          </button>
        ),
      )}
    </div>
  );
}
