import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Editor } from "@tiptap/react";
import {
  baseName, createFile, dirName, flattenFiles, isTauri, listWorkspace, openWorkspace, pickFolder, readFile,
  relativeParts, setFullscreen, setWindowTitle, writeFile, type Entry,
} from "./lib/api";
import { applyPrefs, loadPrefs, savePrefs, type Prefs } from "./lib/prefs";
import { highlightMarkdown } from "./lib/highlight";
import { MarkdownEditor } from "./editor/MarkdownEditor";
import { Sidebar } from "./components/Sidebar";
import { AppearancePanel } from "./components/AppearancePanel";
import { CommandPalette, type PaletteItem } from "./components/CommandPalette";
import { Outline } from "./components/Outline";
import { IconChevronRight, IconFile, IconFocus, IconSidebar, IconZen } from "./components/Icons";

type Mode = "write" | "read" | "source";
type Doc = { path: string; content: string; version: number };
type SaveState = "saved" | "saving" | "error";

const GOAL = 500;
const isNarrow = () => window.matchMedia("(max-width: 820px)").matches;

export default function App() {
  const [prefs, setPrefs] = useState<Prefs>(loadPrefs);
  const [root, setRoot] = useState<string | null>(null);
  const [tree, setTree] = useState<Entry[]>([]);
  const [doc, setDoc] = useState<Doc | null>(null);
  const [mode, setMode] = useState<Mode>("write");
  const [focusMode, setFocusMode] = useState(false);
  const [zen, setZen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [panelOpen, setPanelOpen] = useState(false);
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
    toastTimer.current = window.setTimeout(() => setToast(null), 2200);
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
      notify(`Gagal menyimpan: ${String(e)}`);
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
      notify(`Tidak bisa membuka file: ${String(e)}`);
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
        ?? files.find((f) => /^(readme|index|selamat datang)\.md$/i.test(f.name))
        ?? files[0];
      if (first) await openFile(first.path);
      else setDoc(null);
    } catch (e) {
      setLoadError(`Folder tidak bisa dibuka: ${String(e)}`);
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
      const path = await createFile(dir, "Tanpa judul");
      setTree(await listWorkspace());
      await openFile(path);
      setMode("write");
    } catch (e) {
      notify(`Tidak bisa membuat dokumen: ${String(e)}`);
    }
  }, [root, doc, flush, openFile, notify]);

  // Reopen the last folder on launch (the browser preview opens the demo notes).
  useEffect(() => {
    const p = loadPrefs();
    if (p.folder) void loadFolder(p.folder, p.lastFile);
    else if (!isTauri()) void pickFolder().then((f) => { if (f) void loadFolder(f); });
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
      if (next) notify("Mode zen aktif. Tekan Esc untuk keluar");
      return next;
    });
  }, [notify]);

  const toggleFocus = useCallback(() => {
    setFocusMode((f) => { notify(f ? "Mode fokus mati" : "Mode fokus aktif"); return !f; });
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
      group: "Dokumen",
      title: f.name.replace(/\.(md|markdown)$/i, ""),
      hint: root ? relativeParts(root, f.path).slice(0, -1).join(" / ") : "",
      icon: <IconFile />,
      run: () => void openFile(f.path),
    }));
    const act = (title: string, run: () => void, hint = ""): PaletteItem => ({ group: "Perintah", title, hint, icon: <IconChevronRight />, run });
    return [
      ...files,
      act("Dokumen baru", () => void newDoc(), "Ctrl+N"),
      act("Buka folder lain", () => void chooseFolder(), "Ctrl+O"),
      act("Mode tulis", () => switchMode("write")),
      act("Mode baca", () => switchMode("read")),
      act("Lihat sumber markdown", () => switchMode("source")),
      act("Nyalakan atau matikan mode fokus", toggleFocus),
      act("Masuk mode zen", () => toggleZen(true), "Esc untuk keluar"),
      act("Tema otomatis (ikuti sistem)", () => update({ skin: "auto" })),
      act("Tema Paper", () => update({ skin: "paper" })),
      act("Tema Sepia", () => update({ skin: "sepia" })),
      act("Tema Night", () => update({ skin: "night" })),
      act("Tampilkan atau sembunyikan sidebar", toggleSidebar, "Ctrl+\\"),
    ];
  }, [tree, root, openFile, newDoc, chooseFolder, switchMode, toggleFocus, toggleZen, update, toggleSidebar]);

  /* ---------- Render ---------- */
  const minutes = Math.max(1, Math.round(words / 200));
  const ring = 50.27 * (1 - Math.min(1, words / GOAL));

  return (
    <div className="app">
      <aside className="sidebar">
        <Sidebar folderName={folderName} folderPath={root} tree={tree} activePath={doc?.path ?? null}
          onOpenFile={(p) => void openFile(p)} onPickFolder={() => void chooseFolder()}
          onNewDoc={() => void newDoc()} onSearch={() => { document.body.classList.remove("nav-open"); setPaletteOpen(true); }} />
      </aside>
      <div className="scrim" onClick={() => document.body.classList.remove("nav-open")} />

      <main className="main">
        <header className="topbar">
          <button className="iconbtn" onClick={toggleSidebar} aria-label="Tampilkan atau sembunyikan sidebar" title="Sidebar (Ctrl+\)">
            <IconSidebar />
          </button>
          <div className="crumb">
            {folderName && <>{[folderName, ...crumbParts].join(" / ")} / </>}
            <b>{fileName ?? "Marktools"}</b>
          </div>
          <div className="seg" role="group" aria-label="Mode">
            {(["write", "read", "source"] as Mode[]).map((m) => (
              <button key={m} aria-pressed={mode === m} onClick={() => switchMode(m)} disabled={!doc}>
                {m === "write" ? "Tulis" : m === "read" ? "Baca" : "Sumber"}
              </button>
            ))}
          </div>
          <button className="iconbtn" aria-pressed={focusMode} onClick={toggleFocus} aria-label="Mode fokus" title="Mode fokus: redupkan paragraf lain">
            <IconFocus />
          </button>
          <button className="iconbtn" aria-pressed={zen} onClick={() => toggleZen()} aria-label="Mode zen" title="Mode zen: layar penuh tanpa UI">
            <IconZen />
          </button>
          <div className="popwrap">
            <button className="iconbtn aa" aria-expanded={panelOpen} onClick={() => setPanelOpen((o) => !o)} title="Tampilan">Aa</button>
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
                  <p className="source-note">Isi file <code>{fileName}</code> di disk, persis seperti yang dibaca aplikasi lain.</p>
                  <pre className="source" dangerouslySetInnerHTML={{ __html: highlightMarkdown(source) }} />
                </div>
              )}
            </div>
          ) : (
            <div className="welcome">
              <h1>Marktools</h1>
              <p>
                {root
                  ? "Pilih dokumen di sidebar, atau buat dokumen baru untuk mulai menulis."
                  : "Buka folder berisi catatan markdown Anda. Semua tulisan tetap tersimpan sebagai file .md biasa di folder itu."}
              </p>
              {root
                ? <button className="btn" onClick={() => void newDoc()}>Dokumen baru</button>
                : <button className="btn" onClick={() => void chooseFolder()}>Buka folder</button>}
              <div className="hint">Ctrl+O buka folder · Ctrl+K cari · Ctrl+N dokumen baru</div>
              {loadError && <div className="loaderr">{loadError}</div>}
            </div>
          )}
        </div>

        {doc && mode !== "source" && <Outline editor={editor} scrollerRef={scrollerRef} />}

        <footer className="status">
          <span className={`save ${saveState === "saving" ? "saving" : saveState === "error" ? "error" : ""}`}>
            <span className="dot" />
            {!doc ? "Tidak ada dokumen" : saveState === "saving" ? "Menyimpan…" : saveState === "error" ? "Gagal menyimpan" : "Tersimpan"}
          </span>
          {doc && <>
            <span>{words.toLocaleString("id-ID")} kata</span>
            <span className="readtime">{minutes} menit baca</span>
            <span className="goal" title={`Target menulis: ${GOAL} kata`}>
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
      {toast && <div className="toast" role="status">{toast}</div>}
    </div>
  );
}
