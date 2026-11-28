import { useEffect, useMemo, useRef, useState } from "react";
import { baseName, readFile, type Entry } from "../lib/api";
import { t, type MsgKey } from "../lib/i18n";
import { excerptOf, formatDate, notesIn, openedAt, sortEntries, type HomeSort, type HomeView } from "../lib/homeData";
import { IconFile, IconFolder, IconFolderOpen, IconPlus } from "./Icons";

type Folder = { path: string; tree: Entry[] };

type Props = {
  folders: Folder[];
  /** Folder being shown, or null for the top level (all open folders). */
  at: string | null;
  view: HomeView;
  sort: HomeSort;
  opened: Record<string, number>;
  lang: string;
  onNavigate: (at: string | null) => void;
  onOpenFile: (path: string) => void;
  onFileMenu: (path: string, x: number, y: number) => void;
  onNewDoc: (dir: string | null) => void;
  onAddFolder: () => void;
  onChangeView: (view: HomeView) => void;
  onChangeSort: (sort: HomeSort) => void;
};

const SORTS: HomeSort[] = ["modified", "created", "title", "opened"];
const sep = (p: string) => (p.includes("\\") ? "\\" : "/");
const displayName = (e: Entry) => e.name.replace(/\.(md|markdown)$/i, "");

/** A root folder as a tree entry, so the top level can be listed like any folder. */
function rootEntry(folder: Folder): Entry {
  const modified = Math.max(0, ...folder.tree.map((e) => e.modified ?? 0)) || null;
  return { name: baseName(folder.path), path: folder.path, isDir: true, children: folder.tree, modified, created: null };
}

function findEntry(entries: Entry[], path: string): Entry | null {
  for (const e of entries) {
    if (e.path === path) return e;
    if (e.isDir) {
      const hit = findEntry(e.children, path);
      if (hit) return hit;
    }
  }
  return null;
}

/* ---------- Previews ---------- */
type Preview = { title: string | null; text: string };
const previewCache = new Map<string, Preview>();
const cacheKey = (e: Entry) => `${e.path}@${e.modified ?? ""}`;

/** Read previews for the given notes (cached by path + modified time). */
function usePreviews(notes: Entry[]): Map<string, Preview> {
  const [, bump] = useState(0);
  const wanted = notes.map(cacheKey).join("|");
  useEffect(() => {
    let alive = true;
    const missing = notes.filter((n) => !previewCache.has(cacheKey(n)));
    if (!missing.length) return;
    void (async () => {
      for (const note of missing) {
        try {
          previewCache.set(cacheKey(note), excerptOf(await readFile(note.path)));
        } catch {
          previewCache.set(cacheKey(note), { title: null, text: "" });
        }
      }
      if (alive) bump((n) => n + 1);
    })();
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wanted]);
  const map = new Map<string, Preview>();
  notes.forEach((n) => { const p = previewCache.get(cacheKey(n)); if (p) map.set(n.path, p); });
  return map;
}

