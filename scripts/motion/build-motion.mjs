/**
 * Builds docs/motion/marktools-features.json: a Lottie animation (1280×720,
 * 60 fps, 30 s) walking through Marktools' features. Every movement is a
 * keyframe with a bezier ease, so players interpolate it smoothly at any size.
 * Text is turned into vector glyphs from the app's own fonts (Inter and
 * Literata), so the file plays the same in every Lottie player, with no fonts
 * to install.
 *
 *   node scripts/motion/build-motion.mjs
 *
 * Preview: docs/motion/index.html (open it through any local web server).
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const fontkit = require("fontkit");
const { decompress } = require("wawoff2");
const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../..");

const FR = 60;
const W = 1280;
const H = 720;
const DURATION = 30;
const f = (sec) => Math.round(sec * FR);

/* ---------- Colours ---------- */
const hex = (h) => [1, 3, 5].map((i) => Math.round((parseInt(h.slice(i, i + 2), 16) / 255) * 1000) / 1000);
const C = {
  stage: hex("#efe6d6"),
  win: hex("#fbf8f1"),
  side: hex("#f0e8da"),
  line: hex("#e2d6c2"),
  bar: hex("#d9ccb6"),
  fg: hex("#3b2f25"),
  soft: hex("#6b5d4f"),
  muted: hex("#9a8b78"),
  accent: hex("#b5652d"),
  accentSoft: hex("#f3dfc8"),
  dark: hex("#2b2b2b"),
  white: hex("#fffdf9"),
  yellow: hex("#ffd43b"),
  red: hex("#e03131"),
};
/** Window palettes for the theme scene. */
const THEMES = {
  paper: { win: C.win, side: C.side, line: C.line, bar: C.bar, ink: hex("#cbbba3"), hl: C.accentSoft },
  sepia: { win: hex("#f4e6cc"), side: hex("#e9d6b4"), line: hex("#d8c19a"), bar: hex("#cdb48a"), ink: hex("#b59a6e"), hl: hex("#e6c99c") },
  night: { win: hex("#1f2329"), side: hex("#262b32"), line: hex("#363c45"), bar: hex("#3f4650"), ink: hex("#59626f"), hl: hex("#3d3428") },
};

/* ---------- Keyframes ---------- */
const EASES = {
  smooth: [0.45, 0, 0.2, 1], // gentle in, long settle
  out: [0.16, 1, 0.3, 1], // decelerate
  back: [0.34, 1.45, 0.64, 1], // small overshoot
  linear: [0.5, 0.5, 0.5, 0.5],
};
const P = (v) => (v && typeof v === "object" && "a" in v ? v : { a: 0, k: v });
/** Animated property: [[seconds, value, ease?], …]; ease applies to the move *from* that key. */
function A(keys, ease = "smooth") {
  return {
    a: 1,
    k: keys.map(([t, v, e], i) => {
      const s = Array.isArray(v) ? v : [v];
      const kf = { t: f(t), s };
      if (i < keys.length - 1) {
        const name = e ?? ease;
        if (name === "hold") kf.h = 1;
        else {
          const [ox, oy, ix, iy] = EASES[name];
          kf.o = { x: s.map(() => ox), y: s.map(() => oy) };
          kf.i = { x: s.map(() => ix), y: s.map(() => iy) };
        }
      }
      return kf;
    }),
  };
}
const rgba = (c, a = 1) => [...c, a];
/** Fade in at `t0`, out at `t1` (seconds, local). */
const fade = (t0, t1, d = 0.35) =>
  A([[t0, 0], [t0 + d, 100], ...(t1 !== undefined ? [[t1 - d, 100], [t1, 0]] : [])]);

