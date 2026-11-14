import { useState } from "react";
import type { Entry } from "../lib/api";
import { IconChevron, IconFile, IconFolder, IconPlus, IconSearch } from "./Icons";

type Props = {
  folderName: string | null;
  folderPath: string | null;
  tree: Entry[];
  activePath: string | null;
  onOpenFile: (path: string) => void;
  onPickFolder: () => void;
  onNewDoc: () => void;
  onSearch: () => void;
};

export function Sidebar({ folderName, folderPath, tree, activePath, onOpenFile, onPickFolder, onNewDoc, onSearch }: Props) {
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
      <button className="ws" onClick={onPickFolder} title="Ganti folder (Ctrl+O)">
        <span className="ws-mark" aria-hidden="true">{(folderName ?? "M").charAt(0).toUpperCase()}</span>
        <span className="ws-text">
          <span className="ws-name" style={{ display: "block" }}>{folderName ?? "Belum ada folder"}</span>
          <span className="ws-path" style={{ display: "block" }}>{folderPath ?? "Klik untuk membuka folder"}</span>
        </span>
      </button>
      <button className="search" onClick={onSearch}>
        <IconSearch />Cari atau perintah<kbd>Ctrl K</kbd>
      </button>
      <nav className="tree" aria-label="Berkas">
        {folderPath && tree.length > 0 && <div className="tlabel">Dokumen</div>}
        {folderPath && tree.length === 0 && (
          <div className="tree-empty">Belum ada file .md di folder ini. Buat dokumen pertama Anda di bawah.</div>
        )}
        {!folderPath && (
          <button className="file" onClick={onPickFolder}><IconFolder /><span>Buka folder…</span></button>
        )}
        {render(tree)}
      </nav>
      <button className="newdoc" onClick={onNewDoc} disabled={!folderPath} title="Dokumen baru (Ctrl+N)">
        <IconPlus />Dokumen baru
      </button>
    </>
  );
}
