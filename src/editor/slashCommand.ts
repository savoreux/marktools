import { Extension } from "@tiptap/core";
import { PluginKey } from "@tiptap/pm/state";
import { ReactRenderer } from "@tiptap/react";
import Suggestion from "@tiptap/suggestion";
import { filterSlashItems, type SlashItem } from "./slashItems";
import { SlashMenu, type SlashMenuHandle, type SlashMenuProps } from "./SlashMenu";

/** Lets other extensions tell whether the slash menu is open. */
export const slashPluginKey = new PluginKey("slashCommand");

/** Opens the block menu when the user types "/" (not inside code blocks or tables). */
export const SlashCommand = Extension.create({
  name: "slashCommand",

  addProseMirrorPlugins() {
    return [
      Suggestion<SlashItem, SlashItem>({
        editor: this.editor,
        char: "/",
        pluginKey: slashPluginKey,
        allow: ({ state, range }) => {
          const $from = state.doc.resolve(range.from);
          for (let d = $from.depth; d > 0; d--) {
            const name = $from.node(d).type.name;
            if (name === "codeBlock" || name === "table") return false;
          }
          return true;
        },
        items: ({ query }) => filterSlashItems(query),
        command: ({ editor, range, props }) => props.run(editor, range),
        render: () => {
          let renderer: ReactRenderer<SlashMenuHandle, SlashMenuProps> | null = null;

          const place = (props: SlashMenuProps) => {
            const el = renderer?.element as HTMLElement | undefined;
            const rect = props.clientRect?.();
            if (!el || !rect) return;
            el.style.position = "fixed";
            el.style.zIndex = "50";
            requestAnimationFrame(() => {
              const w = el.offsetWidth, h = el.offsetHeight;
              const x = Math.min(Math.max(8, rect.left - 6), window.innerWidth - w - 8);
              let y = rect.bottom + 8;
              if (y + h > window.innerHeight - 8) y = Math.max(8, rect.top - h - 8);
              el.style.left = `${x}px`;
              el.style.top = `${y}px`;
              el.style.visibility = "visible";
            });
          };
          const close = () => {
            renderer?.element.remove();
            renderer?.destroy();
            renderer = null;
          };

          return {
            onStart: (props) => {
              renderer = new ReactRenderer(SlashMenu, { props, editor: props.editor });
              (renderer.element as HTMLElement).style.visibility = "hidden";
              document.body.appendChild(renderer.element);
              place(props);
            },
            onUpdate: (props) => {
              if (!renderer) return;
              renderer.updateProps(props);
              place(props);
            },
            onKeyDown: (props) => {
              if (props.event.key === "Escape") {
                if (!renderer) return false;
                close();
                return true;
              }
              return renderer?.ref?.onKeyDown(props) ?? false;
            },
            onExit: close,
          };
        },
      }),
    ];
  },
});
