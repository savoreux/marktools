import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Editor } from "@tiptap/react";
import {
  DEMO_FOLDER, addFolder, baseName, createDocument, createFile, dirName, flattenFiles, isInside, isTauri, listFolder, pickFolder, readFile,
  onOpenFileRequest, relativeParts, removeFolder, revealInFolder, saveAs, setFullscreen, trashFile, setWindowTitle, takePendingOpen, writeFile, type Entry,
} from "./lib/api";
import { applyPrefs, loadPrefs, savePrefs, type Prefs, type Skin } from "./lib/prefs";
import { errorText, setLang, t, type MsgKey } from "./lib/i18n";
import { highlightMarkdown } from "./lib/highlight";
import { MarkdownEditor } from "./editor/MarkdownEditor";
import { Sidebar } from "./components/Sidebar";
import { AppearancePanel } from "./components/AppearancePanel";
import { CommandPalette, type PaletteItem } from "./components/CommandPalette";
import { AboutDialog } from "./components/AboutDialog";
import { ContextMenu } from "./components/ContextMenu";
import { ConfirmDialog } from "./components/ConfirmDialog";
import { Outline } from "./components/Outline";
import { Tabs } from "./components/Tabs";
import { buildHtmlDocument, exportPdf as exportPdfFile, saveHtml } from "./lib/exportDoc";
import { IconChevronRight, IconExport, IconFile, IconFocus, IconSidebar, IconZen } from "./components/Icons";

type Mode = "write" | "read" | "source";
type Doc = { path: string; content: string; version: number; focus?: boolean };
type Folder = { path: string; tree: Entry[] };
type SaveState = "saved" | "saving" | "error";

const GOAL = 500;
const isNarrow = () => window.matchMedia("(max-width: 820px)").matches;

