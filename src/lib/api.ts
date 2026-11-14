/**
 * Bridge to the Rust backend. When the UI runs in a plain browser
 * (`npm run dev` without Tauri) it falls back to an in-memory demo workspace,
 * so the interface can be developed and tested without the desktop shell.
 */
import { invoke } from "@tauri-apps/api/core";
import { DEMO_FILES, DEMO_ROOT } from "./demo";

export const DEMO_FOLDER = DEMO_ROOT;
import { t } from "./i18n";

export type Entry = { name: string; path: string; isDir: boolean; children: Entry[] };

export const isTauri = () => typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;

/* ---------- Demo workspace (browser only) ---------- */
const demo = new Map<string, string>(Object.entries(DEMO_FILES));

function demoTree(): Entry[] {
  const root: Entry = { name: DEMO_ROOT, path: DEMO_ROOT, isDir: true, children: [] };
  for (const path of [...demo.keys()].sort()) {
    const parts = path.split("/").slice(1);
    let node = root;
    parts.forEach((part, i) => {
      const full = [DEMO_ROOT, ...parts.slice(0, i + 1)].join("/");
      const isDir = i < parts.length - 1;
      let child = node.children.find((c) => c.path === full);
      if (!child) {
        child = { name: part, path: full, isDir, children: [] };
        node.children.push(child);
      }
      node = child;
    });
  }
  const sortTree = (list: Entry[]) => {
    list.sort((a, b) => Number(b.isDir) - Number(a.isDir) || a.name.localeCompare(b.name));
    list.forEach((e) => sortTree(e.children));
  };
  sortTree(root.children);
  return root.children;
}

/* ---------- Commands ---------- */
export async function pickFolder(): Promise<string | null> {
  if (!isTauri()) return DEMO_ROOT;
  const { open } = await import("@tauri-apps/plugin-dialog");
  const picked = await open({ directory: true, multiple: false, title: t("dialog.pickFolder") });
  return typeof picked === "string" ? picked : null;
}

/** Add a folder to the sidebar; returns its markdown tree. */
export async function addFolder(path: string): Promise<Entry[]> {
  if (!isTauri()) return demoTree();
  return invoke<Entry[]>("add_folder", { path });
}

/** Remove a folder from the sidebar. Nothing on disk changes. */
export async function removeFolder(path: string): Promise<void> {
  if (!isTauri()) return;
  return invoke<void>("remove_folder", { path });
}

/** Re-scan one open folder. */
export async function listFolder(path: string): Promise<Entry[]> {
  if (!isTauri()) return demoTree();
  return invoke<Entry[]>("list_folder", { path });
}

/** New document with no folder open: native save dialog, then an empty file. Null if cancelled. */
export async function createDocument(suggestedName: string): Promise<string | null> {
  if (!isTauri()) return createFile(DEMO_ROOT, suggestedName);
  return invoke<string | null>("create_document", { suggestedName });
}

/** Whether `path` lies inside folder `root` (either path separator, case-insensitive like Windows/macOS). */
export function isInside(root: string, path: string): boolean {
  const norm = (p: string) => p.replace(/\\/g, "/").replace(/\/+$/, "").toLowerCase();
  const r = norm(root), p = norm(path);
  return p === r || p.startsWith(r + "/");
}

export async function readFile(path: string): Promise<string> {
  if (!isTauri()) return demo.get(path) ?? "";
  return invoke<string>("read_file", { path });
}

export async function writeFile(path: string, contents: string): Promise<void> {
  if (!isTauri()) {
    demo.set(path, contents);
    return;
  }
  return invoke<void>("write_file", { path, contents });
}

export async function createFile(dir: string, name: string): Promise<string> {
  if (!isTauri()) {
    let path = `${dir}/${name}.md`;
    for (let n = 2; demo.has(path); n++) path = `${dir}/${name} ${n}.md`;
    demo.set(path, "");
    return path;
  }
  return invoke<string>("create_file", { dir, name });
}

