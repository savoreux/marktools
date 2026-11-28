// Marktools site: language switch, OS-aware download, latest release links, tour tabs.
document.documentElement.classList.add("js");

const REPO = "savoreux/marktools";
const LANG_KEY = "marktools.site.lang";
const APP_PREFS = "marktools.prefs"; // the demo app reads its language from here

const ID = {
  "skip": "Lewati ke konten",
  "nav.files": "File",
  "nav.tour": "Tur",
  "nav.download": "Unduh",
  "lang.label": "Bahasa",
  "hero.title": "Ketik garis miring.<br>Simpan markdown biasa.",
  "hero.lede": "Editor yang tenang, setiap catatan tersimpan sebagai file .md.",
  "hero.download": "Unduh Marktools",
  "hero.other": "Semua platform",
  "demo.title": "Editor Marktools asli yang berjalan di browsermu",
  "demo.phoneAlt": "Editor Marktools di layar sempit dengan catatan Welcome terbuka",
  "demo.caption": "Ini editor aslinya, berjalan di browsermu. Klik baris kosong lalu ketik /. Tidak ada yang disimpan di sini.",
  "demo.open": "Buka layar penuh",
  "files.title": "Catatanmu adalah file .md biasa",
  "files.lede": "Buka di VS Code, Obsidian atau GitHub. Tidak ada yang perlu diekspor atau dikonversi.",
  "files.rendered": "Di Marktools",
  "files.shotAlt": "Catatan di Marktools: judul, satu tugas selesai dan satu belum, foto di tengah dengan keterangan, dan satu baris rata tengah",
  "tour.title": "Toolbarnya cukup garis miring",
  "facts.listingCaption": "Folder catatan itu, di pengelola file",
  "facts.name": "Nama",
  "facts.kind": "Jenis",
  "facts.size": "Ukuran",
  "facts.folder": "Folder",
  "facts.oneItem": "1 item",
  "facts.jpeg": "Gambar JPEG",
  "facts.markdown": "Markdown",
  "facts.bytes": "254 byte",
  "tour.slash": "Menu garis miring",
  "tour.blocks": "Ubah blok",
  "tour.table": "Tabel",
  "tour.draw": "Gambar",
  "tour.fold": "Lipat bagian",
  "tour.home": "Beranda",
  "tour.night": "Tema",
  "tour.slashText": "Ketik / di baris mana pun untuk judul, daftar, tabel, rumus, gambar dan tautan.",
  "tour.blocksText": "Klik pegangan di samping blok untuk mengubahnya jadi judul, daftar, kutipan atau kode.",
  "tour.tableText": "Klik kanan sel untuk menyisipkan baris dan kolom, atau salin tabel sebagai gambar.",
  "tour.drawText": "Tempel gambar, lalu ubah ukuran, beri keterangan, potong atau coret. Aslinya tetap disimpan.",
  "tour.foldText": "Lipat bagian panjang di bawah judulnya. Filenya sendiri tidak berubah.",
  "tour.homeText": "Tekan Esc untuk Beranda: setiap folder sebagai kartu, diurutkan sesukamu.",
  "tour.nightText": "Paper, Sepia, Night, atau warnamu sendiri dengan cek kontras langsung.",
  "tour.slashAlt": "Menu garis miring terbuka di baris kosong, berisi teks, judul dan daftar",
  "tour.blocksAlt": "Menu blok dari pegangan, dengan Ubah menjadi Teks, Heading 1 sampai 5, daftar, kutipan dan kode",
  "tour.tableAlt": "Menu sel tabel dengan sisipkan baris dan kolom, baris header dan salin tabel sebagai gambar",
  "tour.drawAlt": "Editor gambar dengan lingkaran pena merah dan coretan stabilo kuning di atas foto",
  "tour.foldAlt": "Judul yang dilipat, panahnya menghadap ke samping",
  "tour.homeAlt": "Beranda, menampilkan folder sebagai kartu dengan pratinjau catatan",
  "tour.nightAlt": "Editor dengan tema Night",
  "facts.title": "Tidak ada yang keluar dari foldermu",
  "facts.account": "Tanpa akun",
  "facts.accountText": "Tanpa daftar, tanpa server yang menyimpan catatanmu.",
  "facts.folders": "Hanya foldermu",
  "facts.foldersText": "Hanya menyentuh folder yang kamu buka.",
  "facts.images": "Gambar di samping catatan",
  "facts.imagesText": "Gambar yang ditempel masuk ke assets/ dan ditautkan dengan path relatif.",
  "facts.native": "Kecil dan native",
  "facts.nativeText": "Rust dan Tauri, di web view sistemmu.",
  "download.title": "Unduh Marktools",
  "download.lede": "Gratis, di semua desktop.",
  "download.platform": "Platform",
  "download.file": "File",
  "download.get": "Unduh",
  "download.windows": "Windows 10 dan 11",
  "download.windowsFile": "Installer (.exe) atau .msi",
  "download.macArm": "macOS, Apple Silicon",
  "download.macIntel": "macOS, Intel",
  "download.linuxFile": "AppImage, .deb atau .rpm",
  "download.firstLaunch": "Pembukaan pertama bertanya sekali",
  "download.firstWin": "Windows: di “Windows protected your PC”, pilih More info, lalu Run anyway.",
  "download.firstMac": "macOS: buka Marktools sekali, lalu System Settings, Privacy & Security, Open Anyway.",
  "download.firstLinux": "Linux AppImage: jadikan file bisa dieksekusi, lalu jalankan.",
  "footer.by": "Marktools dibuat oleh savoreux.",
  "stats.version": "Versi terbaru",
  "stats.released": "Dirilis",
  "stats.downloads": "Diunduh, semua versi",
  "stats.stars": "Bintang di GitHub",
  "footer.source": "Kode sumber di GitHub",
  "footer.issue": "Laporkan masalah",
  "footer.photo": "Foto di tangkapan layar:",
  // set by script
  "os.windows": "Unduh untuk Windows",
  "os.mac": "Unduh untuk macOS",
  "os.linux": "Unduh untuk Linux",
  "current": "Sistemmu",
  "version": "Versi",
};
const EN_EXTRA = { "os.windows": "Download for Windows", "os.mac": "Download for macOS", "os.linux": "Download for Linux", "current": "Your system", "version": "Version" };

