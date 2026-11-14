import { useEffect, useState } from "react";
import { listSystemFonts, type FontFamily } from "../lib/api";
import { LANGUAGES, t, type MsgKey } from "../lib/i18n";
import {
  BUILTIN_CODE_FONTS, BUILTIN_FONTS, DEFAULT_CUSTOM, codeFontStack, contrastRatio, fontStack, isHex,
  type CustomColors, type Prefs, type Skin,
} from "../lib/prefs";

type Props = { prefs: Prefs; update: (patch: Partial<Prefs>) => void };

const PRESETS: Record<Exclude<Skin, "auto" | "custom">, { bg: string; fg: string }> = {
  paper: { bg: "#FBFAF8", fg: "#2B2B2B" },
  sepia: { bg: "#F4ECD8", fg: "#433422" },
  night: { bg: "#191919", fg: "#D4D4D4" },
};
const SKINS: Skin[] = ["auto", "paper", "sepia", "night", "custom"];

let fontCache: FontFamily[] | null = null;
type FontTarget = "text" | "code";

export function AppearancePanel({ prefs, update }: Props) {
  const [fonts, setFonts] = useState<FontFamily[] | null>(fontCache);
  const [query, setQuery] = useState("");
  // Which font the picker below is choosing: the writing font or the code font.
  const [target, setTarget] = useState<FontTarget>("text");

  useEffect(() => {
    if (fontCache) return;
    listSystemFonts()
      .then((list) => { fontCache = list; setFonts(list); })
      .catch(() => setFonts([]));
  }, []);

  const q = query.toLowerCase().trim();
  const isCode = target === "code";
  const builtinList = isCode ? BUILTIN_CODE_FONTS : BUILTIN_FONTS;
  const current = isCode ? prefs.codeFont : prefs.font;
  const stack = isCode ? codeFontStack : fontStack;
  const builtin = builtinList.filter((f) => !q || f.name.toLowerCase().includes(q));
  const system = (fonts ?? [])
    // Code needs equal-width characters, so only monospaced families are offered there.
    .filter((f) => !isCode || f.monospaced)
    .map((f) => f.name)
    .filter((name) => !builtinList.some((b) => b.name === name) && (!q || name.toLowerCase().includes(q)));

  const option = (name: string) => (
    <button key={name} className="fontopt" role="option" aria-selected={current === name}
      style={{ fontFamily: stack(name) }} onClick={() => update(isCode ? { codeFont: name } : { font: name })}>
      {name}
    </button>
  );

  const swatch = (skin: Skin) => {
    if (skin === "auto") return { className: "sw auto" };
    const c = skin === "custom" ? prefs.custom : PRESETS[skin];
    return { className: "sw", style: { background: c.bg, color: c.fg } };
  };

  return (
    <div className="panel" role="dialog" aria-label={t("appearance")}>
      <div className="plabel">{t("panel.language")}</div>
      <div className="seg full" role="group" aria-label={t("panel.language")}>
        {LANGUAGES.map((l) => (
          <button key={l.id} aria-pressed={prefs.lang === l.id} onClick={() => update({ lang: l.id })}>{l.label}</button>
        ))}
      </div>

      <div className="plabel">{t("panel.theme")}</div>
      <div className="skins five">
        {SKINS.map((s) => (
          <button key={s} className="skin" aria-pressed={prefs.skin === s} onClick={() => update({ skin: s })}>
            <span {...swatch(s)}>Aa</span>
            {t(`skin.${s}` as MsgKey)}
          </button>
        ))}
      </div>
      {prefs.skin === "custom" && <CustomTheme colors={prefs.custom} onChange={(custom) => update({ custom })} />}

      <div className="plabel">{t("panel.fonts")}</div>
      <div className="font-targets" role="tablist" aria-label={t("panel.fonts")}>
        {(["text", "code"] as FontTarget[]).map((which) => (
          <button key={which} role="tab" aria-selected={target === which} onClick={() => setTarget(which)}>
            <span className="ft-label">{t(which === "text" ? "panel.textFont" : "panel.codeFont")}</span>
            <span className="ft-name" style={{ fontFamily: which === "text" ? fontStack(prefs.font) : codeFontStack(prefs.codeFont) }}>
              {which === "text" ? prefs.font : prefs.codeFont}
            </span>
          </button>
        ))}
      </div>
      <div className="fontpick">
        <input type="search" placeholder={t("panel.fontSearch")} value={query} onChange={(e) => setQuery(e.target.value)} aria-label={t("panel.fontSearch")} />
        <div className="fontlist" role="listbox" aria-label={t(isCode ? "panel.codeFont" : "panel.textFont")}>
          {builtin.length > 0 && <div className="fgroup">{t("panel.fontBuiltin")}</div>}
          {builtin.map((f) => option(f.name))}
          {fonts === null && <div className="fempty">{t("panel.fontLoading")}</div>}
          {system.length > 0 && <div className="fgroup">{t(isCode ? "panel.fontMono" : "panel.fontSystem", { n: system.length })}</div>}
          {system.map(option)}
          {fonts !== null && !builtin.length && !system.length && <div className="fempty">{t("panel.fontNone", { q: query })}</div>}
        </div>
      </div>

      <div className="plabel">{t("panel.size")}</div>
      <div className="sizer">
        <button aria-label={t("panel.smaller")} onClick={() => update({ fontSize: Math.max(14, prefs.fontSize - 1) })}>A−</button>
        <span>{prefs.fontSize} px</span>
        <button aria-label={t("panel.larger")} onClick={() => update({ fontSize: Math.min(26, prefs.fontSize + 1) })}>A+</button>
      </div>
    </div>
  );
}