/* ---------- Layers ---------- */
let nextInd = 1;
function base(ty, o) {
  const L = {
    ddd: 0, ind: nextInd++, ty, nm: o.nm ?? "layer", sr: 1,
    ks: { o: P(o.o ?? 100), r: P(o.r ?? 0), p: P(o.p ?? [0, 0]), a: P(o.a ?? [0, 0]), s: P(o.s ?? [100, 100]) },
    ao: 0, ip: o.ip ?? 0, op: o.op ?? f(DURATION), st: o.st ?? 0, bm: 0,
  };
  if (o.parent) L.parent = o.parent;
  return L;
}
const nul = (o = {}) => ({ ...base(3, o) });
/** Shape layer; `shapes` are listed back to front (Lottie draws the first item on top). */
const shape = (shapes, o = {}) => ({ ...base(4, o), shapes: [...shapes].reverse() });
/* ---------- Text as vector glyphs ---------- */
async function loadFont(family, weight) {
  const file = resolve(ROOT, `node_modules/@fontsource-variable/${family}/files/${family}-latin-wght-normal.woff2`);
  const ttf = Buffer.from(await decompress(readFileSync(file)));
  return fontkit.create(ttf).getVariation({ wght: weight });
}
const FONTS = {
  Sans: await loadFont("inter", 400),
  SansBold: await loadFont("inter", 700),
  Serif: await loadFont("literata", 400),
  SerifBold: await loadFont("literata", 700),
};
const r2 = (n) => Math.round(n * 10) / 10; // 0.1 px is plenty and keeps the file small
/** Font outline commands → Lottie contours, through point transform `tf`. */
function contours(commands, tf) {
  const out = [];
  let cur = null;
  let last = null;
  const close = () => {
    if (cur && cur.v.length > 1) {
      const n = cur.v.length, a = cur.v[0], b = cur.v[n - 1];
      if (Math.abs(a[0] - b[0]) < 1e-3 && Math.abs(a[1] - b[1]) < 1e-3) {
        cur.i[0] = cur.i[n - 1];
        cur.v.pop(); cur.i.pop(); cur.o.pop();
      }
      out.push({ c: true, v: cur.v.map((p) => p.map(r2)), i: cur.i.map((p) => p.map(r2)), o: cur.o.map((p) => p.map(r2)) });
    }
    cur = null;
  };
  const curve = (c1, c2, p) => {
    cur.o[cur.o.length - 1] = [c1[0] - last[0], c1[1] - last[1]];
    cur.v.push(p); cur.i.push([c2[0] - p[0], c2[1] - p[1]]); cur.o.push([0, 0]);
    last = p;
  };
  for (const { command, args } of commands) {
    if (command === "moveTo") {
      close();
      last = tf(args[0], args[1]);
      cur = { v: [last], i: [[0, 0]], o: [[0, 0]] };
    } else if (command === "lineTo") {
      last = tf(args[0], args[1]);
      cur.v.push(last); cur.i.push([0, 0]); cur.o.push([0, 0]);
    } else if (command === "quadraticCurveTo") {
      const q = tf(args[0], args[1]), p = tf(args[2], args[3]);
      curve([last[0] + (2 / 3) * (q[0] - last[0]), last[1] + (2 / 3) * (q[1] - last[1])], [p[0] + (2 / 3) * (q[0] - p[0]), p[1] + (2 / 3) * (q[1] - p[1])], p);
    } else if (command === "bezierCurveTo") {
      curve(tf(args[0], args[1]), tf(args[2], args[3]), tf(args[4], args[5]));
    } else if (command === "closePath") {
      close();
    }
  }
  close();
  return out;
}
/**
 * Text drawn as a shape layer; `p` is the baseline at the left (j 0), centre (j 2) or right (j 1).
 * `tr` is extra letter spacing in thousandths of an em.
 */
function text(str, o) {
  const size = o.size ?? 20;
  const font = FONTS[o.font ?? "Sans"];
  const k = size / font.unitsPerEm;
  const track = ((o.tr ?? 0) / 1000) * size;
  const run = font.layout(str);
  const glyphs = [];
  let x = 0;
  run.glyphs.forEach((g, i) => {
    if (g.id === 0) throw new Error(`"${String.fromCodePoint(...g.codePoints)}" is not in ${o.font ?? "Sans"}`);
    const pos = run.positions[i];
    glyphs.push({ g, x: x + pos.xOffset * k, y: -pos.yOffset * k });
    x += pos.xAdvance * k + track;
  });
  const width = x - (glyphs.length ? track : 0);
  const dx = o.j === 2 ? -width / 2 : o.j === 1 ? -width : 0;
  const paths = glyphs.flatMap(({ g, x: gx, y: gy }) =>
    contours(g.path.commands, (px, py) => [dx + gx + px * k, gy - py * k]).map((ks) => ({ ty: "sh", ks: P(ks) })));
  return shape([grp([...paths, fl(o.color ?? C.fg)])], { nm: o.nm ?? `text: ${str}`, ...o });
}

/* ---------- Shapes ---------- */
const grp = (items, { p = [0, 0], a = [0, 0], s = [100, 100], r = 0, o = 100, nm = "g" } = {}) => ({
  ty: "gr", nm, it: [...items, { ty: "tr", p: P(p), a: P(a), s: P(s), r: P(r), o: P(o), sk: P(0), sa: P(0) }],
});
const rc = (w, h, r = 0) => ({ ty: "rc", d: 1, p: P([0, 0]), s: Array.isArray(w) ? P(w) : P(w?.a ? w : [w, h]), r: P(r) });
const el = (w, h = w) => ({ ty: "el", d: 1, p: P([0, 0]), s: P([w, h]) });
const fl = (c, o = 100) => ({ ty: "fl", c: c.a ? c : P(rgba(c)), o: P(o), r: 1 });
const st = (c, w, o = 100) => ({ ty: "st", c: c.a ? c : P(rgba(c)), o: P(o), w: P(w), lc: 2, lj: 2 });
const gf = (from, to, start, end) => ({
  ty: "gf", o: P(100), r: 1, t: 1, s: P(start), e: P(end),
  g: { p: 2, k: P([0, ...from, 1, ...to]) },
});
/** Straight-segment path through `pts` (optionally rounded via `curve` tangents). */
function path(pts, closed = false, curve = 0) {
  const n = pts.length;
  const tan = pts.map((p, i) => {
    if (!curve || ((i === 0 || i === n - 1) && !closed)) return [0, 0];
    const a = pts[(i - 1 + n) % n], b = pts[(i + 1) % n];
    return [((b[0] - a[0]) * curve) / 2, ((b[1] - a[1]) * curve) / 2];
  });
  return { ty: "sh", ks: P({ c: closed, v: pts, i: tan.map(([x, y]) => [-x, -y]), o: tan }) };
}
const trim = (e, s = P(0)) => ({ ty: "tm", s, e, o: P(0), m: 1 });
/** A filled rounded rectangle centred on `p`. */
const box = (w, h, r, c, p = [0, 0], extra = {}) => grp([rc(w, h, r), fl(c, extra.o ?? 100), ...(extra.stroke ? [st(extra.stroke, extra.sw ?? 1)] : [])], { p });
/** A skeleton text line: rounded bar from x (left) with width w, centred on y. */
const bar = (x, y, w, c, h = 9) => box(w, h, h / 2, c, [x + w / 2, y]);

