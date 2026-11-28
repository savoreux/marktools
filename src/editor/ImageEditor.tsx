/**
 * Crop an image and draw on it with a pen or a highlighter; erase strokes again.
 *
 * Editing is non-destructive: the result is a new PNG that carries the recipe
 * (original image + strokes + crop, see pngMeta.ts). Reopening it edits the
 * original again, so "Reset" always brings the untouched image back.
 */
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { t, type MsgKey } from "../lib/i18n";
import { readRecipe, writeRecipe, type Point, type Rect, type Recipe, type Stroke } from "./pngMeta";

export type EditTool = "crop" | "pen" | "marker" | "eraser";
export type EditResult =
  | { kind: "image"; blob: Blob; cropChanged: boolean }
  | { kind: "original"; src: string; cropChanged: boolean };

type Handle = "n" | "s" | "e" | "w" | "nw" | "ne" | "sw" | "se" | "move" | "new";
type State = { strokes: Stroke[]; crop: Rect | null };

const COLORS = [
  { color: "#ffd43b", name: "yellow" },
  { color: "#69db7c", name: "green" },
  { color: "#f783ac", name: "pink" },
  { color: "#4dabf7", name: "blue" },
  { color: "#e03131", name: "red" },
  { color: "#212529", name: "black" },
];
/** Sizes are in screen pixels: min, max, default. */
const SIZES = { pen: [1, 24, 3], marker: [6, 60, 18], eraser: [6, 80, 24] } as const;
const TOOLS: { tool: EditTool; label: MsgKey }[] = [
  { tool: "crop", label: "image.crop" },
  { tool: "pen", label: "image.pen" },
  { tool: "marker", label: "image.marker" },
  { tool: "eraser", label: "image.eraser" },
];
const HINTS: Record<EditTool, MsgKey> = { crop: "image.cropHint", pen: "image.drawHint", marker: "image.drawHint", eraser: "image.eraseHint" };
const MIN_CROP = 16;

type Props = {
  /** Displayable URL of the image as it is now. */
  url: string;
  /** Its source as written in the note. */
  src: string;
  /** Turn a source from a recipe into a displayable URL. */
  resolve: (src: string) => Promise<string>;
  initialTool: "crop" | "pen";
  onCancel: () => void;
  onSave: (result: EditResult) => void;
};

function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new window.Image();
    if (/^https?:/i.test(url)) img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("load"));
    img.src = url;
  });
}

function drawStroke(ctx: CanvasRenderingContext2D, s: Stroke) {
  if (!s.points.length) return;
  ctx.save();
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.strokeStyle = s.color;
  ctx.lineWidth = s.width;
  if (s.tool === "marker") {
    // A highlighter tints what is under it instead of covering it.
    ctx.globalAlpha = 0.45;
    ctx.globalCompositeOperation = "multiply";
  }
  ctx.beginPath();
  const [x0, y0] = s.points[0];
  ctx.moveTo(x0, y0);
  if (s.points.length === 1) ctx.lineTo(x0 + 0.01, y0);
  for (const [x, y] of s.points.slice(1)) ctx.lineTo(x, y);
  ctx.stroke();
  ctx.restore();
}

/** Remove the parts of strokes within `r` of `p`, splitting strokes where they are cut. */
function eraseAt(strokes: Stroke[], p: Point, r: number): Stroke[] {
  let changed = false;
  const out: Stroke[] = [];
  for (const s of strokes) {
    const reach = r + s.width / 2;
    const hit = (q: Point) => (q[0] - p[0]) ** 2 + (q[1] - p[1]) ** 2 <= reach * reach;
    if (!s.points.some(hit)) { out.push(s); continue; }
    changed = true;
    let run: Point[] = [];
    for (const q of s.points) {
      if (hit(q)) { if (run.length > 1) out.push({ ...s, points: run }); run = []; }
      else run.push(q);
    }
    if (run.length > 1) out.push({ ...s, points: run });
  }
  return changed ? out : strokes;
}

const round = (p: Point): Point => [Math.round(p[0] * 10) / 10, Math.round(p[1] * 10) / 10];

