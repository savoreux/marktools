/** Data helpers for the Home screen: sorting, dates and note previews. */
import type { Entry } from "./api";
import { t } from "./i18n";

export type HomeSort = "modified" | "created" | "title" | "opened";
export type HomeView = "grid" | "list";

/** Every note under `entry` (itself if it is a note). */
export function notesIn(entry: Entry): Entry[] {
  return entry.isDir ? entry.children.flatMap(notesIn) : [entry];
}

/** When a note (or, for a folder, any note inside it) was last opened in Marktools. */
export function openedAt(entry: Entry, opened: Record<string, number>): number | null {
  if (!entry.isDir) return opened[entry.path] ?? null;
  const times = notesIn(entry).map((n) => opened[n.path]).filter((v): v is number => typeof v === "number");
  return times.length ? Math.max(...times) : null;
}

const displayName = (e: Entry) => e.name.replace(/\.(md|markdown)$/i, "");

/** Folders first, then the chosen order. Newest first for dates; missing dates last. */
export function sortEntries(entries: Entry[], sort: HomeSort, opened: Record<string, number>): Entry[] {
  const byName = (a: Entry, b: Entry) => displayName(a).localeCompare(displayName(b), undefined, { numeric: true, sensitivity: "base" });
  const key = (e: Entry): number | null =>
    sort === "modified" ? e.modified ?? null : sort === "created" ? e.created ?? null : sort === "opened" ? openedAt(e, opened) : null;
  return [...entries].sort((a, b) => {
    if (a.isDir !== b.isDir) return a.isDir ? -1 : 1;
    if (sort === "title") return byName(a, b);
    const ka = key(a), kb = key(b);
    if (ka === kb) return byName(a, b);
    if (ka === null) return 1;
    if (kb === null) return -1;
    return kb - ka;
  });
}

/** "Today 14:32", "Yesterday 01:42", "Tue 09:10" within a week, otherwise "12 Nov 2026". */
export function formatDate(ms: number | null | undefined, lang: string): string {
  if (!ms) return "—";
  const locale = lang === "id" ? "id-ID" : "en-GB";
  const date = new Date(ms);
  const time = new Intl.DateTimeFormat(locale, { hour: "2-digit", minute: "2-digit" }).format(date);
  const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const days = Math.round((startOfDay(new Date()) - startOfDay(date)) / 86_400_000);
  if (days === 0) return t("date.today", { time });
  if (days === 1) return t("date.yesterday", { time });
  if (days > 1 && days < 7) return `${new Intl.DateTimeFormat(locale, { weekday: "short" }).format(date)} ${time}`;
  return new Intl.DateTimeFormat(locale, { day: "numeric", month: "short", year: "numeric" }).format(date);
}

/** Title and a plain-text excerpt of a markdown note, for preview cards. */
export function excerptOf(markdown: string): { title: string | null; text: string } {
  const lines = markdown.replace(/\r\n/g, "\n").split("\n");
  let title: string | null = null;
  const body: string[] = [];
  let inFence = false;
  for (const raw of lines) {
    const line = raw.trim();
    if (/^(```|~~~)/.test(line)) { inFence = !inFence; continue; }
    if (inFence) continue;
    const heading = /^#{1,6}\s+(.*)$/.exec(line);
    if (heading && title === null) { title = clean(heading[1]); continue; }
    if (!line || /^(-{3,}|\*{3,}|\|[\s:-]+\|)/.test(line)) continue;
    body.push(clean(line.replace(/^(#{1,6}\s+|>\s?|[-*+]\s+\[[ xX]\]\s+|[-*+]\s+|\d+[.)]\s+)/, "")));
    if (body.join(" ").length > 400) break;
  }
  return { title, text: body.join(" ").slice(0, 400) };
}

/** Strip inline markdown and HTML so previews read as text. */
function clean(s: string): string {
  return s
    .replace(/<[^>]+>/g, "")
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/(\*\*|__|~~|`)/g, "")
    .replace(/(^|\s)[*_]([^*_]+)[*_]/g, "$1$2")
    .replace(/\$\$?([^$]+)\$\$?/g, "$1")
    .replace(/\|/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}
