/** Sample notes used when the UI runs in a plain browser instead of the desktop app. */
export const DEMO_ROOT = "Contoh";

const welcome = [
  "# Selamat datang di Marktools",
  "",
  "Editor markdown yang tenang: tanpa toolbar penuh ikon, tanpa popup yang memotong konsentrasi. Semua perintah ada di ujung jari Anda.",
  "",
  "## Coba sekarang",
  "",
  "- [x] Buka dokumen ini",
  "- [ ] Klik baris kosong di bawah, lalu ketik `/` untuk membuka menu perintah",
  "- [ ] Ketik `##` lalu spasi di awal baris untuk langsung membuat heading",
  "- [ ] Blok beberapa kata untuk memunculkan menu format",
  "- [ ] Tekan `Ctrl` + `K` untuk mencari dokumen atau menjalankan perintah",
  "",
  "## Shortcut markdown",
  "",
  "| Ketik di awal baris | Hasilnya |",
  "| --- | --- |",
  "| `#` + spasi | Heading 1 |",
  "| `-` + spasi | Daftar poin |",
  "| `[ ]` + spasi | Daftar tugas |",
  "| `>` + spasi | Kutipan |",
  "",
  "> Tulisan yang baik lahir dari layar yang tenang.",
  "",
  "### File tetap milik Anda",
  "",
  "Semua yang Anda tulis disimpan sebagai file **.md** biasa di folder Anda sendiri. Pilih *Sumber* di kanan atas untuk melihat markdown mentahnya.",
  "",
  "```",
  "npm install",
  "npm run tauri dev",
  "```",
  "",
].join("\n");

const plan = [
  "# Rencana rilis v0.1",
  "",
  "Target: versi pertama yang cukup nyaman dipakai menulis setiap hari.",
  "",
  "- [x] Buka folder dan tampilkan file tree",
  "- [x] Slash menu untuk heading, daftar, kutipan, dan kode",
  "- [ ] Drag handle untuk memindahkan blok",
  "- [ ] Test round-trip markdown untuk semua jenis blok",
  "",
].join("\n");

const journal = [
  "# Sabtu, 14 November 2026",
  "",
  "Mulai membangun Marktools dengan Tauri 2. Fokusnya satu: layar yang membuat orang betah menulis lama.",
  "",
].join("\n");

export const DEMO_FILES: Record<string, string> = {
  [`${DEMO_ROOT}/Selamat datang.md`]: welcome,
  [`${DEMO_ROOT}/Rencana rilis v0.1.md`]: plan,
  [`${DEMO_ROOT}/Jurnal/2026-11-14.md`]: journal,
};
