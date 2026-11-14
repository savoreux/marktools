export type Skin = "auto" | "paper" | "sepia" | "night";

export type Prefs = {
  skin: Skin;
  font: string;
  fontSize: number;
  folder: string | null;
  lastFile: string | null;
};

const KEY = "marktools.prefs";
export const DEFAULT_PREFS: Prefs = { skin: "auto", font: "Literata", fontSize: 18, folder: null, lastFile: null };

export function loadPrefs(): Prefs {
  try {
    return { ...DEFAULT_PREFS, ...JSON.parse(localStorage.getItem(KEY) ?? "{}") };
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

export function fontStack(name: string): string {
  const builtin = BUILTIN_FONTS.find((f) => f.name === name);
  if (builtin) return builtin.stack;
  const safe = name.replace(/['"\\]/g, "");
  return `'${safe}', 'Literata Variable', Georgia, serif`;
}

export function applyPrefs(p: Prefs) {
  const root = document.documentElement;
  if (p.skin === "auto") delete root.dataset.skin;
  else root.dataset.skin = p.skin;
  root.style.setProperty("--font-read", fontStack(p.font));
  root.style.setProperty("--fs", `${p.fontSize}px`);
}
