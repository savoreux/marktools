/**
 * Renders docs/motion/marktools-features.json to PNG frames, to turn into a GIF
 * or video with ffmpeg (GitHub READMEs cannot play Lottie files).
 *
 *   node scripts/motion/render-frames.mjs <out-dir> [fps]
 *
 * Then open http://localhost:4317/ in a browser: the page renders every frame
 * with lottie-web and posts it back here. The server exits when done.
 */
import { createServer } from "node:http";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const outDir = resolve(process.argv[2] ?? "motion-frames");
const fps = Number(process.argv[3] ?? 25);
const json = resolve(dirname(fileURLToPath(import.meta.url)), "../../docs/motion/marktools-features.json");
mkdirSync(outDir, { recursive: true });

const page = `<!doctype html><meta charset="utf-8"><title>render</title>
<body style="margin:0"><div id="s" style="width:1280px;height:720px"></div>
<p id="status" style="font:14px sans-serif"></p>
<script src="https://cdnjs.cloudflare.com/ajax/libs/bodymovin/5.12.2/lottie.min.js"></script>
<script>
const anim = lottie.loadAnimation({ container: document.getElementById("s"), renderer: "canvas", loop: false, autoplay: false,
  path: "/anim.json", rendererSettings: { clearCanvas: true, dpr: 1 } });
anim.addEventListener("DOMLoaded", async () => {
  await document.fonts.ready;
  // Wait until fonts and layers are ready; until then the canvas renderer draws nothing.
  while (!anim.isLoaded) await new Promise((r) => setTimeout(r, 50));
  const canvas = document.querySelector("#s canvas");
  const step = anim.frameRate / ${fps};
  const count = Math.floor(anim.totalFrames / step);
  for (let i = 0; i < count; i++) {
    anim.goToAndStop(i * step, true); // the canvas renderer draws synchronously
    const blob = await new Promise((r) => canvas.toBlob(r, "image/png"));
    await fetch("/frame?i=" + i, { method: "POST", body: blob });
    document.getElementById("status").textContent = (i + 1) + " / " + count;
  }
  await fetch("/done", { method: "POST" });
  document.getElementById("status").textContent = "done: " + count + " frames";
});
</script>`;

const server = createServer((req, res) => {
  const url = new URL(req.url, "http://localhost");
  if (req.method === "GET" && url.pathname === "/") return res.end(page);
  if (req.method === "GET" && url.pathname === "/anim.json") {
    res.setHeader("content-type", "application/json");
    return res.end(readFileSync(json));
  }
  if (req.method === "POST" && url.pathname === "/frame") {
    const chunks = [];
    req.on("data", (c) => chunks.push(c));
    req.on("end", () => {
      const i = Number(url.searchParams.get("i"));
      writeFileSync(join(outDir, `f${String(i).padStart(4, "0")}.png`), Buffer.concat(chunks));
      res.end("ok");
    });
    return;
  }
  if (req.method === "POST" && url.pathname === "/done") {
    res.end("ok");
    console.log(`frames written to ${outDir}`);
    setTimeout(() => process.exit(0), 100);
    return;
  }
  res.statusCode = 404;
  res.end();
});
server.listen(4317, () => console.log(`open http://localhost:4317/ (${fps} fps) → ${outDir}`));
