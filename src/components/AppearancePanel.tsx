import { useEffect, useState } from "react";
import { listSystemFonts } from "../lib/api";
import { BUILTIN_FONTS, fontStack, type Prefs, type Skin } from "../lib/prefs";

type Props = { prefs: Prefs; update: (patch: Partial<Prefs>) => void };

const SKINS: { id: Skin; label: string; bg?: string; fg?: string }[] = [
  { id: "auto", label: "Otomatis" },
  { id: "paper", label: "Paper", bg: "#FBFAF8", fg: "#2B2B2B" },
  { id: "sepia", label: "Sepia", bg: "#F4ECD8", fg: "#433422" },
  { id: "night", label: "Night", bg: "#191919", fg: "#D4D4D4" },
];

let fontCache: string[] | null = null;

export function AppearancePanel({ prefs, update }: Props) {
  const [fonts, setFonts] = useState<string[] | null>(fontCache);
  const [query, setQuery] = useState("");

  useEffect(() => {
    if (fontCache) return;
    listSystemFonts()
      .then((list) => { fontCache = list; setFonts(list); })
      .catch(() => setFonts([]));
  }, []);

  const q = query.toLowerCase().trim();
  const builtin = BUILTIN_FONTS.filter((f) => !q || f.name.toLowerCase().includes(q));
  const system = (fonts ?? []).filter((f) => !BUILTIN_FONTS.some((b) => b.name === f) && (!q || f.toLowerCase().includes(q)));

  const option = (name: string) => (
    <button key={name} className="fontopt" role="option" aria-selected={prefs.font === name}
      style={{ fontFamily: fontStack(name) }} onClick={() => update({ font: name })}>
      {name}
    </button>
  );

  return (
    <div className="panel" role="dialog" aria-label="Tampilan">
      <div className="plabel">Tema</div>
      <div className="skins">
        {SKINS.map((s) => (
          <button key={s.id} className="skin" aria-pressed={prefs.skin === s.id} onClick={() => update({ skin: s.id })}>
            <span className={`sw${s.id === "auto" ? " auto" : ""}`} style={s.bg ? { background: s.bg, color: s.fg } : undefined}>Aa</span>
            {s.label}
          </button>
        ))}
      </div>

      <div className="plabel">Huruf tulisan</div>
      <div className="fontpick">
        <input type="search" placeholder="Cari font…" value={query} onChange={(e) => setQuery(e.target.value)} aria-label="Cari font" />
        <div className="fontlist" role="listbox" aria-label="Pilih huruf tulisan">
          {builtin.length > 0 && <div className="fgroup">Bawaan Marktools</div>}
          {builtin.map((f) => option(f.name))}
          {fonts === null && <div className="fempty">Memuat font sistem…</div>}
          {system.length > 0 && <div className="fgroup">Terpasang di sistem ({system.length})</div>}
          {system.map(option)}
          {fonts !== null && !builtin.length && !system.length && <div className="fempty">Tidak ada font “{query}”</div>}
        </div>
      </div>

      <div className="plabel">Ukuran teks</div>
      <div className="sizer">
        <button aria-label="Perkecil teks" onClick={() => update({ fontSize: Math.max(14, prefs.fontSize - 1) })}>A−</button>
        <span>{prefs.fontSize} px</span>
        <button aria-label="Perbesar teks" onClick={() => update({ fontSize: Math.min(26, prefs.fontSize + 1) })}>A+</button>
      </div>
    </div>
  );
}
