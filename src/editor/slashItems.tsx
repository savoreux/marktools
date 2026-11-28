import type { Editor, Range } from "@tiptap/core";
import type { ReactNode } from "react";
import {
  IconBullets, IconCodeBlock, IconDivider, IconNumbers, IconQuoteBlock, IconTable, IconText, IconTodo,
} from "../components/Icons";
import { t, type MsgKey } from "../lib/i18n";
import { MATH_EVENT, type MathKind } from "./MathDialog";
import { LINK_EVENT } from "./LinkDialog";
import { IconLink } from "../components/Icons";

const askMath = (kind: MathKind) => window.dispatchEvent(new CustomEvent<MathKind>(MATH_EVENT, { detail: kind }));

export type SlashItem = {
  id: string;
  group: MsgKey;
  /** Translation key for the title; the description uses `${key}.d`. */
  key: MsgKey;
  /** The markdown the block turns into, shown as a hint. */
  md: string;
  /** Extra search words in both languages. */
  keywords: string;
  icon: ReactNode;
  run: (editor: Editor, range: Range) => void;
};

const at = (editor: Editor, range: Range) => editor.chain().focus().deleteRange(range);

export const SLASH_ITEMS: SlashItem[] = [
  { id: "p", group: "slash.g.basic", key: "slash.p", md: "", keywords: "text paragraph teks paragraf p",
    icon: <IconText />, run: (e, r) => at(e, r).setParagraph().run() },
  { id: "h1", group: "slash.g.basic", key: "slash.h1", md: "#", keywords: "h1 heading title judul",
    icon: "H1", run: (e, r) => at(e, r).setNode("heading", { level: 1 }).run() },
  { id: "h2", group: "slash.g.basic", key: "slash.h2", md: "##", keywords: "h2 heading subheading subjudul",
    icon: "H2", run: (e, r) => at(e, r).setNode("heading", { level: 2 }).run() },
  { id: "h3", group: "slash.g.basic", key: "slash.h3", md: "###", keywords: "h3 heading subheading subjudul",
    icon: "H3", run: (e, r) => at(e, r).setNode("heading", { level: 3 }).run() },
  { id: "ul", group: "slash.g.lists", key: "slash.ul", md: "-", keywords: "ul bullet list daftar poin",
    icon: <IconBullets />, run: (e, r) => at(e, r).toggleBulletList().run() },
  { id: "ol", group: "slash.g.lists", key: "slash.ol", md: "1.", keywords: "ol numbered ordered list daftar nomor",
    icon: <IconNumbers />, run: (e, r) => at(e, r).toggleOrderedList().run() },
  { id: "todo", group: "slash.g.lists", key: "slash.todo", md: "[ ]", keywords: "todo task checkbox checklist tugas",
    icon: <IconTodo />, run: (e, r) => at(e, r).toggleTaskList().run() },
  { id: "quote", group: "slash.g.blocks", key: "slash.quote", md: ">", keywords: "quote blockquote kutipan",
    icon: <IconQuoteBlock />, run: (e, r) => at(e, r).setParagraph().toggleBlockquote().run() },
  { id: "code", group: "slash.g.blocks", key: "slash.code", md: "```", keywords: "code pre snippet kode",
    icon: <IconCodeBlock />, run: (e, r) => at(e, r).setCodeBlock().run() },
  { id: "table", group: "slash.g.blocks", key: "slash.table", md: "|", keywords: "table grid tabel",
    icon: <IconTable />, run: (e, r) => at(e, r).insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run() },
  { id: "hr", group: "slash.g.blocks", key: "slash.hr", md: "---", keywords: "hr divider rule line pembatas garis",
    icon: <IconDivider />, run: (e, r) => at(e, r).setHorizontalRule().run() },
  { id: "link", group: "slash.g.insert", key: "slash.link", md: "[ ]( )", keywords: "link url hyperlink web file tautan tautkan",
    icon: <IconLink />, run: (e, r) => { at(e, r).run(); window.dispatchEvent(new Event(LINK_EVENT)); } },
  { id: "math", group: "slash.g.math", key: "slash.math", md: "$$", keywords: "math latex katex formula equation rumus persamaan",
    icon: "∑", run: (e, r) => { at(e, r).run(); askMath("block"); } },
  { id: "imath", group: "slash.g.math", key: "slash.imath", md: "$", keywords: "inline math latex katex formula rumus",
    icon: "x²", run: (e, r) => { at(e, r).run(); askMath("inline"); } },
];

export const slashTitle = (item: SlashItem) => t(item.key);
export const slashDesc = (item: SlashItem) => t(`${item.key}.d` as MsgKey);

export function filterSlashItems(query: string): SlashItem[] {
  const q = query.toLowerCase().trim();
  return SLASH_ITEMS.filter((i) => !q || slashTitle(i).toLowerCase().includes(q) || i.keywords.includes(q));
}
