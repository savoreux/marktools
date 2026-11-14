import { useEffect, useMemo, useRef, useState } from "react";
import katex from "katex";
import { t } from "../lib/i18n";
import { QUICK_SNIPPETS, findSnippets, selectionAfter, snippetIcon, triggerBefore, type MathSnippet } from "./mathSnippets";

export type MathKind = "inline" | "block";
export type MathEdit = { kind: MathKind; latex: string; pos: number | null };

/** Event slash commands fire to ask the editor for a new formula. */
export const MATH_EVENT = "marktools:insert-math";

type Props = {
  edit: MathEdit;
  onSave: (latex: string) => void;
  onDelete?: () => void;
  onCancel: () => void;
};

const render = (latex: string, displayMode: boolean) =>
  katex.renderToString(latex.trim() || "\\;", { displayMode, throwOnError: false });

/**
 * LaTeX editor with a live KaTeX preview. Typing "/" or "\" opens a list of
 * math functions; the buttons above insert the most common ones.
 */
export function MathDialog({ edit, onSave, onDelete, onCancel }: Props) {
  const [latex, setLatex] = useState(edit.latex);
  const [suggest, setSuggest] = useState<{ start: number; query: string } | null>(null);
  const [index, setIndex] = useState(0);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = inputRef.current;
    if (!el) return;
    el.focus();
    el.setSelectionRange(el.value.length, el.value.length);
  }, []);

  const preview = useMemo(() => render(latex, edit.kind === "block"), [latex, edit.kind]);
  const matches = useMemo(() => (suggest ? findSnippets(suggest.query).slice(0, 8) : []), [suggest]);

  useEffect(() => setIndex(0), [suggest?.query]);
  useEffect(() => {
    listRef.current?.querySelector(".msug.active")?.scrollIntoView({ block: "nearest" });
  }, [index]);

  /** Look at the text before the caret and open/close the function list. */
  const refreshSuggest = (value: string, caret: number) => {
    setSuggest(triggerBefore(value.slice(0, caret)));
  };

  /** Insert a snippet at the caret (replacing a "/name" or "\name" trigger) and select its first argument. */
  const insert = (snippet: MathSnippet) => {
    const el = inputRef.current;
    if (!el) return;
    const caret = el.selectionStart;
    const from = suggest ? suggest.start : caret;
    const to = suggest ? caret : el.selectionEnd;
    const value = latex.slice(0, from) + snippet.insert + latex.slice(to);
    const [selStart, selEnd] = selectionAfter(snippet.insert, from);
    setLatex(value);
    setSuggest(null);
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(selStart, selEnd);
    });
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (suggest && matches.length) {
      if (e.key === "ArrowDown") { e.preventDefault(); setIndex((i) => (i + 1) % matches.length); return; }
      if (e.key === "ArrowUp") { e.preventDefault(); setIndex((i) => (i - 1 + matches.length) % matches.length); return; }
      if (e.key === "Enter" || e.key === "Tab") { e.preventDefault(); insert(matches[index]); return; }
      if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); setSuggest(null); return; }
    }
    if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); onCancel(); }
    else if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) { e.preventDefault(); onSave(latex.trim()); }
    else if (e.key === "Enter" && edit.kind === "inline") { e.preventDefault(); onSave(latex.trim()); }
  };

  return (
    <div className="pscrim" onMouseDown={(e) => { if (e.target === e.currentTarget) onCancel(); }}>
      <div className="math-dialog" role="dialog" aria-modal="true" aria-label={t(edit.kind === "block" ? "math.block" : "math.inline")}>
        <div className="math-title">{t(edit.kind === "block" ? "math.block" : "math.inline")}</div>

        <div className="math-quick" role="toolbar" aria-label={t("math.functions")}>
          {QUICK_SNIPPETS.map((s) => (
            <button key={s.id} type="button" title={`${s.label} — ${s.insert}`} aria-label={s.label}
              onMouseDown={(e) => e.preventDefault()} onClick={() => insert(s)}
              dangerouslySetInnerHTML={{ __html: render(snippetIcon(s), false) }} />
          ))}
        </div>

        <div className="math-input">
          <textarea ref={inputRef} value={latex} rows={edit.kind === "block" ? 4 : 2} spellCheck={false}
            placeholder={t("math.placeholder")}
            onChange={(e) => { setLatex(e.target.value); refreshSuggest(e.target.value, e.target.selectionStart); }}
            onClick={(e) => refreshSuggest(e.currentTarget.value, e.currentTarget.selectionStart)}
            onKeyUp={(e) => { if (e.key === "ArrowLeft" || e.key === "ArrowRight") refreshSuggest(e.currentTarget.value, e.currentTarget.selectionStart); }}
            onKeyDown={onKeyDown} onBlur={() => setTimeout(() => setSuggest(null), 150)} />
          {suggest && matches.length > 0 && (
            <div className="math-suggest" ref={listRef} role="listbox" aria-label={t("math.functions")}>
              {matches.map((s, i) => (
                <div key={s.id} role="option" aria-selected={i === index} className={`msug${i === index ? " active" : ""}`}
                  onMouseEnter={() => setIndex(i)} onMouseDown={(e) => { e.preventDefault(); insert(s); }}>
                  <span className="msug-preview" dangerouslySetInnerHTML={{ __html: render(snippetIcon(s), false) }} />
                  <span className="msug-label">{s.label}</span>
                  <code className="msug-code">{s.insert}</code>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="math-label">{t("math.preview")}</div>
        <div className="math-preview" dangerouslySetInnerHTML={{ __html: preview }} />
        <div className="math-foot">
          <span className="math-hint">{t("math.suggest")} · {t("math.hint")}</span>
          {onDelete && <button className="btn-soft danger" onClick={onDelete}>{t("math.delete")}</button>}
          <button className="btn-soft" onClick={onCancel}>{t("math.cancel")}</button>
          <button className="btn-soft primary" onClick={() => onSave(latex.trim())}>{t("math.save")}</button>
        </div>
      </div>
    </div>
  );
}
