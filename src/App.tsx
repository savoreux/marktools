import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Editor } from "@tiptap/react";
import {
  baseName, createFile, dirName, flattenFiles, isTauri, listWorkspace, openWorkspace, pickFolder, readFile,
  onOpenFileRequest, relativeParts, setFullscreen, setWindowTitle, takePendingOpen, writeFile, type Entry,
} from "./lib/api";
import { applyPrefs, loadPrefs, savePrefs, type Prefs, type Skin } from "./lib/prefs";
import { errorText, setLang, t, type MsgKey } from "./lib/i18n";
import { highlightMarkdown } from "./lib/highlight";
import { MarkdownEditor } from "./editor/MarkdownEditor";
import { Sidebar } from "./components/Sidebar";
import { AppearancePanel } from "./components/AppearancePanel";
import { CommandPalette, type PaletteItem } from "./components/CommandPalette";
import { AboutDialog } from "./components/AboutDialog";
import { Outline } from "./components/Outline";
import { IconChevronRight, IconFile, IconFocus, IconSidebar, IconZen } from "./components/Icons";

type Mode = "write" | "read" | "source";
type Doc = { path: string; content: string; version: number };
type SaveState = "saved" | "saving" | "error";

const GOAL = 500;
const isNarrow = () => window.matchMedia("(max-width: 820px)").matches;

