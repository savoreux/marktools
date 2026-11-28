import { useEffect, useRef, useState } from "react";
import { baseName } from "../lib/api";
import { t } from "../lib/i18n";

type Props = {
  path: string;
  /** Rename; resolves to an error message to show, or null when done. */
  onRename: (newName: string) => Promise<string | null>;
  onCancel: () => void;
};

/** Small dialog to rename a note. The extension stays as it is. */
export function RenameDialog({ path, onRename, onCancel }: Props) {
  const ext = /\.(md|markdown)$/i.exec(path)?.[0] ?? "";
  const current = baseName(path).slice(0, baseName(path).length - ext.length);
  const [name, setName] = useState(current);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    inputRef.current?.focus();
    inputRef.current?.select();
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); onCancel(); } };
    window.addEventListener("keydown", key, true);
    return () => window.removeEventListener("keydown", key, true);
  }, [onCancel]);

  const trimmed = name.trim();
  const invalid = !trimmed || /[\\/]/.test(trimmed);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (invalid || busy) return;
    if (trimmed === current) { onCancel(); return; }
    setBusy(true);
    const message = await onRename(trimmed);
    setBusy(false);
    if (message) setError(message);
  };

  return (
    <div className="pscrim" onMouseDown={(e) => { if (e.target === e.currentTarget) onCancel(); }}>
      <form className="confirm rename" role="dialog" aria-modal="true" aria-labelledby="rename-title" onSubmit={(e) => void submit(e)}>
        <h2 id="rename-title">{t("rename.title")}</h2>
        <div className="rename-field">
          <input ref={inputRef} value={name} spellCheck={false} aria-label={t("rename.label")} aria-invalid={invalid || !!error}
            onChange={(e) => { setName(e.target.value); setError(null); }} />
          <span className="rename-ext">{ext}</span>
        </div>
        {(error || (trimmed && invalid)) && <p className="rename-error" role="alert">{error ?? t("err.invalid_path")}</p>}
        <div className="confirm-foot">
          <button type="button" className="btn-soft" onClick={onCancel}>{t("file.cancel")}</button>
          <button type="submit" className="btn-soft primary" disabled={invalid || busy}>{t("rename.save")}</button>
        </div>
      </form>
    </div>
  );
}