/* ---------- Language ---------- */
const original = new Map();
function remember(el, attr) {
  const key = `${attr}|${el.dataset.i18n ?? el.dataset[`i18n${attr[0].toUpperCase()}${attr.slice(1)}`]}`;
  if (!original.has(el)) original.set(el, {});
  const store = original.get(el);
  if (!(attr in store)) store[attr] = attr === "html" ? el.innerHTML : el.getAttribute(attr);
  return key;
}
let lang = "en";
const t = (key) => (lang === "id" ? ID[key] : EN_EXTRA[key]);

function applyLang(next) {
  lang = next === "id" ? "id" : "en";
  document.documentElement.lang = lang;
  document.querySelectorAll("[data-i18n]").forEach((el) => {
    remember(el, "html");
    const v = lang === "id" ? ID[el.dataset.i18n] : null;
    el.innerHTML = v ?? original.get(el).html;
  });
  for (const attr of ["alt", "title", "aria-label"]) {
    const data = attr === "aria-label" ? "i18nLabel" : `i18n${attr[0].toUpperCase()}${attr.slice(1)}`;
    document.querySelectorAll(`[data-${data.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)}]`).forEach((el) => {
      remember(el, attr);
      const v = lang === "id" ? ID[el.dataset[data]] : null;
      el.setAttribute(attr, v ?? original.get(el)[attr]);
    });
  }
  document.querySelectorAll("[data-lang]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.lang === lang)));
  try { localStorage.setItem(LANG_KEY, lang); } catch { /* storage blocked */ }
  syncDemoLang();
  osDownload();
  renderStats();
}

/** The demo app keeps its own preferences; match its language and reload it once. */
function syncDemoLang() {
  try {
    const prefs = JSON.parse(localStorage.getItem(APP_PREFS) || "{}");
    if ((prefs.lang ?? "en") === lang) return;
    localStorage.setItem(APP_PREFS, JSON.stringify({ ...prefs, lang }));
  } catch { return; }
  const frame = document.querySelector(".demo-live");
  if (frame) frame.src = frame.src;
}

document.querySelectorAll("[data-lang]").forEach((b) => b.addEventListener("click", () => applyLang(b.dataset.lang)));

/* ---------- Downloads ---------- */
function detectOs() {
  const p = (navigator.userAgentData?.platform || navigator.platform || navigator.userAgent).toLowerCase();
  if (/android|iphone|ipad|ipod/.test(navigator.userAgent.toLowerCase())) return null;
  if (p.includes("win")) return "windows";
  if (p.includes("mac")) return "mac";
  if (p.includes("linux")) return "linux";
  return null;
}
const os = detectOs();
const assets = {};

function osDownload() {
  const btn = document.querySelector("[data-os-download]");
  const label = btn?.querySelector("[data-os-label]");
  if (!btn || !label || !os) return;
  label.textContent = t(`os.${os}`);
  const href = os === "windows" ? assets.windows : os === "mac" ? (assets["mac-arm"] || assets["mac-intel"]) : assets.linux;
  btn.href = href || "#download";
  document.querySelectorAll(".platforms tr").forEach((row) => {
    const match = row.dataset.platform && row.dataset.platform.startsWith(os === "mac" ? "mac" : os);
    row.classList.toggle("is-current", !!match);
    row.querySelector("th")?.setAttribute("data-current", t("current"));
  });
}

async function loadRelease() {
  try {
    const release = await cachedJson(`https://api.github.com/repos/${REPO}/releases/latest`);
    const find = (re) => release.assets?.find((a) => re.test(a.name))?.browser_download_url;
    assets.windows = find(/x64-setup\.exe$/i) || find(/\.msi$/i);
    assets["mac-arm"] = find(/aarch64\.dmg$/i);
    assets["mac-intel"] = find(/x64\.dmg$/i);
    assets.linux = find(/\.AppImage$/i) || find(/\.deb$/i);
    document.querySelectorAll("[data-asset]").forEach((a) => { if (assets[a.dataset.asset]) a.href = assets[a.dataset.asset]; });
    stats.version = release.tag_name?.replace(/^v/, "");
    stats.released = release.published_at;
    osDownload();
    renderStats();
  } catch { /* offline or rate-limited: the links keep pointing at the releases page */ }
}

/* ---------- Live numbers from GitHub ---------- */
// Read from the GitHub API on each visit (cached for ten minutes), never typed in by hand.
const stats = {};
const locale = () => (lang === "id" ? "id-ID" : "en-GB");
function renderStats() {
  const box = document.querySelector("[data-stats]");
  if (!box || stats.version === undefined) return;
  const set = (key, text) => { const el = box.querySelector(`[data-stat="${key}"]`); if (el) el.textContent = text; };
  set("version", stats.version ?? "");
  if (stats.released) {
    const el = box.querySelector('[data-stat="released"]');
    el.dateTime = stats.released;
    el.textContent = new Intl.DateTimeFormat(locale(), { day: "numeric", month: "short", year: "numeric" }).format(new Date(stats.released));
  }
  const n = new Intl.NumberFormat(locale());
  box.querySelector('[data-stat="downloads"]').parentElement.hidden = stats.downloads === undefined;
  box.querySelector('[data-stat="stars"]').closest("div").hidden = stats.stars === undefined;
  if (stats.downloads !== undefined) set("downloads", n.format(stats.downloads));
  if (stats.stars !== undefined) set("stars", n.format(stats.stars));
  box.hidden = false;
}
async function cachedJson(url) {
  const key = `marktools.site.cache:${url}`;
  try {
    const hit = JSON.parse(sessionStorage.getItem(key) || "null");
    if (hit && Date.now() - hit.at < 10 * 60 * 1000) return hit.data;
  } catch { /* storage blocked */ }
  const res = await fetch(url, { headers: { Accept: "application/vnd.github+json" } });
  if (!res.ok) throw new Error(String(res.status));
  const data = await res.json();
  try { sessionStorage.setItem(key, JSON.stringify({ at: Date.now(), data })); } catch { /* storage blocked */ }
  return data;
}
async function loadStats() {
  try {
    const repo = await cachedJson(`https://api.github.com/repos/${REPO}`);
    stats.stars = repo.stargazers_count;
  } catch { /* leave the figure out rather than guess it */ }
  try {
    const releases = await cachedJson(`https://api.github.com/repos/${REPO}/releases?per_page=100`);
    // Only installers count: the .app.tar.gz bundles and signatures are fetched by tooling, not people.
    const installer = /.(exe|msi|dmg|AppImage|deb|rpm)$/i;
    stats.downloads = releases.filter((r) => !r.draft).reduce((sum, r) => sum + (r.assets || []).filter((a) => installer.test(a.name)).reduce((s, a) => s + (a.download_count || 0), 0), 0);
  } catch { /* leave the figure out rather than guess it */ }
  renderStats();
}

/* ---------- Tour tabs ---------- */
const tabs = [...document.querySelectorAll('[role="tab"]')];
function select(tab, focus) {
  tabs.forEach((t) => {
    const on = t === tab;
    t.setAttribute("aria-selected", String(on));
    t.tabIndex = on ? 0 : -1;
    document.getElementById(t.getAttribute("aria-controls")).hidden = !on;
  });
  if (focus) tab.focus();
  tab.scrollIntoView({ block: "nearest", inline: "nearest" });
}
tabs.forEach((tab, i) => {
  tab.addEventListener("click", () => select(tab, false));
  tab.addEventListener("keydown", (e) => {
    const step = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
    if (step) { e.preventDefault(); select(tabs[(i + step + tabs.length) % tabs.length], true); }
    if (e.key === "Home") { e.preventDefault(); select(tabs[0], true); }
    if (e.key === "End") { e.preventDefault(); select(tabs[tabs.length - 1], true); }
  });
});

/* ---------- Demo focus ---------- */
// Tab moves focus into the demo document, where this page cannot style it; ring the frame instead.
const demo = document.querySelector(".demo-live");
const markDemo = () => demo?.classList.toggle("has-focus", document.activeElement === demo);
window.addEventListener("blur", () => setTimeout(markDemo));
window.addEventListener("focus", markDemo);
document.addEventListener("focusin", markDemo);

/* ---------- Start ---------- */
let saved = null;
try { saved = localStorage.getItem(LANG_KEY); } catch { /* storage blocked */ }
applyLang(saved || "en");
loadRelease();
loadStats();