/* ---------- Window geometry (main comp) ---------- */
const WIN = { l: 150, t: 170, w: 980, h: 510 };
WIN.r = WIN.l + WIN.w;
WIN.b = WIN.t + WIN.h;
const SIDE_W = 200;
const CONTENT_L = WIN.l + SIDE_W; // 350
const COL = 420; // text column x
const CX = (CONTENT_L + WIN.r) / 2; // 740

/* ---------- Precomp helpers ---------- */
const assets = [];
const main = [];
/** Put `layers` (local time, 0 = start) into a precomp shown from `start` to `end` (seconds). */
function precomp(id, layers, start, end, ks = {}) {
  assets.push({ id, nm: id, layers, fr: FR });
  main.push({
    ...base(0, { nm: id, ip: f(start), op: f(end), st: f(start), ...ks }),
    refId: id, w: W, h: H,
  });
}

/** Scene title above the window: "01" label, title and subtitle. */
function sceneTitle(num, title, sub, dur) {
  const o = fade(0.15, dur);
  const p = A([[0.15, [WIN.l, 18]], [0.75, [WIN.l, 0]]], "out");
  const holder = nul({ nm: "title", p });
  return [
    holder,
    text(num, { nm: "num", font: "SansBold", size: 14, color: C.accent, tr: 120, p: [0, 64], parent: holder.ind, o }),
    text(title, { nm: "title", font: "SerifBold", size: 34, color: C.fg, p: [0, 108], parent: holder.ind, o }),
    text(sub, { nm: "sub", size: 17, color: C.soft, p: [0, 142], parent: holder.ind, o: fade(0.35, dur) }),
  ];
}

/** A small popup menu: rows of [icon, label]; returns layers parented to a holder at `at` (top-left). */
function menu({ at, rows, width = 250, appear, disappear, highlight }) {
  const rowH = 36;
  const h = rows.length * rowH + 12;
  const o = fade(appear, disappear, 0.25);
  const holder = shape([
    box(width + 6, h + 6, 13, C.dark, [width / 2, h / 2 + 6], { o: 6 }),
    box(width, h, 11, C.white, [width / 2, h / 2], { stroke: C.line }),
  ], { nm: "menu", a: [0, 0], p: at, s: A([[appear, [94, 94]], [appear + 0.35, [100, 100]]], "out"), o });
  const layers = [holder];
  if (highlight) {
    layers.push(shape([box(width - 12, rowH - 4, 7, C.accentSoft, [width / 2, 0])], {
      nm: "hl", parent: holder.ind, o,
      p: A(highlight.map(([t, row], i) => [t, [0, 6 + rowH / 2 + row * rowH], i < highlight.length - 1 ? "smooth" : undefined])),
    }));
  }
  rows.forEach(([icon, label, check], i) => {
    const y = 6 + rowH / 2 + i * rowH;
    layers.push(shape([box(26, 26, 6, C.win, [24, y], { stroke: C.line })], { nm: "ico", parent: holder.ind, o }));
    layers.push(text(icon, { nm: "icon", font: "SansBold", size: 11, j: 2, color: C.soft, p: [24, y + 4], parent: holder.ind, o }));
    layers.push(text(label, { nm: "label", size: 14, color: C.fg, p: [48, y + 5], parent: holder.ind, o }));
    if (check) layers.push(shape([grp([path([[-5, 0], [-1.5, 4], [5.5, -4]]), st(C.accent, 2)], { p: [width - 22, y] })], { nm: "check", parent: holder.ind, o }));
  });
  return layers;
}

/* =========================================================================
 * Background (whole film)
 * ======================================================================= */
main.push(shape([
  box(W, H, 0, C.stage, [W / 2, H / 2]),
  grp([el(520), fl(C.accentSoft, 55)], { p: A([[0, [180, 120]], [DURATION, [330, 220]]], "linear") }),
  grp([el(640), fl(hex("#e8dcc6"), 70)], { p: A([[0, [1150, 650]], [DURATION, [980, 560]]], "linear") }),
], { nm: "background" }));

/* =========================================================================
 * Intro 0 – 3.2
 * ======================================================================= */
{
  const L = [];
  const out = A([[0, [0, 0]], [2.45, [0, 0]], [3.1, [0, -40]]], "smooth");
  const group = nul({ nm: "intro", p: out });
  L.push(group);
  const logo = shape([
    box(128, 128, 30, C.dark, [0, 0]),
  ], { nm: "logo", p: [W / 2, 268], parent: group.ind, s: A([[0.15, [0, 0]], [0.8, [100, 100]]], "back"), o: A([[0.15, 0], [0.4, 100], [2.6, 100], [3.0, 0]]) });
  L.push(logo);
  L.push(text("MT", { nm: "mt", font: "SerifBold", size: 54, j: 2, color: C.white, p: [0, 19], parent: logo.ind, o: A([[0.15, 0], [0.4, 100], [2.6, 100], [3.0, 0]]) }));
  L.push(text("Marktools", {
    nm: "wordmark", font: "SerifBold", size: 64, j: 2, color: C.fg, parent: group.ind,
    p: A([[0.55, [W / 2, 430]], [1.25, [W / 2, 410]]], "out"), o: A([[0.55, 0], [1.0, 100], [2.6, 100], [3.0, 0]]),
  }));
  L.push(text("A calm markdown editor for your own notes", {
    nm: "tagline", size: 22, j: 2, color: C.soft, parent: group.ind,
    p: A([[0.85, [W / 2, 466]], [1.55, [W / 2, 452]]], "out"), o: A([[0.85, 0], [1.3, 100], [2.6, 100], [3.0, 0]]),
  }));
  L.push(text("Windows · macOS · Linux", {
    nm: "platforms", font: "SansBold", size: 13, tr: 160, j: 2, color: C.accent, parent: group.ind,
    p: [W / 2, 500], o: A([[1.15, 0], [1.6, 100], [2.6, 100], [3.0, 0]]),
  }));
  precomp("intro", L.reverse(), 0, 3.2);
}

