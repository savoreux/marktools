import { useState } from "react";
import { baseName, type Entry } from "../lib/api";
import { t } from "../lib/i18n";
import { IconChevron, IconFile, IconFolder, IconFolderOpen, IconInfo, IconPlus, IconSearch } from "./Icons";

type Folder = { path: string; tree: Entry[] };

type Props = {
  folders: Folder[];
  activePath: string | null;
  onOpenFile: (path: string) => void;
  onAddFolder: () => void;
  onRemoveFolder: (path: string) => void;
  /** Right-click (or the context-menu key) on a markdown file. */
  onFileMenu: (path: string, x: number, y: number) => void;
  onNewDoc: () => void;
  onSearch: () => void;
  onAbout: () => void;
  /** The Marktools logo opens the Home screen. */
  onHome: () => void;
};

export function Sidebar({ folders, activePath, onOpenFile, onAddFolder, onRemoveFolder, onFileMenu, onNewDoc, onSearch, onAbout, onHome }: Props) {
  // Folders (open roots and subfolders) the user has collapsed.
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set());
  const toggle = (path: string) =>
    setCollapsed((prev) => {
      const next = new Set(prev);
      if (next.has(path)) next.delete(path); else next.add(path);
      return next;
    });

  // Entries arrive folders first, then markdown files, each sorted by name.
  const render = (entries: Entry[]) =>
    entries.map((e) =>
      e.isDir ? (
        <div key={e.path}>
          <button className="file dir" aria-expanded={!collapsed.has(e.path)} onClick={() => toggle(e.path)} title={e.path}>
            <IconChevron /><IconFolder size={15} /><span>{e.name}</span>
          </button>
          {!collapsed.has(e.path) && <div className="kids">{render(e.children)}</div>}
        </div>
      ) : (
        <button key={e.path} className={`file${e.path === activePath ? " on" : ""}`} onClick={() => onOpenFile(e.path)} title={e.path}
          onContextMenu={(ev) => {
            ev.preventDefault();
            // The context-menu key reports (0, 0); open next to the item instead.
            const r = ev.currentTarget.getBoundingClientRect();
            onFileMenu(e.path, ev.clientX || r.left + 24, ev.clientY || r.bottom);
          }}>
          <IconFile /><span>{e.name.replace(/\.(md|markdown)$/i, "")}</span>
        </button>
      ),
    );

  return (
    <>
      <button className="brand" onClick={onHome} title={t("home.open")}>
        <span className="brand-mark" aria-hidden="true">MT</span>
        <span className="brand-name">Marktools</span>
      </button>
      <button className="search" onClick={onSearch}>
        <IconSearch /><span className="search-text">{t("search")}</span><kbd>Ctrl K</kbd>
      </button>

      <div className="tree-head">
        <span className="tlabel">{t("tree.folders")}</span>
        <button className="iconbtn sm always" onClick={onAddFolder} aria-label={t("tree.changeFolder")} title={t("ws.change")}>
          <IconPlus />
        </button>
      </div>

      <nav className="tree" aria-label={t("tree.label")}>
        {folders.map((folder) => {
          const open = !collapsed.has(folder.path);
          return (
            <div key={folder.path} className="root-block">
              <div className="root-row">
                <button className="file dir root" aria-expanded={open} onClick={() => toggle(folder.path)} title={folder.path}>
                  <IconChevron /><IconFolder size={15} /><span>{baseName(folder.path)}</span>
                </button>
                <button className="iconbtn sm" onClick={() => onRemoveFolder(folder.path)}
                  aria-label={t("tree.removeFolder")} title={t("tree.removeFolder")}>
                  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" /></svg>
                </button>
              </div>
              {open && (
                <div className="kids">
                  {folder.tree.length ? render(folder.tree) : <div className="tree-empty">{t("tree.empty")}</div>}
                </div>
              )}
            </div>
          );
        })}
        {!folders.length && (
          <button className="file" onClick={onAddFolder}><IconFolderOpen /><span>{t("tree.openFolder")}</span></button>
        )}
      </nav>

      <div className="side-foot">
        <button className="newdoc" onClick={onNewDoc} title={t("newDoc.title")}>
          <IconPlus />{t("newDoc")}
        </button>
        <button className="iconbtn" onClick={onAbout} aria-label={t("cmd.about")} title={t("cmd.about")}>
          <IconInfo />
        </button>
      </div>
    </>
  );
}