export function ImageEditor({ url, src, resolve, initialTool, onCancel, onSave }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [image, setImage] = useState<HTMLImageElement | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tool, setTool] = useState<EditTool>(initialTool);
  const [colors, setColors] = useState({ pen: "#e03131", marker: "#ffd43b" });
  const [sizes, setSizes] = useState({ pen: SIZES.pen[2], marker: SIZES.marker[2], eraser: SIZES.eraser[2] });
  const [state, setState] = useState<State>({ strokes: [], crop: null });
  const [history, setHistory] = useState<State[]>([]);
  const [scale, setScale] = useState(1);
  const [cursor, setCursor] = useState<{ x: number; y: number } | null>(null);
  const [dragging, setDragging] = useState(false);
  const original = useRef(src);
  const initial = useRef("");
  const drawing = useRef<Stroke | null>(null);
  /** Last eraser position while erasing (image pixels). */
  const erasing = useRef<Point | null>(null);
  const cropDrag = useRef<{ mode: Handle; start: Point; from: Rect } | null>(null);

  // Start from the original image when this one was made here before.
  useEffect(() => {
    let alive = true;
    void (async () => {
      let recipe: Recipe | null = null;
      try {
        recipe = readRecipe(new Uint8Array(await (await fetch(url)).arrayBuffer()));
      } catch { /* not readable: edit it as it is */ }
      let img: HTMLImageElement | null = null;
      if (recipe) {
        try {
          img = await loadImage(await resolve(recipe.original));
          original.current = recipe.original;
        } catch {
          recipe = null;
        }
      }
      try {
        img ??= await loadImage(url);
      } catch {
        if (alive) setError(t("image.cannotEdit"));
        return;
      }
      if (!alive) return;
      const start = { strokes: recipe?.strokes ?? [], crop: recipe?.crop ?? null };
      initial.current = JSON.stringify(start);
      setState(start);
      setImage(img);
    })();
    return () => { alive = false; };
  }, [url, resolve]);

  const paint = useCallback(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx || !image) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(image, 0, 0);
    state.strokes.forEach((s) => drawStroke(ctx, s));
    if (drawing.current) drawStroke(ctx, drawing.current);
  }, [image, state.strokes]);

  useLayoutEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !image) return;
    if (canvas.width !== image.naturalWidth) {
      canvas.width = image.naturalWidth;
      canvas.height = image.naturalHeight;
    }
    paint();
    const measure = () => setScale(canvas.getBoundingClientRect().width / image.naturalWidth || 1);
    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, [image, paint]);

  const full = (): Rect => ({ x: 0, y: 0, w: image?.naturalWidth ?? 0, h: image?.naturalHeight ?? 0 });
  const commit = (next: State) => {
    setHistory((h) => [...h, state]);
    setState(next);
  };

  const toImage = (e: React.PointerEvent): Point => {
    const r = canvasRef.current!.getBoundingClientRect();
    const k = image!.naturalWidth / r.width;
    return [
      Math.max(0, Math.min(image!.naturalWidth, (e.clientX - r.left) * k)),
      Math.max(0, Math.min(image!.naturalHeight, (e.clientY - r.top) * k)),
    ];
  };

  const onPointerDown = (e: React.PointerEvent) => {
    if (!image || e.button !== 0) return;
    e.preventDefault();
    try { (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); } catch { /* pointer already gone */ }
    const p = toImage(e);
    if (tool === "crop") {
      const handle = ((e.target as HTMLElement).dataset.handle as Handle | undefined) ?? "new";
      cropDrag.current = { mode: handle, start: p, from: state.crop ?? full() };
      setHistory((h) => [...h, state]);
      setDragging(true);
      return;
    }
    if (tool === "eraser") {
      erasing.current = p;
      setHistory((h) => [...h, state]);
      setState((s) => ({ ...s, strokes: eraseAt(s.strokes, p, sizes.eraser / 2 / scale) }));
      return;
    }
    drawing.current = { tool, color: colors[tool], width: sizes[tool] / scale, points: [round(p)] };
    paint();
  };

  const onPointerMove = (e: React.PointerEvent) => {
    if (!image) return;
    const box = e.currentTarget.getBoundingClientRect();
    if (tool !== "crop") setCursor({ x: e.clientX - box.left, y: e.clientY - box.top });
    const p = toImage(e);
    const stroke = drawing.current;
    if (stroke) {
      // Fill long jumps with points so the eraser can cut anywhere along the line.
      const last = stroke.points[stroke.points.length - 1];
      const step = Math.max(1, stroke.width * 0.4);
      const dist = Math.hypot(p[0] - last[0], p[1] - last[1]);
      for (let i = 1; i <= Math.floor(dist / step); i++) {
        const f = (i * step) / dist;
        stroke.points.push(round([last[0] + (p[0] - last[0]) * f, last[1] + (p[1] - last[1]) * f]));
      }
      stroke.points.push(round(p));
      paint();
      return;
    }
    if (erasing.current) {
      // Erase along the whole path since the last event, not just where the pointer is now.
      const from = erasing.current;
      const r = sizes.eraser / 2 / scale;
      const n = Math.max(1, Math.ceil(Math.hypot(p[0] - from[0], p[1] - from[1]) / Math.max(1, r / 2)));
      erasing.current = p;
      setState((s) => {
        let strokes = s.strokes;
        for (let i = 1; i <= n; i++) strokes = eraseAt(strokes, [from[0] + ((p[0] - from[0]) * i) / n, from[1] + ((p[1] - from[1]) * i) / n], r);
        return strokes === s.strokes ? s : { ...s, strokes };
      });
      return;
    }
    const drag = cropDrag.current;
    if (!drag) return;
    const W = image.naturalWidth, H = image.naturalHeight;
    const [sx, sy] = drag.start;
    const f = drag.from;
    let next: Rect;
    if (drag.mode === "new") {
      next = { x: Math.min(sx, p[0]), y: Math.min(sy, p[1]), w: Math.abs(p[0] - sx), h: Math.abs(p[1] - sy) };
    } else if (drag.mode === "move") {
      next = { ...f, x: Math.max(0, Math.min(W - f.w, f.x + p[0] - sx)), y: Math.max(0, Math.min(H - f.h, f.y + p[1] - sy)) };
    } else {
      // Move only the sides the handle stands for; keep a minimum size.
      const min = MIN_CROP / scale;
      let x1 = f.x, y1 = f.y, x2 = f.x + f.w, y2 = f.y + f.h;
      if (drag.mode.includes("w")) x1 = Math.min(p[0], x2 - min);
      if (drag.mode.includes("e")) x2 = Math.max(p[0], x1 + min);
      if (drag.mode.includes("n")) y1 = Math.min(p[1], y2 - min);
      if (drag.mode.includes("s")) y2 = Math.max(p[1], y1 + min);
      next = { x: x1, y: y1, w: x2 - x1, h: y2 - y1 };
    }
    setState((s) => ({ ...s, crop: next }));
  };

  const onPointerUp = () => {
    if (drawing.current) {
      const s = drawing.current;
      drawing.current = null;
      commit({ ...state, strokes: [...state.strokes, s] });
    }
    erasing.current = null;
    if (cropDrag.current) {
      cropDrag.current = null;
      setDragging(false);
      setState((s) => {
        const c = s.crop;
        if (!c || !image) return s;
        const tiny = c.w < MIN_CROP / scale || c.h < MIN_CROP / scale;
        const whole = c.x <= 0.5 && c.y <= 0.5 && c.w >= image.naturalWidth - 1 && c.h >= image.naturalHeight - 1;
        const rounded = { x: Math.round(c.x), y: Math.round(c.y), w: Math.round(c.w), h: Math.round(c.h) };
        return { ...s, crop: tiny || whole ? null : rounded };
      });
    }
  };

  const undo = () => {
    setHistory((h) => {
      if (!h.length) return h;
      setState(h[h.length - 1]);
      return h.slice(0, -1);
    });
  };

  const reset = () => commit({ strokes: [], crop: null });
  const dirty = !!image && JSON.stringify(state) !== initial.current;
  const cropChanged = !!image && JSON.stringify(state.crop) !== JSON.stringify(JSON.parse(initial.current || "{}").crop ?? null);

  const save = async () => {
    if (!image) return;
    if (!dirty) { onCancel(); return; }
    if (!state.strokes.length && !state.crop) {
      onSave({ kind: "original", src: original.current, cropChanged });
      return;
    }
    const canvas = document.createElement("canvas");
    canvas.width = image.naturalWidth;
    canvas.height = image.naturalHeight;
    const ctx = canvas.getContext("2d")!;
    ctx.drawImage(image, 0, 0);
    state.strokes.forEach((s) => drawStroke(ctx, s));
    let out = canvas;
    if (state.crop) {
      const c = state.crop;
      out = document.createElement("canvas");
      out.width = c.w;
      out.height = c.h;
      out.getContext("2d")!.drawImage(canvas, -c.x, -c.y);
    }
    try {
      const blob = await new Promise<Blob | null>((res) => out.toBlob(res, "image/png"));
      if (!blob) throw new Error("empty");
      const bytes = writeRecipe(new Uint8Array(await blob.arrayBuffer()), { v: 1, original: original.current, ...state });
      onSave({ kind: "image", blob: new Blob([bytes as BlobPart], { type: "image/png" }), cropChanged });
    } catch {
      // A web image without CORS permission taints the canvas.
      setError(t("image.cannotEdit"));
    }
  };

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); onCancel(); }
      else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") { e.preventDefault(); undo(); }
      else if (e.key === "Enter" && !(e.target instanceof HTMLInputElement)) { e.preventDefault(); void save(); }
    };
    window.addEventListener("keydown", key, true);
    return () => window.removeEventListener("keydown", key, true);
  });

  const crop = tool === "crop" && image ? state.crop ?? full() : state.crop;
  const box = crop && { left: crop.x * scale, top: crop.y * scale, width: crop.w * scale, height: crop.h * scale };
  const sizeTool = tool === "crop" ? null : tool;

  return (
    <div className="pscrim img-editor-scrim" onMouseDown={(e) => { if (e.target === e.currentTarget) onCancel(); }}>
      <div className="img-editor" role="dialog" aria-modal="true" aria-label={t("image.editTitle")}>
        <div className="ie-bar">
          <div className="seg" role="toolbar" aria-label={t("image.editTitle")}>
            {TOOLS.map(({ tool: k, label }) => (
              <button key={k} type="button" aria-pressed={tool === k} onClick={() => setTool(k)}>{t(label)}</button>
            ))}
          </div>
          {(tool === "pen" || tool === "marker") && (
            <div className="ie-colors" role="radiogroup" aria-label={t("image.color")}>
              {COLORS.map(({ color, name }) => (
                <button key={color} type="button" role="radio" aria-checked={colors[tool] === color}
                  aria-label={name} title={name} style={{ background: color }}
                  onClick={() => setColors((c) => ({ ...c, [tool]: color }))} />
              ))}
            </div>
          )}
          {sizeTool && (
            <label className="ie-size">
              <span>{t("image.size")}</span>
              <input type="range" min={SIZES[sizeTool][0]} max={SIZES[sizeTool][1]} value={sizes[sizeTool]}
                onChange={(e) => setSizes((s) => ({ ...s, [sizeTool]: Number(e.target.value) }))} />
              <span className="ie-size-dot" aria-hidden="true">
                <i style={{
                  width: Math.min(28, sizes[sizeTool]), height: Math.min(28, sizes[sizeTool]),
                  background: sizeTool === "eraser" ? "transparent" : colors[sizeTool],
                  opacity: sizeTool === "marker" ? 0.6 : 1,
                }} />
              </span>
            </label>
          )}
          <button type="button" className="btn-soft" disabled={!history.length} onClick={undo}>{t("image.undo")}</button>
          <button type="button" className="btn-soft" disabled={!state.strokes.length && !state.crop} onClick={reset}
            title={t("image.resetHint")}>{t("image.reset")}</button>
          <span className="ie-spacer" />
          <button type="button" className="btn-soft" onClick={onCancel}>{t("math.cancel")}</button>
          <button type="button" className="btn-soft primary" disabled={!dirty} onClick={() => void save()}>{t("math.save")}</button>
        </div>
        <div className="ie-stage">
          {error ? <p className="ie-error">{error}</p> : (
            <div className={`ie-canvas tool-${tool}${dragging ? " dragging" : ""}`} onPointerDown={onPointerDown} onPointerMove={onPointerMove}
              onPointerUp={onPointerUp} onPointerCancel={onPointerUp} onPointerLeave={() => setCursor(null)}>
              <canvas ref={canvasRef} />
              {box && (
                <div className="ie-crop" style={box}>
                  {tool === "crop" && (
                    <>
                      <div className="ie-grid" />
                      <div className="ie-crop-move" data-handle="move" />
                      {(["n", "s", "e", "w"] as const).map((h) => <span key={h} className={`ie-edge ${h}`} data-handle={h} />)}
                      {(["nw", "ne", "sw", "se"] as const).map((h) => <span key={h} className={`ie-corner ${h}`} data-handle={h} />)}
                    </>
                  )}
                </div>
              )}
              {sizeTool && cursor && (
                <span className={`ie-cursor ${sizeTool}`} style={{
                  left: cursor.x, top: cursor.y, width: sizes[sizeTool], height: sizes[sizeTool],
                  borderColor: sizeTool === "eraser" ? undefined : colors[sizeTool],
                }} />
              )}
            </div>
          )}
        </div>
        <p className="ie-hint">{t(HINTS[tool])}</p>
      </div>
    </div>
  );
}