const FIELDS: { key: keyof CustomColors; label: MsgKey }[] = [
  { key: "bg", label: "custom.bg" },
  { key: "fg", label: "custom.fg" },
  { key: "accent", label: "custom.accent" },
];

/** Three colour pickers; every other theme colour is derived from them in CSS. */
function CustomTheme({ colors, onChange }: { colors: CustomColors; onChange: (c: CustomColors) => void }) {
  // Text fields keep half-typed values locally until they form a valid #rrggbb.
  const [draft, setDraft] = useState(colors);
  useEffect(() => setDraft(colors), [colors]);

  const set = (key: keyof CustomColors, value: string) => {
    const next = { ...draft, [key]: value };
    setDraft(next);
    if (isHex(value)) onChange({ ...colors, [key]: value.toUpperCase() });
  };

  const ratio = contrastRatio(colors.bg, colors.fg);
  const r = ratio.toFixed(1);
  // Links, highlights and the active outline item use the accent on the background.
  const accentRatio = contrastRatio(colors.bg, colors.accent);
  return (
    <div className="custom-colors">
      {FIELDS.map(({ key, label }) => (
        <div className="color-row" key={key}>
          <label htmlFor={`custom-${key}`}>{t(label)}</label>
          <input type="color" value={colors[key]} onChange={(e) => set(key, e.target.value)} aria-label={t(label)} />
          <input id={`custom-${key}`} type="text" value={draft[key]} maxLength={7} spellCheck={false}
            aria-invalid={!isHex(draft[key])} onChange={(e) => set(key, e.target.value.trim())} />
        </div>
      ))}
      <div className={`contrast${ratio < 4.5 ? " low" : ""}`}>
        <span>{ratio < 4.5 ? t("custom.lowContrast", { r }) : t("custom.contrast", { r })}</span>
        <button className="link" onClick={() => onChange(DEFAULT_CUSTOM)}>{t("custom.reset")}</button>
      </div>
      {accentRatio < 2 && <div className="contrast low">{t("custom.lowAccent", { r: accentRatio.toFixed(1) })}</div>}
    </div>
  );
}
