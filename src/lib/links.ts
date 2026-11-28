/**
 * Link helpers. Links are stored as ordinary markdown `[text](href)`:
 * - websites:          https://example.com
 * - headings here:     #section-title
 * - other notes/files: relative paths such as `../Journal/2026-11-14.md#morning`
 *   (relative, so links keep working when the folder moves or syncs).
 */

/** GitHub-style heading anchor: "Your files stay yours!" → "your-files-stay-yours". */
export function slugify(text: string): string {
  return text
    .trim()
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^\p{L}\p{N}\s-]/gu, "")
    .replace(/\s+/g, "-");
}

export const isWebLink = (href: string) => /^(https?:|mailto:|tel:)/i.test(href);

const splitPath = (p: string) => p.replace(/\\/g, "/").split("/").filter((s, i) => s !== "" || i === 0);

/** Resolve "." and ".." segments. Keeps a leading "" (POSIX root) or drive ("C:"). */
function normalizeParts(parts: string[]): string[] {
  const out: string[] = [];
  for (const part of parts) {
    if (part === ".") continue;
    if (part === ".." && out.length > 1) out.pop();
    else out.push(part);
  }
  return out;
}

/** Relative href from the folder `fromDir` to file `to` (both absolute). URL-encoded per segment. */
export function relativeHref(fromDir: string, to: string): string {
  const a = normalizeParts(splitPath(fromDir));
  const b = normalizeParts(splitPath(to));
  // Different drive (Windows): only an absolute file URL works.
  if (a[0]?.toLowerCase() !== b[0]?.toLowerCase()) return "file:///" + b.map(encodeURIComponent).join("/").replace(/%3A/i, ":");
  let common = 0;
  while (common < a.length && common < b.length && a[common].toLowerCase() === b[common].toLowerCase()) common++;
  const up = a.slice(common).map(() => "..");
  return [...up, ...b.slice(common)].map((s) => (s === ".." ? s : encodeURIComponent(s))).join("/") || ".";
}

/** Absolute path a relative or file:// href points to, from the note in folder `fromDir`. */
export function resolveHref(fromDir: string, href: string): string {
  const sep = fromDir.includes("\\") ? "\\" : "/";
  let path = decodeURIComponent(href);
  if (/^file:\/\//i.test(path)) {
    path = path.replace(/^file:\/\/\/?/i, "");
    // file:///C:/x → C:/x on Windows; file:///home/x → /home/x elsewhere
    if (!/^[a-z]:/i.test(path)) path = "/" + path;
  } else if (!/^([a-z]:[\\/]|[\\/])/i.test(path)) {
    path = `${fromDir}/${path}`;
  }
  const parts = normalizeParts(splitPath(path));
  return parts.join(sep);
}

/** Split "notes/a.md#heading" into its path and (decoded) fragment. */
export function splitHref(href: string): { path: string; fragment: string | null } {
  const i = href.indexOf("#");
  if (i < 0) return { path: href, fragment: null };
  return { path: href.slice(0, i), fragment: decodeURIComponent(href.slice(i + 1)) || null };
}
