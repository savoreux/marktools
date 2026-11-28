import { useEffect, useMemo, useRef, useState } from "react";
import { baseName, dirName, pickAnyFile } from "../lib/api";
import { t } from "../lib/i18n";
import { isWebLink, relativeHref, slugify } from "../lib/links";

export type LinkKind = "web" | "file" | "heading";
export type LinkEdit = {
  /** Existing link being edited, if any. */
  href: string;
  /** True when nothing is selected, so the dialog also asks for the text. */
  needsText: boolean;
};

/** Event the slash command fires to ask the editor for a new link. */
export const LINK_EVENT = "marktools:insert-link";

type Props = {
  edit: LinkEdit;
  /** Path of the note being edited (links to files are made relative to it). */
  docPath: string;
  /** Markdown files in the open folders. */
  files: string[];
  /** Headings of the current note. */
  headings: { level: number; text: string }[];
  onSave: (href: string, text: string) => void;
  onRemove?: () => void;
  onCancel: () => void;
};

const kindOf = (href: string): LinkKind => (!href || isWebLink(href) ? "web" : href.startsWith("#") ? "heading" : "file");

/** Insert or edit a link to a website, another note or file, or a heading in this note. */
export function LinkDialog({ edit, docPath, files, headings, onSave, onRemove, onCancel }: Props) {
  const [kind, setKind] = useState<LinkKind>(kindOf(edit.href));
  const [url, setUrl] = useState(kindOf(edit.href) === "web" ? edit.href : "");
  const [target, setTarget] = useState(kindOf(edit.href) === "web" ? "" : edit.href);
  const [text, setText] = useState("");
  const [query, setQuery] = useState("");
  const firstRef = useRef<HTMLInputElement>(null);
  const fromDir = dirName(docPath);

  useEffect(() => { firstRef.current?.focus(); }, [kind]);
  useEffect(() => {
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); onCancel(); } };
    window.addEventListener("keydown", key, true);
    return () => window.removeEventListener("keydown", key, true);
  }, [onCancel]);

  const docs = useMemo(() => {
    const q = query.toLowerCase().trim();
    return files
      .filter((f) => f !== docPath)
      .map((f) => ({ path: f, href: relativeHref(fromDir, f), name: baseName(f).replace(/\.(md|markdown)$/i, "") }))
      .filter((d) => !q || d.name.toLowerCase().includes(q) || d.href.toLowerCase().includes(q))
      .slice(0, 50);
  }, [files, docPath, fromDir, query]);

  // A bare domain is treated as a website: "example.com" → "https://example.com".
  const webHref = /^[a-z][a-z0-9+.-]*:/i.test(url.trim()) ? url.trim() : url.trim() ? `https://${url.trim()}` : "";
  const href = kind === "web" ? webHref : target;
  const defaultText = kind === "web" ? url.trim()
    : kind === "heading" ? headings.find((h) => `#${slugify(h.text)}` === target)?.text ?? ""
    : docs.find((d) => d.href === target)?.name ?? decodeURIComponent(target.split("/").pop() ?? "");

  const save = () => { if (href) onSave(href, text.trim() || defaultText || href); };

  const browse = async () => {
    const picked = await pickAnyFile(fromDir);
    if (picked) setTarget(relativeHref(fromDir, picked));
  };

  return (
    <div className="pscrim" onMouseDown={(e) => { if (e.target === e.currentTarget) onCancel(); }}>
      <form className="link-dialog" role="dialog" aria-modal="true" aria-label={t("link.title")}
        onSubmit={(e) => { e.preventDefault(); save(); }}>
        <div className="math-title">{t("link.title")}</div>
        <div className="seg full" role="tablist" aria-label={t("link.title")}>
          {(["web", "file", "heading"] as LinkKind[]).map((k) => (
            <button key={k} type="button" role="tab" aria-pressed={kind === k} aria-selected={kind === k} onClick={() => setKind(k)}>
              {t(k === "web" ? "link.web" : k === "file" ? "link.file" : "link.heading")}
            </button>
          ))}
        </div>

        {kind === "web" && (
          <input ref={firstRef} className="field" type="text" inputMode="url" placeholder="https://example.com"
            value={url} onChange={(e) => setUrl(e.target.value)} aria-label={t("link.url")} />
        )}

        {kind === "file" && (
          <>
            <div className="link-row">
              <input ref={firstRef} className="field" type="search" placeholder={t("link.search")} value={query}
                onChange={(e) => setQuery(e.target.value)} aria-label={t("link.search")} />
              <button type="button" className="btn-soft" onClick={() => void browse()}>{t("link.browse")}</button>
            </div>
            <div className="link-list" role="listbox" aria-label={t("link.file")}>
              {docs.map((d) => (
                <button type="button" key={d.path} role="option" aria-selected={target === d.href}
                  className={target === d.href ? "on" : undefined} onClick={() => setTarget(d.href)}
                  onDoubleClick={() => onSave(d.href, text.trim() || d.name)}>
                  <span className="ll-name">{d.name}</span><span className="ll-path">{decodeURIComponent(d.href)}</span>
                </button>
              ))}
              {!docs.length && <div className="fempty">{t("link.noFiles")}</div>}
            </div>
            {target && !docs.some((d) => d.href === target) && <div className="link-picked">{decodeURIComponent(target)}</div>}
          </>
        )}

        {kind === "heading" && (
          <div className="link-list" role="listbox" aria-label={t("link.heading")}>
            {headings.map((h, i) => {
              const anchor = `#${slugify(h.text)}`;
              return (
                <button type="button" key={`${i}-${anchor}`} role="option" aria-selected={target === anchor}
                  className={`lvl${h.level}${target === anchor ? " on" : ""}`} onClick={() => setTarget(anchor)}
                  onDoubleClick={() => onSave(anchor, text.trim() || h.text)}>
                  <span className="ll-name">{h.text}</span><span className="ll-path">{anchor}</span>
                </button>
              );
            })}
            {!headings.length && <div className="fempty">{t("link.noHeadings")}</div>}
          </div>
        )}

        {edit.needsText && (
          <input className="field" type="text" placeholder={defaultText || t("link.textPlaceholder")} value={text}
            onChange={(e) => setText(e.target.value)} aria-label={t("link.text")} />
        )}

        <div className="math-foot">
          <span className="math-hint">{t("link.openHint")}</span>
          {onRemove && <button type="button" className="btn-soft danger" onClick={onRemove}>{t("link.remove")}</button>}
          <button type="button" className="btn-soft" onClick={onCancel}>{t("math.cancel")}</button>
          <button type="submit" className="btn-soft primary" disabled={!href}>{t("math.save")}</button>
        </div>
      </form>
    </div>
  );
}