/* =========================================================================
 * Window (2.4 – 27.4), with theme colours changing in the theme scene
 * ======================================================================= */
const WIN_START = 2.4;
const THEME_AT = 23.6; // theme scene start (absolute)
/** Theme colour of `role` over time (local to the window precomp). */
function themed(role) {
  const s = THEME_AT - WIN_START;
  return A([
    [s + 0.8, rgba(THEMES.paper[role])], [s + 1.25, rgba(THEMES.sepia[role])],
    [s + 1.85, rgba(THEMES.sepia[role])], [s + 2.3, rgba(THEMES.night[role])],
  ]);
}
{
  const L = [];
  const lift = nul({
    nm: "window", a: [W / 2, H / 2], p: A([[0, [W / 2, H / 2 + 70]], [0.8, [W / 2, H / 2]], [24.4, [W / 2, H / 2]], [25.0, [W / 2, H / 2 + 30]]], "out"),
    s: A([[24.4, [100, 100]], [25.0, [96, 96]]]),
  });
  L.push(lift);
  const o = A([[0, 0], [0.5, 100], [24.4, 100], [25.0, 0]]);
  const wc = { x: WIN.l + WIN.w / 2, y: WIN.t + WIN.h / 2 };
  // soft shadow
  L.push(shape([
    box(WIN.w + 24, WIN.h + 24, 24, C.dark, [wc.x, wc.y + 14], { o: 4 }),
    box(WIN.w + 8, WIN.h + 8, 18, C.dark, [wc.x, wc.y + 6], { o: 6 }),
  ], { nm: "shadow", parent: lift.ind, o }));
  // body + sidebar
  L.push(shape([
    grp([rc(WIN.w, WIN.h, 14), fl(themed("win"))], { p: [wc.x, wc.y] }),
  ], { nm: "body", parent: lift.ind, o }));
  L.push(shape([
    grp([rc(SIDE_W, WIN.h, 14), fl(themed("side"))], { p: [WIN.l + SIDE_W / 2, wc.y] }),
    grp([rc(20, WIN.h, 0), fl(themed("side"))], { p: [CONTENT_L - 10, wc.y] }),
    grp([rc(1, WIN.h, 0), fl(themed("line"))], { p: [CONTENT_L, wc.y] }),
    grp([rc(WIN.r - CONTENT_L, 1, 0), fl(themed("line"))], { p: [(CONTENT_L + WIN.r) / 2, WIN.t + 46] }),
  ], { nm: "chrome", parent: lift.ind, o }));
  // sidebar content
  const rows = [[280, 92], [306, 74], [332, 108], [358, 84], [384, 62], [410, 96]];
  L.push(shape([
    box(22, 22, 6, C.dark, [WIN.l + 26, WIN.t + 24]),
    grp([rc(74, 9, 4.5), fl(themed("ink"))], { p: [WIN.l + 81, WIN.t + 24] }),
    grp([rc(176, 26, 7), fl(themed("win"))], { p: [WIN.l + SIDE_W / 2, WIN.t + 64] }),
    grp([rc(92, 7, 3.5), fl(themed("bar"))], { p: [WIN.l + 72, WIN.t + 64] }),
    grp([rc(180, 24, 6), fl(themed("hl"))], { p: [WIN.l + SIDE_W / 2, rows[2][0]] }),
    ...rows.map(([y, w]) => grp([rc(w, 8, 4), fl(themed("bar"))], { p: [WIN.l + 40 + w / 2, y] })),
    ...rows.map(([y]) => grp([rc(10, 10, 2.5), fl(themed("ink"))], { p: [WIN.l + 26, y] })),
  ], { nm: "sidebar", parent: lift.ind, o }));
  // top bar: breadcrumb and Write/Read/Source switch
  L.push(shape([
    ...[[40, 0], [52, 52], [66, 116]].map(([w, x]) => grp([rc(w, 8, 4), fl(themed("bar"))], { p: [CONTENT_L + 30 + x + w / 2, WIN.t + 23] })),
    grp([rc(150, 26, 8), fl(themed("side"))], { p: [WIN.r - 110, WIN.t + 23] }),
    grp([rc(48, 20, 6), fl(themed("win"))], { p: [WIN.r - 158, WIN.t + 23] }),
    ...[0, 1, 2].map((i) => grp([rc(26, 6, 3), fl(themed("ink"))], { p: [WIN.r - 158 + i * 48, WIN.t + 23] })),
  ], { nm: "topbar", parent: lift.ind, o }));
  precomp("window", L.reverse(), WIN_START, 27.4);
}

/* =========================================================================
 * Scenes
 * ======================================================================= */
function scene(id, start, end, build) {
  const dur = end - start;
  const layers = build(dur);
  precomp(id, layers.reverse(), start, end, { o: A([[start, 0], [start + 0.3, 100], [end - 0.3, 100], [end, 0]]) });
}
const top = WIN.t + 46; // content top