export default function App() {
  const [prefs, setPrefs] = useState<Prefs>(loadPrefs);
  // What was saved last time, read once: the launch restore works from this snapshot.
  const initialPrefs = useRef(prefs);
  // Folders and tabs are only written back once the launch restore has finished.
  const [restored, setRestored] = useState(false);
  // Set before children render so every t() call uses the chosen language.
  setLang(prefs.lang);

  const [folders, setFolders] = useState<Folder[]>([]);
  const [doc, setDoc] = useState<Doc | null>(null);
  const [mode, setMode] = useState<Mode>("write");
  const [focusMode, setFocusMode] = useState(false);
  const [zen, setZen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [panelOpen, setPanelOpen] = useState(false);
  const [aboutOpen, setAboutOpen] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [fileMenu, setFileMenu] = useState<{ path: string; x: number; y: number } | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);
  const [tabs, setTabs] = useState<string[]>([]);
  const [saveState, setSaveState] = useState<SaveState>("saved");
  const [words, setWords] = useState(0);
  const [source, setSource] = useState("");
  const [editor, setEditor] = useState<Editor | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  const scrollerRef = useRef<HTMLDivElement>(null);
  const pending = useRef<{ path: string; md: string } | null>(null);
  const saveTimer = useRef<number>(0);
  const toastTimer = useRef<number>(0);
  /** Scroll position of each tab, restored when you come back to it. */
  const scrollMemory = useRef(new Map<string, number>());
  const docRef = useRef<Doc | null>(null);
  docRef.current = doc;
  const foldersRef = useRef<Folder[]>([]);
  foldersRef.current = folders;

  const allFiles = useMemo(() => folders.flatMap((f) => flattenFiles(f.tree)), [folders]);
  const folderOf = useCallback((path: string) => foldersRef.current.find((f) => isInside(f.path, path)) ?? null, []);

  const update = useCallback((patch: Partial<Prefs>) => setPrefs((p) => ({ ...p, ...patch })), []);
  useEffect(() => { applyPrefs(prefs); savePrefs(prefs); }, [prefs]);

  const notify = useCallback((msg: string) => {
    setToast(msg);
    window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 2400);
  }, []);

  /* ---------- Saving ---------- */
  const flush = useCallback(async () => {
    window.clearTimeout(saveTimer.current);
    const job = pending.current;
    if (!job) return;
    pending.current = null;
    try {
      await writeFile(job.path, job.md);
      if (!pending.current) setSaveState("saved");
    } catch (e) {
      setSaveState("error");
      notify(t("toast.saveFailed", { e: errorText(e) }));
    }
  }, [notify]);

  const onChange = useCallback((md: string) => {
    if (!doc) return;
    pending.current = { path: doc.path, md };
    setSaveState("saving");
    window.clearTimeout(saveTimer.current);
    saveTimer.current = window.setTimeout(flush, 600);
    setWords(editor?.storage.characterCount.words() ?? 0);
  }, [doc, editor, flush]);

  // Save before the window closes or reloads.
  useEffect(() => {
    const h = () => { void flush(); };
    window.addEventListener("beforeunload", h);
    return () => window.removeEventListener("beforeunload", h);
  }, [flush]);

  /* ---------- Files ---------- */
  const openFile = useCallback(async (path: string, opts: { focus?: boolean } = {}) => {
    await flush();
    try {
      const current = docRef.current;
      if (current && scrollerRef.current) scrollMemory.current.set(current.path, scrollerRef.current.scrollTop);
      const content = await readFile(path);
      setDoc((d) => ({ path, content, version: (d?.version ?? 0) + 1, focus: opts.focus }));
      // Open as a tab next to the current one, or switch to it if already open.
      setTabs((list) => {
        if (list.includes(path)) return list;
        const at = current ? list.indexOf(current.path) : -1;
        return at < 0 ? [...list, path] : [...list.slice(0, at + 1), path, ...list.slice(at + 1)];
      });
      setSaveState("saved");
      update({ lastFile: path });
      document.body.classList.remove("nav-open");
    } catch (e) {
      notify(t("toast.openFailed", { e: errorText(e) }));
    }
  }, [flush, notify, update]);

  /** Add a folder to the sidebar (or refresh it if already there). Returns its tree, or null on failure. */
  const showFolder = useCallback(async (path: string): Promise<Entry[] | null> => {
    try {
      const tree = await addFolder(path);
      setFolders((list) => list.some((f) => f.path === path)
        ? list.map((f) => (f.path === path ? { path, tree } : f))
        : [...list, { path, tree }]);
      setLoadError(null);
      return tree;
    } catch (e) {
      setLoadError(t("toast.folderFailed", { e: errorText(e) }));
      return null;
    }
  }, []);

  const refreshFolder = useCallback(async (path: string) => {
    const tree = await listFolder(path);
    setFolders((list) => list.map((f) => (f.path === path ? { path, tree } : f)));
  }, []);

  // Remember which folders are open for the next launch.
  useEffect(() => { if (restored) update({ folders: folders.map((f) => f.path) }); }, [folders, restored, update]);

  /** "Add a folder": pick one, show it, and open a note from it if nothing is open yet. */
  const chooseFolder = useCallback(async () => {
    const folder = await pickFolder();
    if (!folder) return;
    const tree = await showFolder(folder);
    if (!tree || docRef.current) return;
    const files = flattenFiles(tree);
    const first = files.find((f) => /^(readme|index|welcome)\.md$/i.test(f.name)) ?? files[0];
    if (first) await openFile(first.path);
  }, [showFolder, openFile]);

  const hideFolder = useCallback(async (path: string) => {
    await flush();
    await removeFolder(path);
    const remaining = tabs.filter((p) => !isInside(path, p));
    setFolders((list) => list.filter((f) => f.path !== path));
    setTabs(remaining);
    if (doc && isInside(path, doc.path)) {
      if (remaining.length) await openFile(remaining[0]);
      else { setDoc(null); setEditor(null); }
    }
  }, [flush, tabs, doc, openFile]);

  /**
   * New document. With no folder open, a save dialog asks where it goes and that
   * folder joins the sidebar; otherwise it is created next to the open note.
   */
  const newDoc = useCallback(async () => {
    await flush();
    try {
      if (!foldersRef.current.length) {
        const path = await createDocument(t("untitled"));
        if (!path) return;
        if (!(await showFolder(dirName(path)))) return;
        await openFile(path, { focus: true });
      } else {
        const dir = doc ? dirName(doc.path) : foldersRef.current[0].path;
        const path = await createFile(dir, t("untitled"));
        const owner = folderOf(path);
        if (owner) await refreshFolder(owner.path);
        await openFile(path, { focus: true });
      }
      setMode("write");
    } catch (e) {
      notify(t("toast.createFailed", { e: errorText(e) }));
    }
  }, [doc, flush, showFolder, refreshFolder, folderOf, openFile, notify]);

  const closeTab = useCallback(async (path: string) => {
    const index = tabs.indexOf(path);
    if (index < 0) return;
    const rest = tabs.filter((p) => p !== path);
    scrollMemory.current.delete(path);
    if (doc?.path === path) {
      await flush();
      const next = rest[Math.min(index, rest.length - 1)];
      setTabs(rest);
      if (next) await openFile(next);
      else { setDoc(null); setEditor(null); }
    } else {
      setTabs(rest);
    }
  }, [tabs, doc, flush, openFile]);

  const cycleTab = useCallback((step: number) => {
    if (tabs.length < 2 || !doc) return;
    const i = tabs.indexOf(doc.path);
    void openFile(tabs[(i + step + tabs.length) % tabs.length]);
  }, [tabs, doc, openFile]);

  // Remember open tabs for the next launch.
  useEffect(() => { if (restored) update({ openTabs: tabs }); }, [tabs, restored, update]);

  // Restore where you were in a document when switching back to its tab.
  useEffect(() => {
    if (!doc) return;
    const top = scrollMemory.current.get(doc.path) ?? 0;
    requestAnimationFrame(() => scrollerRef.current?.scrollTo({ top }));
  }, [doc?.version]); // eslint-disable-line react-hooks/exhaustive-deps

  /* ---------- Export ---------- */
  const exportHtml = useCallback(async () => {
    setExportOpen(false);
    const current = docRef.current;
    const dom = scrollerRef.current?.querySelector<HTMLElement>(".ProseMirror");
    if (!current || !dom) return;
    try {
      const name = baseName(current.path);
      const saved = await saveHtml(name, buildHtmlDocument(name.replace(/\.(md|markdown)$/i, ""), dom, prefs.lang));
      if (saved) notify(t("export.saved", { path: saved }));
    } catch (e) {
      notify(t("export.failed", { e: errorText(e) }));
    }
  }, [prefs.lang, notify]);

  const exportPdf = useCallback(async () => {
    setExportOpen(false);
    const current = docRef.current;
    // The editor stays in the page (hidden) in Source mode, so this works from any mode.
    const dom = scrollerRef.current?.querySelector<HTMLElement>(".ProseMirror");
    if (!current || !dom) return;
    try {
      const result = await exportPdfFile(baseName(current.path), dom);
      if (result.path) notify(t("export.saved", { path: result.path }));
    } catch (e) {
      notify(t("export.failed", { e: errorText(e) }));
    }
  }, [notify]);

  /* ---------- File context menu ---------- */
  /** Open `path` if needed and wait for the editor to show it (for exports from the menu). */
  const showFile = useCallback(async (path: string) => {
    if (docRef.current?.path === path) return;
    await openFile(path);
    await new Promise((r) => setTimeout(r, 300));
  }, [openFile]);

  const saveFileAs = useCallback(async (path: string) => {
    await flush();
    try {
      const target = await saveAs(path);
      if (!target) return;
      const owner = folderOf(target);
      if (owner) await refreshFolder(owner.path);
      else if (!(await showFolder(dirName(target)))) return;
      await openFile(target);
      notify(t("file.savedAs", { path: target }));
    } catch (e) {
      notify(t("file.failed", { e: errorText(e) }));
    }
  }, [flush, folderOf, refreshFolder, showFolder, openFile, notify]);

  const deleteFile = useCallback(async (path: string) => {
    setConfirmDelete(null);
    // Save first: a pending autosave after deleting would bring the file back.
    await flush();
    try {
      await trashFile(path);
      if (tabs.includes(path)) await closeTab(path);
      const owner = folderOf(path);
      if (owner) await refreshFolder(owner.path);
      notify(t("file.deleted", { name: baseName(path) }));
    } catch (e) {
      notify(t("file.failed", { e: errorText(e) }));
    }
  }, [flush, tabs, closeTab, folderOf, refreshFolder, notify]);

  // A .md file handed over by the OS (double-click, "Open with") opens with its folder as the workspace.
  const openFromOs = useCallback(async () => {
    const path = await takePendingOpen();
    if (!path) return false;
    await flush();
    if (!folderOf(path) && !(await showFolder(dirName(path)))) return true;
    await openFile(path);
    return true;
  }, [flush, folderOf, showFolder, openFile]);
  const openFromOsRef = useRef(openFromOs);
  openFromOsRef.current = openFromOs;
  const booted = useRef(false);

  // On launch: open the file the OS gave us, otherwise reopen the last folder
  // (the browser preview opens the demo notes). Later requests arrive as events.
  useEffect(() => {
    let unlisten: () => void = () => {};
    let active = true;
    void onOpenFileRequest(() => void openFromOsRef.current()).then((stop) => {
      if (active) unlisten = stop; else stop();
    });
    if (!booted.current) {
      booted.current = true;
      void (async () => {
        const p = initialPrefs.current;
        try {
          // 1. Reopen every folder from last time (the browser preview uses the demo notes).
          const saved = p.folders.length ? p.folders : isTauri() ? [] : [DEMO_FOLDER];
          const open: string[] = [];
          const files: string[] = [];
          for (const folder of saved) {
            const tree = await showFolder(folder);
            if (!tree) continue;
            open.push(folder);
            files.push(...flattenFiles(tree).map((f) => f.path));
          }
          const reopenedTabs = p.openTabs.filter((path) => files.includes(path));
          setTabs(reopenedTabs);

          // 2. A file the OS asked us to open wins; its folder joins the sidebar if needed.
          const fromOs = await takePendingOpen();
          if (fromOs) {
            if (open.some((folder) => isInside(folder, fromOs)) || (await showFolder(dirName(fromOs)))) await openFile(fromOs);
            return;
          }

          // 3. Otherwise the note you had open last time.
          const last = p.lastFile && files.includes(p.lastFile) ? p.lastFile
            : reopenedTabs[0] ?? files.find((f) => /[\\/](readme|index|welcome)\.md$/i.test(f)) ?? files[0];
          if (last) await openFile(last);
        } finally {
          setRestored(true);
        }
      })();
    }
    return () => { active = false; unlisten(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /* ---------- Derived UI ---------- */
  const fileName = doc ? baseName(doc.path) : null;
  const fileDir = doc ? dirName(doc.path) : null;
  const pathSep = doc?.path.includes("\\") ? "\\" : "/";

  useEffect(() => {
    void setWindowTitle(fileName ? `${fileName.replace(/\.md$/i, "")} · Marktools` : "Marktools");
  }, [fileName]);

  useEffect(() => { setWords(editor?.storage.characterCount.words() ?? 0); }, [editor]);

  const switchMode = useCallback((m: Mode) => {
    if (m === "source") setSource(editor?.getMarkdown() ?? doc?.content ?? "");
    setMode(m);
  }, [editor, doc]);

  const toggleSidebar = useCallback(() => {
    if (isNarrow()) document.body.classList.toggle("nav-open");
    else document.body.classList.toggle("side-hidden");
  }, []);

  const toggleZen = useCallback((on?: boolean) => {
    setZen((z) => {
      const next = on ?? !z;
      void setFullscreen(next);
      if (next) notify(t("zen.on"));
      return next;
    });
  }, [notify]);

  const toggleFocus = useCallback(() => {
    setFocusMode((f) => { notify(t(f ? "focus.off" : "focus.on")); return !f; });
  }, [notify]);

  useEffect(() => { document.body.classList.toggle("zen", zen); }, [zen]);
  useEffect(() => { document.body.classList.toggle("mode-source", mode === "source"); }, [mode]);

  /* ---------- Keyboard ---------- */
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const mod = e.ctrlKey || e.metaKey;
      const k = e.key.toLowerCase();
      if (mod && k === "k") { e.preventDefault(); setPaletteOpen((o) => !o); }
      else if (mod && e.key === "\\") { e.preventDefault(); toggleSidebar(); }
      else if (mod && k === "o") { e.preventDefault(); void chooseFolder(); }
      else if (mod && k === "n") { e.preventDefault(); void newDoc(); }
      else if (mod && k === "s") { e.preventDefault(); void flush(); }
      else if (mod && k === "w") { e.preventDefault(); if (doc) void closeTab(doc.path); }
      else if (mod && k === "p") { e.preventDefault(); void exportPdf(); }
      else if (e.ctrlKey && e.key === "Tab") { e.preventDefault(); cycleTab(e.shiftKey ? -1 : 1); }
      else if (e.key === "Escape") {
        if (exportOpen) setExportOpen(false);
        else if (panelOpen) setPanelOpen(false);
        else if (zen) toggleZen(false);
      } else if (e.key.length === 1 && !mod && (e.target as HTMLElement)?.closest?.(".ProseMirror")) {
        document.body.classList.add("is-typing");
      }
    };
    const onMove = () => document.body.classList.remove("is-typing");
    window.addEventListener("keydown", onKey);
    window.addEventListener("mousemove", onMove);
    return () => { window.removeEventListener("keydown", onKey); window.removeEventListener("mousemove", onMove); };
  }, [toggleSidebar, chooseFolder, newDoc, flush, panelOpen, exportOpen, zen, toggleZen, doc, closeTab, exportPdf, cycleTab]);

  // Close the appearance panel and export menu on outside click.
  useEffect(() => {
    if (!panelOpen && !exportOpen) return;
    const h = (e: MouseEvent) => {
      const target = e.target as HTMLElement;
      if (!target.closest(".aa-wrap")) setPanelOpen(false);
      if (!target.closest(".export-wrap")) setExportOpen(false);
    };
    document.addEventListener("mousedown", h);
    return () => document.removeEventListener("mousedown", h);
  }, [panelOpen, exportOpen]);

  /* ---------- Command palette ---------- */
  const paletteItems = useMemo<PaletteItem[]>(() => {
    const files = allFiles.map((f) => {
      const owner = folderOf(f.path);
      return {
      group: t("palette.docs"),
      title: f.name.replace(/\.(md|markdown)$/i, ""),
      hint: owner ? [baseName(owner.path), ...relativeParts(owner.path, f.path).slice(0, -1)].join(" / ") : "",
      icon: <IconFile />,
      run: () => void openFile(f.path),
    };
    });
    const act = (title: string, run: () => void, hint = ""): PaletteItem =>
      ({ group: t("palette.cmds"), title, hint, icon: <IconChevronRight />, run });
    const theme = (skin: Skin) => act(t("cmd.theme", { name: t(`skin.${skin}` as MsgKey) }), () => update({ skin }));
    return [
      ...files,
      act(t("newDoc"), () => void newDoc(), "Ctrl+N"),
      act(t("cmd.openFolder"), () => void chooseFolder(), "Ctrl+O"),
      act(t("export.html"), () => void exportHtml()),
      act(t("export.pdf"), () => void exportPdf(), "Ctrl+P"),
      ...(doc ? [act(t("cmd.closeTab"), () => void closeTab(doc.path), "Ctrl+W")] : []),
      act(t("cmd.write"), () => switchMode("write")),
      act(t("cmd.read"), () => switchMode("read")),
      act(t("cmd.source"), () => switchMode("source")),
      act(t("cmd.focus"), toggleFocus),
      act(t("cmd.zen"), () => toggleZen(true), t("cmd.zenHint")),
      theme("auto"), theme("paper"), theme("sepia"), theme("night"), theme("custom"),
      act("Language: English", () => { update({ lang: "en" }); }),
      act("Bahasa: Indonesia", () => { update({ lang: "id" }); }),
      act(t("cmd.sidebar"), toggleSidebar, "Ctrl+\\"),
      act(t("cmd.about"), () => setAboutOpen(true)),
    ];
    // prefs.lang is listed so labels are rebuilt when the language changes.
  }, [allFiles, folderOf, openFile, newDoc, chooseFolder, switchMode, toggleFocus, toggleZen, update, toggleSidebar, prefs.lang, exportHtml, exportPdf, closeTab, doc]);

  /* ---------- Render ---------- */
  const minutes = Math.max(1, Math.round(words / 200));
  const ring = 50.27 * (1 - Math.min(1, words / GOAL));
  const modeLabel: Record<Mode, MsgKey> = { write: "mode.write", read: "mode.read", source: "mode.source" };

  return (
    <div className="app">
      <aside className="sidebar">
        <Sidebar folders={folders} activePath={doc?.path ?? null}
          onOpenFile={(p) => void openFile(p)} onAddFolder={() => void chooseFolder()}
          onRemoveFolder={(p) => void hideFolder(p)}
          onFileMenu={(path, x, y) => setFileMenu({ path, x, y })}
          onNewDoc={() => void newDoc()} onAbout={() => setAboutOpen(true)}
          onSearch={() => { document.body.classList.remove("nav-open"); setPaletteOpen(true); }} />
      </aside>
      <div className="scrim" onClick={() => document.body.classList.remove("nav-open")} />

      <main className="main">
        <header className="topbar">
          <button className="iconbtn" onClick={toggleSidebar} aria-label={t("sidebar.toggle")} title={t("sidebar.toggleTitle")}>
            <IconSidebar />
          </button>
          <div className="crumb" title={doc?.path}>
            {fileDir && <span className="crumb-dir">{fileDir}{pathSep}</span>}
            <b>{fileName ?? ""}</b>
          </div>
          <div className="seg" role="group" aria-label={t("mode.group")}>
            {(["write", "read", "source"] as Mode[]).map((m) => (
              <button key={m} aria-pressed={mode === m} onClick={() => switchMode(m)} disabled={!doc}>{t(modeLabel[m])}</button>
            ))}
          </div>
          <div className="popwrap export-wrap">
            <button className="iconbtn" aria-expanded={exportOpen} disabled={!doc} onClick={() => setExportOpen((o) => !o)}
              aria-label={t("export.menu")} title={t("export.menu")}>
              <IconExport />
            </button>
            {exportOpen && (
              <div className="dropmenu" role="menu">
                <button role="menuitem" onClick={() => void exportHtml()}>{t("export.html")}</button>
                <button role="menuitem" onClick={() => void exportPdf()}>{t("export.pdf")}<kbd>Ctrl P</kbd></button>
              </div>
            )}
          </div>
          <button className="iconbtn" aria-pressed={focusMode} onClick={toggleFocus} aria-label={t("focus.label")} title={t("focus.title")}>
            <IconFocus />
          </button>
          <button className="iconbtn" aria-pressed={zen} onClick={() => toggleZen()} aria-label={t("zen.label")} title={t("zen.title")}>
            <IconZen />
          </button>
          <div className="popwrap aa-wrap">
            <button className="iconbtn aa" aria-expanded={panelOpen} onClick={() => setPanelOpen((o) => !o)} title={t("appearance")}>Aa</button>
            {panelOpen && <AppearancePanel prefs={prefs} update={update} />}
          </div>
        </header>

        <Tabs tabs={tabs} active={doc?.path ?? null} saving={saveState === "saving"}
          onSelect={(p) => { if (p !== doc?.path) void openFile(p); }} onClose={(p) => void closeTab(p)} />

        <div className="scroller" ref={scrollerRef}>
          {doc ? (
            <div className="page">
              <div hidden={mode === "source"}>
                <MarkdownEditor key={doc.version} docKey={doc.path} initialMarkdown={doc.content}
                  editable={mode === "write"} focusMode={focusMode} scrollerRef={scrollerRef}
                  autoFocus={doc.focus} onChange={onChange} onReady={setEditor} />
              </div>
              {mode === "source" && (
                <div>
                  <p className="source-note">{t("source.before")} <code>{fileName}</code> {t("source.after")}</p>
                  <pre className="source" dangerouslySetInnerHTML={{ __html: highlightMarkdown(source) }} />
                </div>
              )}
            </div>
          ) : (
            <div className="welcome">
              <h1>Marktools</h1>
              <p>{t(folders.length ? "welcome.pick" : "welcome.noFolder")}</p>
              <div className="welcome-actions">
                <button className="btn" onClick={() => void newDoc()}>{t("newDoc")}</button>
                {!folders.length && <button className="btn-soft" onClick={() => void chooseFolder()}>{t("welcome.openFolder")}</button>}
              </div>
              <div className="hint">{t("welcome.hint")}</div>
              {loadError && <div className="loaderr">{loadError}</div>}
            </div>
          )}
        </div>

        {doc && mode !== "source" && <Outline editor={editor} scrollerRef={scrollerRef} />}

        <footer className="status">
          <span className={`save ${saveState === "saving" ? "saving" : saveState === "error" ? "error" : ""}`}>
            <span className="dot" />
            {!doc ? t("status.noDoc") : t(saveState === "saving" ? "status.saving" : saveState === "error" ? "status.error" : "status.saved")}
          </span>
          {doc && <>
            <span>{t("status.words", { n: words.toLocaleString(prefs.lang) })}</span>
            <span className="readtime">{t("status.read", { n: minutes })}</span>
            <span className="goal" title={t("status.goal", { n: GOAL })}>
              <svg width="15" height="15" viewBox="0 0 20 20" aria-hidden="true">
                <circle cx="10" cy="10" r="8" style={{ fill: "none", stroke: "var(--line)", strokeWidth: 2.6 }} />
                <circle cx="10" cy="10" r="8" transform="rotate(-90 10 10)"
                  style={{ fill: "none", stroke: "var(--accent)", strokeWidth: 2.6, strokeLinecap: "round", strokeDasharray: 50.27, strokeDashoffset: ring }} />
              </svg>
              {Math.min(words, GOAL)} / {GOAL}
            </span>
          </>}
        </footer>
      </main>

      {paletteOpen && <CommandPalette items={paletteItems} onClose={() => setPaletteOpen(false)} />}
      {aboutOpen && <AboutDialog onClose={() => setAboutOpen(false)} />}
      {fileMenu && (
        <ContextMenu x={fileMenu.x} y={fileMenu.y} label={t("file.menu")} onClose={() => setFileMenu(null)} items={[
          { label: t("file.open"), onSelect: () => void openFile(fileMenu.path) },
          { label: t("file.saveAs"), onSelect: () => void saveFileAs(fileMenu.path) },
          { kind: "separator" },
          { label: t("file.exportHtml"), onSelect: () => void showFile(fileMenu.path).then(exportHtml) },
          { label: t("file.exportPdf"), hint: "Ctrl P", onSelect: () => void showFile(fileMenu.path).then(exportPdf) },
          ...(isTauri() ? [{ label: t("file.reveal"), onSelect: () => void revealInFolder(fileMenu.path) }] : []),
          { kind: "separator" },
          { label: t("file.delete"), danger: true, onSelect: () => setConfirmDelete(fileMenu.path) },
        ]} />
      )}
      {confirmDelete && (
        <ConfirmDialog danger title={t("file.deleteTitle", { name: baseName(confirmDelete) })} body={t("file.deleteBody")}
          confirmLabel={t("file.delete")} cancelLabel={t("file.cancel")}
          onConfirm={() => void deleteFile(confirmDelete)} onCancel={() => setConfirmDelete(null)} />
      )}
      {toast && <div className="toast" role="status">{toast}</div>}
    </div>
  );
}
