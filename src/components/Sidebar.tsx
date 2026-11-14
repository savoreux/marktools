import { useState } from "react";
import type { Entry } from "../lib/api";
import { t } from "../lib/i18n";
import { IconChevron, IconFile, IconFolder, IconInfo, IconPlus, IconSearch } from "./Icons";

type Props = {
  folderName: string | null;
  folderPath: string | null;
  tree: Entry[];
  activePath: string | null;
  onOpenFile: (path: string) => void;
  onPickFolder: () => void;
  onNewDoc: () => void;
  onSearch: () => void;
  onAbout: () => void;
};

export function Sidebar({ folderName, folderPath, tree, activePath, onOpenFile, onPickFolder, onNewDoc, onSearch, onAbout }: Props) {
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set());
  const toggle = (path: string) =>
    setCollapsed((prev) => {
      const next = new Set(prev);
      if (next.has(path)) next.delete(path); else next.add(path);
      return next;
    });

  const render = (entries: Entry[]) =>
    entries.map((e) =>
      e.isDir ? (
        <div key={e.path}>
          <button className="file" aria-expanded={!collapsed.has(e.path)} onClick={() => toggle(e.path)}>
            <IconChevron /><span>{e.name}</span>
          </button>
          {!collapsed.has(e.path) && <div className="kids">{render(e.children)}</div>}
        </div>
      ) : (
        <button key={e.path} className={`file${e.path === activePath ? " on" : ""}`} onClick={() => onOpenFile(e.path)} title={e.path}>
          <IconFile /><span>{e.name.replace(/\.(md|markdown)$/i, "")}</span>
        </button>
      ),
    );

  return (
    <>
      <button className="ws" onClick={onPickFolder} title={t("ws.change")}>
        <span className="ws-mark" aria-hidden="true">{(folderName ?? "M").charAt(0).toUpperCase()}</span>
        <span className="ws-text">
          <span className="ws-name" style={{ display: "block" }}>{folderName ?? t("ws.none")}</span>
          <span className="ws-path" style={{ display: "block" }}>{folderPath ?? t("ws.clickToOpen")}</span>
        </span>
      </button>
      <button className="search" onClick={onSearch}>
        <IconSearch />{t("search")}<kbd>Ctrl K</kbd>
      </button>
      <nav className="tree" aria-label={t("tree.label")}>
        {folderPath && tree.length > 0 && <div className="tlabel">{t("tree.docs")}</div>}
        {folderPath && tree.length === 0 && <div className="tree-empty">{t("tree.empty")}</div>}
        {!folderPath && (
          <button className="file" onClick={onPickFolder}><IconFolder /><span>{t("tree.openFolder")}</span></button>
        )}
        {render(tree)}
      </nav>
      <div className="side-foot">
        <button className="newdoc" onClick={onNewDoc} disabled={!folderPath} title={t("newDoc.title")}>
          <IconPlus />{t("newDoc")}
        </button>
        <button className="iconbtn" onClick={onAbout} aria-label={t("cmd.about")} title={t("cmd.about")}>
          <IconInfo />
        </button>
      </div>
    </>
  );
}