/* ---------- Home ---------- */
/** Folders and notes as cards (grid) or rows (list), like a notebook shelf. Esc or the logo opens it. */
export function Home(props: Props) {
  const { folders, at, view, sort, opened, lang, onNavigate, onOpenFile, onFileMenu, onNewDoc, onAddFolder } = props;
  // Where you are is shown by the breadcrumb in the top bar; Home only lists and offers actions.
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  // What to list: the open folders at the top level, otherwise the folder's contents.
  const root = at ? folders.find((f) => at === f.path || at.startsWith(f.path + sep(f.path))) ?? null : null;
  const current = at && root ? (at === root.path ? rootEntry(root) : findEntry(root.tree, at)) : null;
  const entries = useMemo(
    () => sortEntries(current ? current.children : folders.map(rootEntry), sort, opened),
    [current, folders, sort, opened],
  );

  // Notes whose preview we show: each note card, and the first notes inside each folder card.
  const shown = useMemo(() => entries.flatMap((e) => (e.isDir ? sortEntries(notesIn(e), sort, opened).slice(0, 2) : [e])).slice(0, 120),
    [entries, sort, opened]);
  const previews = usePreviews(view === "grid" ? shown : []);

  useEffect(() => {
    if (!menuOpen) return;
    const away = (e: MouseEvent) => { if (!menuRef.current?.contains(e.target as Node)) setMenuOpen(false); };
    document.addEventListener("mousedown", away);
    return () => document.removeEventListener("mousedown", away);
  }, [menuOpen]);

  const openEntry = (e: Entry) => (e.isDir ? onNavigate(e.path) : onOpenFile(e.path));
  const contextMenu = (e: Entry) => (ev: React.MouseEvent) => {
    if (e.isDir) return;
    ev.preventDefault();
    onFileMenu(e.path, ev.clientX, ev.clientY);
  };
  const itemCount = (e: Entry) => (e.children.length === 1 ? t("home.item") : t("home.items", { n: e.children.length }));
  const dateFor = (e: Entry) =>
    formatDate(sort === "created" ? e.created : sort === "opened" ? openedAt(e, opened) : e.modified, lang);

  return (
    <div className="home">
      <header className="home-head">
        <div className="home-actions">
          {at === null && (
            <button className="iconbtn" onClick={onAddFolder} title={t("ws.change")} aria-label={t("tree.changeFolder")}>
              <IconFolderOpen />
            </button>
          )}
          <button className="iconbtn" onClick={() => onNewDoc(current?.path ?? null)} title={t("home.newHere")} aria-label={t("home.newHere")}>
            <IconPlus />
          </button>
          <div className="home-menu" ref={menuRef}>
            <button className="iconbtn" aria-expanded={menuOpen} onClick={() => setMenuOpen((o) => !o)} title={t("home.viewSort")} aria-label={t("home.viewSort")}>
              {view === "grid" ? <IconGrid /> : <IconList />}
            </button>
            {menuOpen && (
              <div className="dropmenu home-dropmenu" role="menu">
                <div className="dm-label">{t("home.view")}</div>
                {(["grid", "list"] as HomeView[]).map((v) => (
                  <button key={v} role="menuitemradio" aria-checked={view === v} onClick={() => { props.onChangeView(v); setMenuOpen(false); }}>
                    <span className="dm-item">{v === "grid" ? <IconGrid /> : <IconList />}{t(v === "grid" ? "home.grid" : "home.list")}</span>
                    {view === v && <Check />}
                  </button>
                ))}
                <div className="dm-sep" />
                <div className="dm-label">{t("home.sortBy")}</div>
                {SORTS.map((s) => (
                  <button key={s} role="menuitemradio" aria-checked={sort === s} onClick={() => { props.onChangeSort(s); setMenuOpen(false); }}>
                    <span>{t(`sort.${s}` as MsgKey)}</span>
                    {sort === s && <Check />}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      </header>

      {!entries.length && <p className="home-empty">{t("home.empty")}</p>}

      {view === "grid" ? (
        <div className="home-grid">
          {entries.map((e) => e.isDir ? (
            <button key={e.path} className="hcard folder" onClick={() => openEntry(e)} title={e.path}>
              <span className="hc-tab" aria-hidden="true" />
              <span className="hc-sheets" aria-hidden="true">
                {sortEntries(notesIn(e), sort, opened).slice(0, 2).reverse().map((n, i, arr) => {
                  const p = previews.get(n.path);
                  return (
                    <span key={n.path} className={`hc-sheet s${arr.length - i}`}>
                      <span className="hs-title">{p?.title ?? displayName(n)}</span>
                      <span className="hs-text">{p?.text}</span>
                    </span>
                  );
                })}
              </span>
              <span className="hc-foot">
                <span className="hc-name"><IconFolder size={15} />{e.name}</span>
                <span className="hc-meta">{itemCount(e)}</span>
              </span>
            </button>
          ) : (
            <button key={e.path} className="hcard note" onClick={() => openEntry(e)} onContextMenu={contextMenu(e)} title={e.path}>
              <span className="hc-sheet single" aria-hidden="true">
                <span className="hs-title">{previews.get(e.path)?.title ?? displayName(e)}</span>
                <span className="hs-text">{previews.get(e.path)?.text}</span>
              </span>
              <span className="hc-foot">
                <span className="hc-name"><IconFile />{displayName(e)}</span>
                <span className="hc-meta">{dateFor(e)}</span>
              </span>
            </button>
          ))}
        </div>
      ) : (
        <div className="home-list" role="table" aria-label={current?.name ?? t("home.title")}>
          <div className="hl-row hl-head" role="row">
            {(["title", "modified", "created", "opened"] as HomeSort[]).map((col) => (
              <button key={col} role="columnheader" aria-sort={sort === col ? (col === "title" ? "ascending" : "descending") : "none"}
                className={sort === col ? "on" : undefined} onClick={() => props.onChangeSort(col)}>
                {t(`col.${col}` as MsgKey)}
              </button>
            ))}
          </div>
          {entries.map((e) => (
            <button key={e.path} role="row" className="hl-row" onClick={() => openEntry(e)} onContextMenu={contextMenu(e)} title={e.path}>
              <span role="cell" className="hl-title">
                {e.isDir ? <IconFolder size={16} /> : <IconFile />}
                <span>{e.isDir ? e.name : displayName(e)}</span>
                {e.isDir && <span className="hl-count">{itemCount(e)}</span>}
              </span>
              <span role="cell">{formatDate(e.modified, lang)}</span>
              <span role="cell">{formatDate(e.created, lang)}</span>
              <span role="cell">{formatDate(openedAt(e, opened), lang)}</span>
            </button>
          ))}
        </div>
      )}
      <p className="home-hint">{t("home.hint")}</p>
    </div>
  );
}

const IconGrid = () => (
  <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" aria-hidden="true">
    <rect x="4" y="4" width="7" height="7" rx="1.5" /><rect x="13" y="4" width="7" height="7" rx="1.5" /><rect x="4" y="13" width="7" height="7" rx="1.5" /><rect x="13" y="13" width="7" height="7" rx="1.5" />
  </svg>
);
const IconList = () => (
  <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
    <path d="M9 6h11M9 12h11M9 18h11" /><circle cx="4.5" cy="6" r="1" /><circle cx="4.5" cy="12" r="1" /><circle cx="4.5" cy="18" r="1" />
  </svg>
);
const Check = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m5 12.5 4.5 4.5L19 7.5" /></svg>
);
