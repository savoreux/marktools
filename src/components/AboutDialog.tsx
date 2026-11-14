import { useEffect, useRef, useState } from "react";
import { checkForUpdate, openExternal, type UpdateInfo } from "../lib/api";
import { errorText, t } from "../lib/i18n";

const DEVELOPER = "savoreux";
const SUPPORT_LINKS = [
  { name: "Saweria", url: "https://saweria.co/davidhandy" },
  { name: "Ko-fi", url: "https://ko-fi.com/savoreux" },
];

type Check =
  | { state: "idle" }
  | { state: "checking" }
  | { state: "done"; info: UpdateInfo }
  | { state: "error"; message: string };

export function AboutDialog({ onClose }: { onClose: () => void }) {
  const [check, setCheck] = useState<Check>({ state: "idle" });
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") { e.stopPropagation(); onClose(); } };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [onClose]);

  const runCheck = async () => {
    setCheck({ state: "checking" });
    try {
      setCheck({ state: "done", info: await checkForUpdate() });
    } catch (e) {
      setCheck({ state: "error", message: errorText(e) });
    }
  };

  return (
    <div className="pscrim" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="about" role="dialog" aria-modal="true" aria-labelledby="about-title">
        <div className="about-head">
          <span className="about-mark" aria-hidden="true">MT</span>
          <div>
            <h2 id="about-title">Marktools</h2>
            <div className="about-version">{t("about.version", { v: __APP_VERSION__ })}</div>
          </div>
        </div>
        <p className="about-tagline">{t("about.tagline")}</p>
        <div className="about-row">
          <span className="about-label">{t("about.developedBy")}</span>
          <span className="about-value">{DEVELOPER}</span>
        </div>

        <div className="about-update">
          <button className="btn-soft" onClick={() => void runCheck()} disabled={check.state === "checking"}>
            {check.state === "checking" ? t("about.checking") : t("about.check")}
          </button>
          <div className="about-result" role="status">
            {check.state === "done" && !check.info.hasUpdate && t("about.upToDate", { v: check.info.current })}
            {check.state === "done" && check.info.hasUpdate && (
              <>
                {t("about.available", { v: check.info.latest })}{" "}
                <button className="link" onClick={() => void openExternal(check.info.url)}>{t("about.download")}</button>
              </>
            )}
            {check.state === "error" && <span className="about-error">{check.message}</span>}
          </div>
        </div>

        <div className="about-support">
          <div className="about-label">{t("about.support")}</div>
          <p>{t("about.supportText")}</p>
          <div className="support-links">
            {SUPPORT_LINKS.map((s) => (
              <button key={s.name} className="support" onClick={() => void openExternal(s.url)} title={s.url}>
                <span className="support-name">{s.name}</span>
                <span className="support-url">{s.url.replace(/^https:\/\//, "")}</span>
              </button>
            ))}
          </div>
        </div>

        <div className="about-foot">
          <button ref={closeRef} className="btn-soft" onClick={onClose}>{t("about.close")}</button>
        </div>
      </div>
    </div>
  );
}
