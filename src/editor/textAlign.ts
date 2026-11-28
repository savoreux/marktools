/**
 * Left / centre / right alignment for paragraphs and headings.
 *
 * Markdown has no alignment syntax, so an aligned block is written as HTML with
 * the `align` attribute — `<p align="center">Hello <strong>world</strong></p>` —
 * which GitHub and most markdown viewers render centred. Left-aligned blocks
 * stay plain markdown. Reading the file back, the markdown parser hands such
 * HTML to the editor, which picks the alignment up from `align` (or `style`).
 */
import { getHTMLFromFragment, type JSONContent } from "@tiptap/core";
import { Fragment, type Schema } from "@tiptap/pm/model";
import Paragraph from "@tiptap/extension-paragraph";
import Heading from "@tiptap/extension-heading";
import TextAlign from "@tiptap/extension-text-align";
import { slashPluginKey } from "./slashCommand";

export const ALIGNMENTS = ["left", "center", "right"] as const;
export type Alignment = (typeof ALIGNMENTS)[number];

const isAlignment = (value: unknown): value is Alignment => ALIGNMENTS.includes(value as Alignment);

/** The block as HTML, with `align="…"` instead of an inline style. */
function alignedHtml(schema: Schema, node: JSONContent, align: Alignment): string {
  const html = getHTMLFromFragment(Fragment.from(schema.nodeFromJSON(node)), schema);
  return html.replace(/^<(\w+)([^>]*?)\s*style="text-align:\s*[a-z]+;?"/, `<$1$2 align="${align}"`);
}

/**
 * Schema of the editor that is serialising. renderMarkdown gets neither the editor nor its
 * live storage, and every Marktools editor is built from the same extensions, so one schema fits all.
 */
let activeSchema: Schema | null = null;

/** Centred or right-aligned blocks are serialised as HTML; everything else as usual. */
function alignAware<T extends typeof Paragraph | typeof Heading>(base: T) {
  return base.extend({
    onCreate() {
      activeSchema = this.editor.schema;
    },
    renderMarkdown(node, helpers, ctx) {
      const align = node.attrs?.textAlign;
      if (activeSchema && isAlignment(align) && align !== "left") return alignedHtml(activeSchema, node, align);
      return this.parent?.(node, helpers, ctx) ?? "";
    },
  });
}

export const AlignedParagraph = alignAware(Paragraph);
export const AlignedHeading = alignAware(Heading);

/** TextAlign that also understands the `align` attribute when reading HTML. */
export const Alignment = TextAlign.extend({
  addKeyboardShortcuts() {
    return {
      ...this.parent?.(),
      // Like a word processor: Enter at the end of a centred/right-aligned line keeps the alignment.
      // (ProseMirror would start a default, left-aligned paragraph.)
      Enter: ({ editor }) => {
        const { selection } = editor.state;
        const { $from, empty } = selection;
        const align = $from.parent.attrs.textAlign;
        if (!empty || !isAlignment(align) || align === "left" || $from.depth !== 1) return false;
        if ($from.parentOffset !== $from.parent.content.size) return false; // mid-line splits keep it anyway
        if ((slashPluginKey.getState(editor.state) as { active?: boolean } | undefined)?.active) return false;
        return editor.chain().splitBlock().updateAttributes("paragraph", { textAlign: align }).run();
      },
    };
  },

  addGlobalAttributes() {
    return [{
      types: this.options.types,
      attributes: {
        textAlign: {
          default: null,
          parseHTML: (element: HTMLElement) => {
            const value = element.getAttribute("align") ?? element.style.textAlign;
            return isAlignment(value) && value !== "left" ? value : null;
          },
          renderHTML: (attrs: Record<string, unknown>) =>
            isAlignment(attrs.textAlign) && attrs.textAlign !== "left" ? { style: `text-align: ${attrs.textAlign}` } : {},
        },
      },
    }];
  },
}).configure({ types: ["heading", "paragraph"], alignments: [...ALIGNMENTS] });