// 1 · Slash menu
scene("slash", 3.0, 6.6, (dur) => {
  const L = sceneTitle("01 · SLASH MENU", "Type / for anything", "Headings, lists, tables, math and images, one keystroke away.", dur);
  L.push(text("Weekly notes", { font: "SerifBold", size: 34, p: [COL, top + 64], o: fade(0.3) }));
  L.push(shape([bar(COL, top + 96, 440, C.bar), bar(COL, top + 120, 360, C.bar)], { o: fade(0.4) }));
  const lineY = top + 160;
  // caret: blinks, then sits after the slash
  L.push(shape([box(2, 24, 1, C.accent, [0, 0])], {
    nm: "caret",
    p: A([[0, [COL + 1, lineY - 7]], [0.95, [COL + 1, lineY - 7], "hold"], [1.0, [COL + 13, lineY - 7]]]),
    o: A([[0, 0], [0.3, 100, "hold"], [0.55, 0, "hold"], [0.8, 100, "hold"], [1.1, 100, "hold"], [1.35, 0, "hold"], [1.6, 100, "hold"], [2.6, 0]]),
  }));
  L.push(text("/", { size: 22, font: "Serif", color: C.fg, p: [COL, lineY], o: A([[0.95, 0, "hold"], [1.0, 100], [2.6, 100], [2.8, 0]]) }));
  L.push(...menu({
    at: [COL, lineY + 14], appear: 1.1, disappear: 2.75, width: 260,
    rows: [["H1", "Heading 1"], ["•", "Bulleted list"], ["1.", "Numbered list"], ["|||", "Table"], ["$$", "Math block"]],
    highlight: [[1.1, 0], [1.55, 0], [1.85, 1], [2.05, 2], [2.3, 3]],
  }));
  // the chosen table grows in
  const tbl = shape([
    ...[0, 1, 2].flatMap((c) => [0, 1, 2].map((r) =>
      box(150, 38, 0, r === 0 ? C.side : C.white, [COL + 75 + c * 150, lineY - 4 + r * 38], { stroke: C.line }))),
  ], { nm: "table", a: [COL, lineY - 23], p: [COL, lineY - 23], s: A([[2.75, [100, 0]], [3.2, [100, 100]]], "out"), o: A([[2.75, 0], [2.95, 100]]) });
  L.push(tbl);
  return L;
});

// 2 · Turn into
scene("turn", 6.4, 10.0, (dur) => {
  const L = sceneTitle("02 · BLOCKS", "Change any block in a click", "Text, H1–H5, lists, quotes and code, from the handle or the toolbar.", dur);
  const y = top + 74;
  // drag handle (highlight behind the grip first)
  L.push(shape([box(24, 26, 5, C.accentSoft, [COL - 22, y - 7])], { nm: "grip-hl", o: A([[0.55, 0], [0.75, 100], [1.85, 100], [2.05, 0]]) }));
  L.push(shape([
    grp([path([[-5, 0], [5, 0]]), st(C.muted, 1.8), ], { p: [COL - 46, y - 7] }),
    grp([path([[0, -5], [0, 5]]), st(C.muted, 1.8)], { p: [COL - 46, y - 7] }),
    ...[-5, 0, 5].flatMap((dy) => [-2.5, 2.5].map((dx) => grp([el(3.2), fl(C.muted)], { p: [COL - 22 + dx, y - 7 + dy] }))),
  ], { nm: "handle", o: fade(0.35) }));
  // paragraph → heading (cross-fade while growing)
  L.push(text("Launch checklist", {
    nm: "para", font: "Serif", size: 20, p: [COL, y], a: [0, 0],
    s: A([[1.95, [100, 100]], [2.45, [170, 170]]], "smooth"), o: A([[0.2, 0], [0.5, 100], [1.95, 100], [2.3, 0]]),
  }));
  L.push(text("Launch checklist", {
    nm: "h1", font: "SerifBold", size: 34, p: [COL, y + 4], a: [0, 0],
    s: A([[1.95, [59, 59]], [2.45, [100, 100]]], "smooth"), o: A([[2.05, 0], [2.4, 100]]),
  }));
  L.push(shape([bar(COL, y + 40, 420, C.bar), bar(COL, y + 64, 470, C.bar), bar(COL, y + 88, 300, C.bar)], {
    p: A([[0, [0, -20]], [1.95, [0, -20]], [2.45, [0, 0]]]), o: fade(0.4),
  }));
  L.push(...menu({
    at: [COL - 34, y + 12], appear: 0.7, disappear: 1.95, width: 240,
    rows: [["T", "Text", true], ["H1", "Heading 1"], ["H2", "Heading 2"], ["H3", "Heading 3"], ["•", "Bulleted list"]],
    highlight: [[0.7, 0], [1.2, 0], [1.5, 1]],
  }));
  return L;
});