export default function App() {
  const [prefs, setPrefs] = useState<Prefs>(loadPrefs);
  // Set before children render so every t() call uses the chosen language.
  setLang(prefs.lang);

  const [root, setRoot] = useState<string | null>(null);
  const [tree, setTree] = useState<Entry[]>([]);
  const [doc, setDoc] = useState<Doc | null>(null);
  const [mode, setMode] = useState<Mode>("write");
  const [focusMode, setFocusMode] = useState(false);
  const [zen, setZen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [panelOpen, setPanelOpen] = useState(false);
  const [aboutOpen, setAboutOpen] = useState(false);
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
  const openFile = useCallback(async (path: string) => {
    await flush();
    try {
      const content = await readFile(path);
      setDoc((d) => ({ path, content, version: (d?.version ?? 0) + 1 }));
      setSaveState("saved");
      update({ lastFile: path });
      scrollerRef.current?.scrollTo({ top: 0 });
      document.body.classList.remove("nav-open");
    } catch (e) {
      notify(t("toast.openFailed", { e: errorText(e) }));
    }
  }, [flush, notify, update]);

  const loadFolder = useCallback(async (folder: string, preferFile?: string | null) => {
    try {
      const entries = await openWorkspace(folder);
      setRoot(folder);
      setTree(entries);
      setLoadError(null);
      update({ folder });
      const files = flattenFiles(entries);
      const first = files.find((f) => f.path === preferFile)
        ?? files.find((f) => /^(readme|index|welcome)\.md$/i.test(f.name))
        ?? files[0];
      if (first) await openFile(first.path);
      else setDoc(null);
    } catch (e) {
      setLoadError(t("toast.folderFailed", { e: errorText(e) }));
      update({ folder: null });
    }
  }, [openFile, update]);

  const chooseFolder = useCallback(async () => {
    const folder = await pickFolder();
    if (folder) { await flush(); await loadFolder(folder); }
  }, [flush, loadFolder]);

  const newDoc = useCallback(async () => {
    if (!root) return;
    await flush();
    try {
      const dir = doc ? dirName(doc.path) : root;
      const path = await createFile(dir, t("untitled"));
      setTree(await listWorkspace());
      await openFile(path);
      setMode("write");
    } catch (e) {
      notify(t("toast.createFailed", { e: errorText(e) }));
    }
  }, [root, doc, flush, openFile, notify]);

  // A .md file handed over by the OS (double-click, "Open with") opens with its folder as the workspace.
  const openFromOs = useCallback(async () => {
    const path = await takePendingOpen();
    if (!path) return false;
    await flush();
    await loadFolder(dirName(path), path);
    return true;
  }, [flush, loadFolder]);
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
        if (await openFromOsRef.current()) return;
        const p = loadPrefs();
        if (p.folder) await loadFolder(p.folder, p.lastFile);
        else if (!isTauri()) { const f = await pickFolder(); if (f) await loadFolder(f); }
      })();
    }
    return () => { active = false; unlisten(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /* ---------- Derived UI ---------- */
  const fileName = doc ? baseName(doc.path) : null;
  const crumbParts = doc && root ? relativeParts(root, doc.path).slice(0, -1) : [];
  const folderName = root ? baseName(root) : null;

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
  useEffect(() => { document.body.classList.toggle("source", mode === "source"); }, [mode]);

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
      else if (e.key === "Escape") {
        if (panelOpen) setPanelOpen(false);
        else if (zen) toggleZen(false);
      } else if (e.key.length === 1 && !mod && (e.target as HTMLElement)?.closest?.(".ProseMirror")) {
        document.body.classList.add("is-typing");
      }
    };
    const onMove = () => document.body.classList.remove("is-typing");
    window.addEventListener("keydown", onKey);
    window.addEventListener("mousemove", onMove);
    return () => { window.removeEventListener("keydown", onKey); window.removeEventListener("mousemove", onMove); };
  }, [toggleSidebar, chooseFolder, newDoc, flush, panelOpen, zen, toggleZen]);

  // Close the appearance panel on outside click.
  useEffect(() => {
    if (!panelOpen) return;
    const h = (e: MouseEvent) => { if (!(e.target as HTMLElement).closest(".popwrap")) setPanelOpen(false); };
    document.addEventListener("mousedown", h);
    return () => document.removeEventListener("mousedown", h);
  }, [panelOpen]);

  /* ---------- Command palette ---------- */
  const paletteItems = useMemo<PaletteItem[]>(() => {
    const files = flattenFiles(tree).map((f) => ({
      group: t("palette.docs"),
      title: f.name.replace(/\.(md|markdown)$/i, ""),
      hint: root ? relativeParts(root, f.path).slice(0, -1).join(" / ") : "",
      icon: <IconFile />,
      run: () => void openFile(f.path),
    }));
    const act = (title: string, run: () => void, hint = ""): PaletteItem =>
      ({ group: t("palette.cmds"), title, hint, icon: <IconChevronRight />, run });
    const theme = (skin: Skin) => act(t("cmd.theme", { name: t(`skin.${skin}` as MsgKey) }), () => update({ skin }));
    return [
      ...files,
      act(t("newDoc"), () => void newDoc(), "Ctrl+N"),
      act(t("cmd.openFolder"), () => void chooseFolder(), "Ctrl+O"),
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
  }, [tree, root, openFile, newDoc, chooseFolder, switchMode, toggleFocus, toggleZen, update, toggleSidebar, prefs.lang]);

  /* ---------- Render ---------- */
  const minutes = Math.max(1, Math.round(words / 200));
  const ring = 50.27 * (1 - Math.min(1, words / GOAL));
  const modeLabel: Record<Mode, MsgKey> = { write: "mode.write", read: "mode.read", source: "mode.source" };

  return (
    <div className="app">
      <aside className="sidebar">
        <Sidebar folderName={folderName} folderPath={root} tree={tree} activePath={doc?.path ?? null}
          onOpenFile={(p) => void openFile(p)} onPickFolder={() => void chooseFolder()}
          onNewDoc={() => void newDoc()} onAbout={() => setAboutOpen(true)}
          onSearch={() => { document.body.classList.remove("nav-open"); setPaletteOpen(true); }} />
      </aside>
      <div className="scrim" onClick={() => document.body.classList.remove("nav-open")} />

      <main className="main">
        <header className="topbar">
          <button className="iconbtn" onClick={toggleSidebar} aria-label={t("sidebar.toggle")} title={t("sidebar.toggleTitle")}>
            <IconSidebar />
          </button>
          <div className="crumb">
            {folderName && <>{[folderName, ...crumbParts].join(" / ")} / </>}
            <b>{fileName ?? "Marktools"}</b>
          </div>
          <div className="seg" role="group" aria-label={t("mode.group")}>
            {(["write", "read", "source"] as Mode[]).map((m) => (
              <button key={m} aria-pressed={mode === m} onClick={() => switchMode(m)} disabled={!doc}>{t(modeLabel[m])}</button>
            ))}
          </div>
          <button className="iconbtn" aria-pressed={focusMode} onClick={toggleFocus} aria-label={t("focus.label")} title={t("focus.title")}>
            <IconFocus />
          </button>
          <button className="iconbtn" aria-pressed={zen} onClick={() => toggleZen()} aria-label={t("zen.label")} title={t("zen.title")}>
            <IconZen />
          </button>
          <div className="popwrap">
            <button className="iconbtn aa" aria-expanded={panelOpen} onClick={() => setPanelOpen((o) => !o)} title={t("appearance")}>Aa</button>
            {panelOpen && <AppearancePanel prefs={prefs} update={update} />}
          </div>
        </header>

        <div className="scroller" ref={scrollerRef}>
          {doc ? (
            <div className="page">
              <div hidden={mode === "source"}>
                <MarkdownEditor key={doc.version} docKey={doc.path} initialMarkdown={doc.content}
                  editable={mode === "write"} focusMode={focusMode} scrollerRef={scrollerRef}
                  onChange={onChange} onReady={setEditor} />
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
              <p>{t(root ? "welcome.pick" : "welcome.noFolder")}</p>
              {root
                ? <button className="btn" onClick={() => void newDoc()}>{t("newDoc")}</button>
                : <button className="btn" onClick={() => void chooseFolder()}>{t("welcome.openFolder")}</button>}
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
      {toast && <div className="toast" role="status">{toast}</div>}
    </div>
  );
}
