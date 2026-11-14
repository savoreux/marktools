import { baseName } from "../lib/api";
import { t } from "../lib/i18n";

type Props = {
  tabs: string[];
  active: string | null;
  saving: boolean;
  onSelect: (path: string) => void;
  onClose: (path: string) => void;
};

/** One tab per open document. Middle-click or the × closes a tab. */
export function Tabs({ tabs, active, saving, onSelect, onClose }: Props) {
  if (!tabs.length) return null;
  return (
    <div className="tabs" role="tablist" aria-label={t("tabs.label")}>
      {tabs.map((path) => {
        const on = path === active;
        return (
          <div key={path} role="tab" aria-selected={on} tabIndex={on ? 0 : -1} title={path}
            className={`tab${on ? " on" : ""}`}
            onClick={() => onSelect(path)}
            onAuxClick={(e) => { if (e.button === 1) { e.preventDefault(); onClose(path); } }}
            onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onSelect(path); } }}>
            <span className="tab-name">{baseName(path).replace(/\.(md|markdown)$/i, "")}</span>
            {on && saving && <span className="tab-dot" aria-hidden="true" />}
            <button className="tab-x" aria-label={t("tabs.close")} title={t("tabs.close")}
              onClick={(e) => { e.stopPropagation(); onClose(path); }}>
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" /></svg>
            </button>
          </div>
        );
      })}
    </div>
  );
}
