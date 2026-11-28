import type { Lang } from "./i18n";
import type { HomeSort, HomeView } from "./homeData";

export type Skin = "auto" | "paper" | "sepia" | "night" | "custom";
export type CustomColors = { bg: string; fg: string; accent: string };

export type Prefs = {
  skin: Skin;
  custom: CustomColors;
  /** Font for the writing itself. */
  font: string;
  /** Monospaced font for code blocks, inline code and the Source view. */
  codeFont: string;
  fontSize: number;
  lang: Lang;
  /** Folders open in the sidebar, in order. */
  folders: string[];
  lastFile: string | null;
  /** Paths open as tabs, in order. */
  openTabs: string[];
  /** Home screen layout and order. */
  homeView: HomeView;
  homeSort: HomeSort;
  /** When each note was last opened (ms), for "Last opened" on the Home screen. */
  opened: Record<string, number>;
};

const KEY = "marktools.prefs";
export const DEFAULT_CUSTOM: CustomColors = { bg: "#FBFAF8", fg: "#2B2B2B", accent: "#2F6FEB" };
export const DEFAULT_PREFS: Prefs = {
  skin: "auto",
  custom: DEFAULT_CUSTOM,
  font: "Literata",
  codeFont: "JetBrains Mono",
  fontSize: 18,
  lang: "en",
  folders: [],
  lastFile: null,
  openTabs: [],
  homeView: "grid",
  homeSort: "modified",
  opened: {},
};

export function loadPrefs(): Prefs {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? "{}");
    // v0.1 kept a single "folder"; carry it over.
    const folders: string[] = Array.isArray(saved.folders) ? saved.folders : saved.folder ? [saved.folder] : [];
    delete saved.folder;
    return { ...DEFAULT_PREFS, ...saved, folders, custom: { ...DEFAULT_CUSTOM, ...saved.custom } };
  } catch {
    return DEFAULT_PREFS;
  }
}

export function savePrefs(prefs: Prefs) {
  try {
    localStorage.setItem(KEY, JSON.stringify(prefs));
  } catch {
    /* storage unavailable: preferences just won't persist */
  }
}

export const BUILTIN_FONTS = [
  { name: "Literata", stack: "'Literata Variable', Georgia, serif" },
  { name: "Inter", stack: "'Inter Variable', system-ui, sans-serif" },
  { name: "JetBrains Mono", stack: "'JetBrains Mono Variable', ui-monospace, monospace" },
];

export const BUILTIN_CODE_FONTS = [
  { name: "JetBrains Mono", stack: "'JetBrains Mono Variable', ui-monospace, monospace" },
];

/** CSS font stack for the code font, always ending in a monospace fallback. */
export function codeFontStack(name: string): string {
  const builtin = BUILTIN_CODE_FONTS.find((f) => f.name === name);
  if (builtin) return builtin.stack;
  const safe = name.replace(/['"\\]/g, "");
  return `'${safe}', 'JetBrains Mono Variable', ui-monospace, monospace`;
}

export function fontStack(name: string): string {
  const builtin = BUILTIN_FONTS.find((f) => f.name === name);
  if (builtin) return builtin.stack;
  const safe = name.replace(/['"\\]/g, "");
  return `'${safe}', 'Literata Variable', Georgia, serif`;
}

/* ---------- Colour helpers for custom themes ---------- */
const HEX = /^#([0-9a-f]{6})$/i;
export const isHex = (v: string) => HEX.test(v);

function luminance(hex: string): number {
  const n = parseInt(hex.slice(1), 16);
  const channel = (c: number) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel((n >> 16) & 255) + 0.7152 * channel((n >> 8) & 255) + 0.0722 * channel(n & 255);
}

/** WCAG contrast ratio between two #rrggbb colours (1–21). */
export function contrastRatio(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

const CUSTOM_VARS = ["--bg", "--fg", "--accent"] as const;

export function applyPrefs(p: Prefs) {
  const root = document.documentElement;
  if (p.skin === "auto") delete root.dataset.skin;
  else root.dataset.skin = p.skin;

  if (p.skin === "custom" && isHex(p.custom.bg) && isHex(p.custom.fg) && isHex(p.custom.accent)) {
    root.style.setProperty("--bg", p.custom.bg);
    root.style.setProperty("--fg", p.custom.fg);
    root.style.setProperty("--accent", p.custom.accent);
    root.style.colorScheme = luminance(p.custom.bg) < 0.2 ? "dark" : "light";
    // A light accent (white, yellow…) needs a dark check mark to stay visible.
    root.style.setProperty("--check-icon", luminance(p.custom.accent) > 0.45 ? "var(--check-dark)" : "var(--check-light)");
  } else {
    CUSTOM_VARS.forEach((v) => root.style.removeProperty(v));
    root.style.removeProperty("--check-icon");
    root.style.removeProperty("color-scheme");
  }
  root.style.setProperty("--font-read", fontStack(p.font));
  root.style.setProperty("--font-mono", codeFontStack(p.codeFont));
  root.style.setProperty("--fs", `${p.fontSize}px`);
}