export type FontFamily = { name: string; monospaced: boolean };

export async function listSystemFonts(): Promise<FontFamily[]> {
  if (!isTauri()) {
    return [
      { name: "Arial", monospaced: false }, { name: "Cascadia Code", monospaced: true },
      { name: "Consolas", monospaced: true }, { name: "Courier New", monospaced: true },
      { name: "Georgia", monospaced: false }, { name: "Segoe UI", monospaced: false },
      { name: "Times New Roman", monospaced: false }, { name: "Verdana", monospaced: false },
    ];
  }
  return invoke<FontFamily[]>("list_system_fonts");
}

export async function setWindowTitle(title: string) {
  document.title = title;
  if (!isTauri()) return;
  const { getCurrentWindow } = await import("@tauri-apps/api/window");
  await getCurrentWindow().setTitle(title);
}

export async function setFullscreen(on: boolean) {
  if (!isTauri()) return;
  const { getCurrentWindow } = await import("@tauri-apps/api/window");
  await getCurrentWindow().setFullscreen(on);
}

/* ---------- Path helpers (work with / and \ separators) ---------- */
export const baseName = (p: string) => p.split(/[\\/]/).pop() ?? p;
export const dirName = (p: string) => {
  const i = Math.max(p.lastIndexOf("/"), p.lastIndexOf("\\"));
  return i > 0 ? p.slice(0, i) : p;
};
export function relativeParts(root: string, path: string): string[] {
  const rel = path.startsWith(root) ? path.slice(root.length) : path;
  return rel.split(/[\\/]/).filter(Boolean);
}
export function flattenFiles(tree: Entry[]): Entry[] {
  return tree.flatMap((e) => (e.isDir ? flattenFiles(e.children) : [e]));
}

/* ---------- About / updates ---------- */
export type UpdateInfo = { current: string; latest: string; hasUpdate: boolean; url: string };

export async function checkForUpdate(): Promise<UpdateInfo> {
  if (!isTauri()) throw { code: "desktop_only" };
  return invoke<UpdateInfo>("check_for_update");
}

/** Open a web link in the user's default browser. */
export async function openExternal(url: string) {
  if (!isTauri()) {
    window.open(url, "_blank", "noopener,noreferrer");
    return;
  }
  const { openUrl } = await import("@tauri-apps/plugin-opener");
  await openUrl(url);
}

/* ---------- Files opened from the OS (double-click, "Open with") ---------- */
/** Returns and clears the file the OS asked us to open, if any. */
export async function takePendingOpen(): Promise<string | null> {
  if (!isTauri()) return null;
  return invoke<string | null>("take_pending_open");
}

/** Calls `handler` whenever the OS hands Marktools another file while it is running. */
export async function onOpenFileRequest(handler: () => void): Promise<() => void> {
  if (!isTauri()) return () => {};
  const { listen } = await import("@tauri-apps/api/event");
  return listen("open-file", handler);
}

/* ---------- File actions (sidebar context menu) ---------- */
/** Move a note to the system trash. */
export async function trashFile(path: string): Promise<void> {
  if (!isTauri()) {
    demo.delete(path);
    return;
  }
  return invoke<void>("trash_file", { path });
}

/** Copy a note to a place chosen in the save dialog; resolves to the new path or null. */
export async function saveAs(path: string): Promise<string | null> {
  if (!isTauri()) {
    const copy = path.replace(/(\.md|\.markdown)?$/i, " copy.md");
    demo.set(copy, demo.get(path) ?? "");
    return copy;
  }
  return invoke<string | null>("save_as", { path });
}

/** Show the file in Explorer / Finder. */
export async function revealInFolder(path: string): Promise<void> {
  if (!isTauri()) return;
  const { revealItemInDir } = await import("@tauri-apps/plugin-opener");
  await revealItemInDir(path);
}