// 3 · Tables
scene("tables", 9.8, 13.4, (dur) => {
  const L = sceneTitle("03 · TABLES", "Tables that grow with you", "Insert rows and columns where you point, or copy a table as an image.", dur);
  const y0 = top + 40, cw = 150, ch = 44;
  const data = [["Task", "Design", "Build"], ["Owner", "Ana", "Budi"], ["Status", "Done", "Doing"]];
  const grow = 1.55; // new column opens
  const column = (ci, x, extra = {}) => {
    const col = shape(
      [0, 1, 2].map((r) => box(cw, ch, 0, r === 0 ? C.side : C.white, [cw / 2, ch / 2 + r * ch], { stroke: C.line })),
      { nm: `col${ci}`, p: x, ...extra },
    );
    const cells = data[ci]?.map((label, r) =>
      text(label, { font: r === 0 ? "SansBold" : "Sans", size: 15, color: C.fg, p: [16, ch / 2 + 5 + r * ch], parent: col.ind, o: extra.o ?? fade(0.3) })) ?? [];
    return [col, ...cells];
  };
  L.push(...column(0, [COL, y0], { o: fade(0.3) }));
  L.push(...column(1, A([[0, [COL + cw, y0]], [grow, [COL + cw, y0]], [grow + 0.6, [COL + 2 * cw, y0]]]), { o: fade(0.3) }));
  L.push(...column(2, A([[0, [COL + 2 * cw, y0]], [grow, [COL + 2 * cw, y0]], [grow + 0.6, [COL + 3 * cw, y0]]]), { o: fade(0.3) }));
  // the inserted column opens from the border
  L.push(shape([0, 1, 2].map((r) => box(cw, ch, 0, r === 0 ? C.side : C.white, [cw / 2, ch / 2 + r * ch], { stroke: C.line })), {
    nm: "new-col", a: [0, 0], p: [COL + cw, y0], s: A([[grow, [0, 100]], [grow + 0.6, [100, 100]]]), o: A([[grow, 0], [grow + 0.1, 100]]),
  }));
  // hover marker on the border, then the pill
  const markerX = A([[0, [COL + cw, 0]], [grow, [COL + cw, 0]], [grow + 0.6, [COL + 2 * cw, 0]]]);
  L.push(shape([box(2, 3 * ch, 1, C.accent, [0, y0 + 1.5 * ch])], { nm: "border", p: markerX, o: A([[0.7, 0], [0.9, 100], [grow, 100], [grow + 0.2, 0]]) }));
  const pill = shape([box(132, 26, 13, C.white, [0, 0], { stroke: C.line }), grp([path([[-5, 0], [5, 0]]), st(C.accent, 2)], { p: [-50, 0] }), grp([path([[0, -5], [0, 5]]), st(C.accent, 2)], { p: [-50, 0] })], {
    nm: "pill", p: [COL + cw, y0 - 2], s: A([[0.85, [80, 80]], [1.15, [100, 100]]], "back"), o: A([[0.85, 0], [1.05, 100], [grow - 0.1, 100], [grow + 0.1, 0]]),
  });
  L.push(pill);
  L.push(text("Insert column", { size: 12.5, color: C.fg, p: [-38, 4.5], parent: pill.ind, o: A([[0.85, 0], [1.05, 100], [grow - 0.1, 100], [grow + 0.1, 0]]) }));
  // copied-as-image toast
  const toast = shape([box(250, 36, 18, C.dark, [0, 0]), grp([path([[-5, 0], [-1.5, 4], [5.5, -4]]), st(C.white, 2)], { p: [-102, 0] })], {
    nm: "toast", p: A([[2.5, [CX, WIN.b - 36]], [2.9, [CX, WIN.b - 52]]], "out"), o: A([[2.5, 0], [2.8, 100]]),
  });
  L.push(toast);
  L.push(text("Table copied as an image", { size: 13.5, color: C.white, p: [-86, 5], parent: toast.ind, o: A([[2.5, 0], [2.8, 100]]) }));
  return L;
});

