import type { Editor, Range } from "@tiptap/core";
import type { ReactNode } from "react";
import {
  IconBullets, IconCodeBlock, IconDivider, IconNumbers, IconQuoteBlock, IconTable, IconText, IconTodo,
} from "../components/Icons";

export type SlashItem = {
  id: string;
  group: string;
  title: string;
  desc: string;
  /** The markdown the block turns into, shown as a hint. */
  md: string;
  keywords: string;
  icon: ReactNode;
  run: (editor: Editor, range: Range) => void;
};

const at = (editor: Editor, range: Range) => editor.chain().focus().deleteRange(range);

export const SLASH_ITEMS: SlashItem[] = [
  { id: "p", group: "Dasar", title: "Teks", desc: "Paragraf biasa", md: "", keywords: "text teks paragraf p",
    icon: <IconText />, run: (e, r) => at(e, r).setParagraph().run() },
  { id: "h1", group: "Dasar", title: "Heading 1", desc: "Judul bagian besar", md: "#", keywords: "h1 heading judul",
    icon: "H1", run: (e, r) => at(e, r).setNode("heading", { level: 1 }).run() },
  { id: "h2", group: "Dasar", title: "Heading 2", desc: "Subjudul", md: "##", keywords: "h2 heading subjudul",
    icon: "H2", run: (e, r) => at(e, r).setNode("heading", { level: 2 }).run() },
  { id: "h3", group: "Dasar", title: "Heading 3", desc: "Subjudul kecil", md: "###", keywords: "h3 heading subjudul",
    icon: "H3", run: (e, r) => at(e, r).setNode("heading", { level: 3 }).run() },
  { id: "ul", group: "Daftar", title: "Daftar poin", desc: "Daftar tanpa urutan", md: "-", keywords: "ul bullet list daftar poin",
    icon: <IconBullets />, run: (e, r) => at(e, r).toggleBulletList().run() },
  { id: "ol", group: "Daftar", title: "Daftar bernomor", desc: "Daftar berurutan", md: "1.", keywords: "ol number nomor list daftar",
    icon: <IconNumbers />, run: (e, r) => at(e, r).toggleOrderedList().run() },
  { id: "todo", group: "Daftar", title: "Daftar tugas", desc: "Lacak pekerjaan dengan checkbox", md: "[ ]", keywords: "todo task tugas checkbox ceklis",
    icon: <IconTodo />, run: (e, r) => at(e, r).toggleTaskList().run() },
  { id: "quote", group: "Blok", title: "Kutipan", desc: "Kutip tulisan orang lain", md: ">", keywords: "quote kutipan blockquote",
    icon: <IconQuoteBlock />, run: (e, r) => at(e, r).setParagraph().toggleBlockquote().run() },
  { id: "code", group: "Blok", title: "Blok kode", desc: "Kode dengan huruf monospace", md: "```", keywords: "code kode pre snippet",
    icon: <IconCodeBlock />, run: (e, r) => at(e, r).setCodeBlock().run() },
  { id: "table", group: "Blok", title: "Tabel", desc: "Tabel 3 kolom", md: "|", keywords: "table tabel",
    icon: <IconTable />, run: (e, r) => at(e, r).insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run() },
  { id: "hr", group: "Blok", title: "Pembatas", desc: "Garis pemisah antar bagian", md: "---", keywords: "hr divider pembatas garis",
    icon: <IconDivider />, run: (e, r) => at(e, r).setHorizontalRule().run() },
];

export function filterSlashItems(query: string): SlashItem[] {
  const q = query.toLowerCase().trim();
  return SLASH_ITEMS.filter((i) => !q || i.title.toLowerCase().includes(q) || i.keywords.includes(q));
}