// 4 · Images
scene("images", 13.2, 17.4, (dur) => {
  const L = sceneTitle("04 · IMAGES", "Images you can shape", "Paste, resize, caption, crop and mark them up. The original is always kept.", dur);
  const cy = top + 180;
  const pw = 400, ph = 236;
  const sizeK = A([[1.25, [100, 100]], [1.95, [82, 82]]]);
  const photo = shape([
    grp([rc(pw, ph, 8), gf(hex("#f6c27a"), hex("#e9876b"), [0, -ph / 2], [0, ph / 2])]),
    grp([el(62), fl(hex("#fff1c9"))], { p: [70, -30] }),
    grp([path([[-pw / 2, 40], [-110, -30], [-40, 30], [30, -50], [120, 20], [pw / 2, -10], [pw / 2, ph / 2], [-pw / 2, ph / 2]], true), fl(hex("#8a5a64"))]),
    grp([path([[-pw / 2, 80], [-60, 30], [60, 70], [pw / 2, 40], [pw / 2, ph / 2], [-pw / 2, ph / 2]], true), fl(hex("#5d3f52"))]),
  ], { nm: "photo", p: [CX, cy], s: A([[0.15, [94, 94]], [0.6, [100, 100]], [1.25, [100, 100]], [1.95, [82, 82]]], "out"), o: A([[0.15, 0], [0.45, 100]]) });
  L.push(photo);
  // highlighter + pen ring, drawn on the photo (parented, so they follow the resize)
  L.push(shape([grp([path([[-150, 92], [-50, 86], [40, 90], [150, 84]], false, 0.6), st(C.yellow, 18, 55), trim(A([[2.55, 0], [3.05, 100]]))])], {
    nm: "marker", parent: photo.ind,
  }));
  L.push(shape([grp([el(96, 92), st(C.red, 3.5), trim(A([[3.0, 0], [3.5, 100]]))], { p: [70, -30], r: -60 })], { nm: "pen", parent: photo.ind }));
  // selection: outline + corner dots + toolbar (follow the resize via the same scale)
  const sel = shape([
    grp([rc(pw + 4, ph + 4, 10), st(C.accent, 2.5)]),
    ...[[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([sx, sy]) => grp([el(13), fl(C.white), st(C.accent, 2.5)], { p: [(sx * (pw + 4)) / 2, (sy * (ph + 4)) / 2] })),
  ], { nm: "selection", p: [CX, cy], s: sizeK, o: A([[0.75, 0], [0.95, 100], [3.55, 100], [3.75, 0]]) });
  L.push(sel);
  const tb = shape([
    box(200, 36, 10, C.white, [0, 0], { stroke: C.line }),
    ...[-72, -40, -2, 30, 62].map((x, i) => box(22, 16, 4, i === 3 ? C.accentSoft : C.side, [x, 0])),
    grp([rc(1, 18, 0), fl(C.line)], { p: [-21, 0] }),
  ], {
    nm: "toolbar", p: A([[0.75, [CX, cy - ph / 2 - 30]], [1.25, [CX, cy - ph / 2 - 30]], [1.95, [CX, cy - (ph * 0.82) / 2 - 30]]]),
    o: A([[0.85, 0], [1.05, 100], [3.55, 100], [3.75, 0]]),
  });
  L.push(tb);
  // caption
  L.push(text("Golden hour, day three", { size: 15, j: 2, color: C.muted, font: "Serif", p: A([[2.05, [CX, cy + (ph * 0.82) / 2 + 34]], [2.45, [CX, cy + (ph * 0.82) / 2 + 28]]], "out"), o: A([[2.05, 0], [2.4, 100]]) }));
  // crop brackets close in
  const k = 0.82, hw = (pw * k) / 2, hh = (ph * k) / 2;
  const corner = (sx, sy) => shape([grp([path([[0, sy * 22], [0, 0], [sx * 22, 0]]), st(C.dark, 4.5)])], {
    nm: "crop", p: A([[3.6, [CX + sx * -hw, cy + sy * -hh]], [4.05, [CX + sx * -(hw - 46), cy + sy * -(hh - 26)]]], "smooth"),
    o: A([[3.6, 0], [3.75, 100]]),
  });
  L.push(corner(1, 1), corner(-1, 1), corner(1, -1), corner(-1, -1));
  return L;
});

// 5 · Collapse
scene("fold", 17.2, 20.6, (dur) => {
  const L = sceneTitle("05 · COLLAPSE", "Fold long notes away", "Collapse a section under its heading, open it again. The file never changes.", dur);
  const y = top + 64;
  L.push(text("Research", { font: "SerifBold", size: 28, p: [COL, y], o: fade(0.3) }));
  L.push(shape([grp([path([[-6, -3.5], [0, 3.5], [6, -3.5]]), st(C.accent, 2.4)])], {
    nm: "chevron", p: [COL + 152, y - 9], r: A([[0.9, 0], [1.3, -90], [2.2, -90], [2.6, 0]]), o: fade(0.3),
  }));
  const body = shape([bar(COL, 10, 460, C.bar), bar(COL, 34, 420, C.bar), bar(COL, 58, 470, C.bar), bar(COL, 82, 300, C.bar)], {
    nm: "section", a: [0, 0], p: [0, y + 24], s: A([[0.9, [100, 100]], [1.35, [100, 0]], [2.2, [100, 0]], [2.65, [100, 100]]]),
    o: A([[0.3, 0], [0.6, 100], [0.9, 100], [1.2, 0], [2.3, 0], [2.6, 100]]),
  });
  L.push(body);
  const next = nul({ nm: "next", p: A([[0, [0, 0]], [0.9, [0, 0]], [1.35, [0, -110]], [2.2, [0, -110]], [2.65, [0, 0]]]) });
  L.push(next);
  L.push(text("Next steps", { font: "SerifBold", size: 28, p: [COL, y + 160], parent: next.ind, o: fade(0.35) }));
  L.push(shape([bar(COL, y + 186, 380, C.bar), bar(COL, y + 210, 430, C.bar)], { parent: next.ind, o: fade(0.4) }));
  return L;
});

// 6 · Home
scene("home", 20.4, 23.8, (dur) => {
  const L = sceneTitle("06 · HOME", "Every folder at a glance", "See your notes as cards or a list, sorted the way you like.", dur);
  const names = ["Journal", "Research", "Recipes", "Work", "Ideas", "Travel"];
  const cw = 222, chh = 132, gx = 18, gy = 18;
  const gridL = CX - (3 * cw + 2 * gx) / 2;
  const slot = (i) => [gridL + cw / 2 + (i % 3) * (cw + gx), top + 54 + chh / 2 + Math.floor(i / 3) * (chh + gy)];
  // after the sort, the first two cards swap places
  const order = (i) => (i === 0 ? 1 : i === 1 ? 0 : i);
  names.forEach((name, i) => {
    const t0 = 0.3 + i * 0.1;
    const p = A([[t0, [slot(i)[0], slot(i)[1] + 16], "out"], [t0 + 0.5, slot(i)], [2.0, slot(i)], [2.6, slot(order(i))]]);
    const card = shape([
      box(cw, chh, 12, C.white, [0, 0], { stroke: C.line }),
      box(cw - 32, 50, 6, C.side, [0, -18]),
      bar(-cw / 2 + 16, 30, 120, C.bar, 7),
      bar(-cw / 2 + 16, 46, 80, C.bar, 7),
    ], { nm: `card-${name}`, p, s: A([[t0, [95, 95]], [t0 + 0.5, [100, 100]]], "out"), o: A([[t0, 0], [t0 + 0.3, 100]]) });
    L.push(card);
    L.push(text(name, { font: "SansBold", size: 14, color: C.fg, p: [-cw / 2 + 16, 16], parent: card.ind, o: A([[t0, 0], [t0 + 0.3, 100]]) }));
  });
  const sort = shape([box(150, 28, 8, C.white, [0, 0], { stroke: C.line }), grp([path([[-4, -2], [0, 2], [4, -2]]), st(C.soft, 1.8)], { p: [58, 0] })], {
    nm: "sort", p: [WIN.r - 110, top + 26], o: fade(0.4), s: A([[1.75, [100, 100]], [1.9, [94, 94]], [2.05, [100, 100]]]),
  });
  L.push(sort);
  L.push(text("Last modified", { size: 12.5, color: C.fg, p: [-60, 4.5], parent: sort.ind, o: fade(0.4) }));
  return L;
});

// 7 · Themes (window colours change in the window precomp at the same time)
scene("themes", THEME_AT, 27.0, (dur) => {
  const L = sceneTitle("07 · THEMES", "A calm space, in your colours", "Paper, Sepia, Night or your own palette, plus focus and zen modes.", dur);
  const tk = (role) => A([[0.8, rgba(THEMES.paper[role])], [1.25, rgba(THEMES.sepia[role])], [1.85, rgba(THEMES.sepia[role])], [2.3, rgba(THEMES.night[role])]]);
  const y = top + 60;
  L.push(shape([
    grp([rc(300, 22, 11), fl(tk("ink"))], { p: [COL + 150, y] }),
    ...[[44, 470], [68, 430], [92, 480], [116, 360], [156, 450], [180, 410], [204, 300]].map(([dy, w]) =>
      grp([rc(w, 9, 4.5), fl(tk("bar"))], { p: [COL + w / 2, y + dy] })),
  ], { nm: "article", o: fade(0.3) }));
  // swatches with a ring that moves to the active theme
  const sw = [THEMES.paper.win, THEMES.sepia.win, THEMES.night.win, hex("#e7eefc")];
  const sx = (i) => WIN.r - 150 + i * 34;
  L.push(shape(sw.map((c, i) => grp([el(24), fl(c), st(C.line, 1)], { p: [sx(i), top + 28] })), { nm: "swatches", o: fade(0.4) }));
  L.push(shape([grp([el(32), st(C.accent, 2.5)])], {
    nm: "ring", p: A([[0.8, [sx(0), top + 28]], [1.25, [sx(1), top + 28]], [1.85, [sx(1), top + 28]], [2.3, [sx(2), top + 28]]]), o: fade(0.5),
  }));
  return L;
});

/* =========================================================================
 * Outro 26.8 – 30
 * ======================================================================= */
{
  const L = [];
  const logo = shape([box(96, 96, 24, C.dark, [0, 0])], { nm: "logo", p: [W / 2, 250], s: A([[0.3, [0, 0]], [0.9, [100, 100]]], "back"), o: A([[0.3, 0], [0.5, 100]]) });
  L.push(logo);
  L.push(text("MT", { font: "SerifBold", size: 40, j: 2, color: C.white, p: [0, 14], parent: logo.ind, o: A([[0.3, 0], [0.5, 100]]) }));
  L.push(text("Marktools", { font: "SerifBold", size: 56, j: 2, p: A([[0.6, [W / 2, 388]], [1.2, [W / 2, 372]]], "out"), o: A([[0.6, 0], [1.0, 100]]) }));
  L.push(text("Free and open source · your notes stay plain .md files", { size: 20, j: 2, color: C.soft, p: A([[0.85, [W / 2, 424]], [1.45, [W / 2, 412]]], "out"), o: A([[0.85, 0], [1.25, 100]]) }));
  const pill = shape([box(330, 42, 21, C.accent, [0, 0])], { nm: "cta", p: [W / 2, 476], s: A([[1.2, [90, 90]], [1.6, [100, 100]]], "back"), o: A([[1.2, 0], [1.45, 100]]) });
  L.push(pill);
  L.push(text("github.com/savoreux/marktools", { font: "SansBold", size: 16, j: 2, color: C.white, p: [0, 5.5], parent: pill.ind, o: A([[1.2, 0], [1.45, 100]]) }));
  precomp("outro", L.reverse(), 26.8, DURATION);
}

/* ---------- Assemble ---------- */
const lottie = {
  v: "5.12.2", fr: FR, ip: 0, op: f(DURATION), w: W, h: H, nm: "Marktools features", ddd: 0,
  meta: { g: "scripts/motion/build-motion.mjs" },
  assets,
  // first layer is drawn on top
  layers: main.reverse(),
  markers: [
    ["Intro", 0], ["Slash menu", 3], ["Blocks", 6.4], ["Tables", 9.8], ["Images", 13.2],
    ["Collapse", 17.2], ["Home", 20.4], ["Themes", 23.6], ["Outro", 26.8],
  ].map(([cm, t]) => ({ cm, tm: f(t), dr: 0 })),
};

const out = resolve(dirname(fileURLToPath(import.meta.url)), "../../docs/motion/marktools-features.json");
mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, JSON.stringify(lottie));
console.log(`wrote ${out} (${(JSON.stringify(lottie).length / 1024).toFixed(0)} KB, ${f(DURATION)} frames)`);
