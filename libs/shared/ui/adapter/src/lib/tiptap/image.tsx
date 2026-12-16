"use client";

import { Node, type Editor } from "@tiptap/core";
import { Selection, TextSelection } from "@tiptap/pm/state";
import {
  NodeViewWrapper,
  ReactNodeViewRenderer,
  type NodeViewProps,
} from "@tiptap/react";
import { ImageOff, Trash2 } from "lucide-react";
import { createContext, useContext } from "react";
import { photoSource, type TResolvePhotoSrc } from "./photo-source";

interface IPhotoContext {
  language?: string;
  disabled?: boolean;
  resolvePhotoSrc?: TResolvePhotoSrc;
}

export const PhotoContext = createContext<IPhotoContext>({});

export const DocumentWithPhotos = Node.create({
  name: "doc",
  topNode: true,
  content: "(block | publicationPhoto)+",
});

export function insertPhotoAt(editor: Editor, position: number, src: string) {
  const { image, paragraph } = editor.schema.nodes;
  const photo = image.create({ src, alt: "" });
  const inserted = editor.commands.command(({ tr, commands }) => {
    if (
      !commands.insertContentAt(position, photo, { updateSelection: false })
    ) {
      return false;
    }

    let end: number | undefined;
    tr.doc.forEach((node, offset) => {
      if (node === photo) end = offset + node.nodeSize;
    });
    if (end === undefined) return false;

    const $end = tr.doc.resolve(end);
    const next = $end.nodeAfter;
    const afterPhoto = next && Selection.findFrom($end, 1, true);
    if (afterPhoto && afterPhoto.from < end + next.nodeSize) {
      tr.setSelection(afterPhoto);
    } else {
      tr.insert(end, paragraph.create());
      tr.setSelection(TextSelection.create(tr.doc, end + 1));
    }
    tr.scrollIntoView();
    return true;
  });
  if (inserted) editor.view.focus();
  return inserted;
}

function Photo({
  node,
  selected,
  updateAttributes,
  deleteNode,
}: NodeViewProps) {
  const { language, disabled, resolvePhotoSrc } = useContext(PhotoContext);
  const ru = language === "ru";
  const src = photoSource(node.attrs.src, resolvePhotoSrc);
  const alt = typeof node.attrs.alt === "string" ? node.attrs.alt : "";
  const altLabel = ru ? "Описание фото" : "Photo description";

  return (
    <NodeViewWrapper
      as="figure"
      contentEditable={false}
      data-selected={selected}
      className="not-prose my-5 min-w-0 overflow-hidden rounded-xl border border-border bg-background data-[selected=true]:ring-2 data-[selected=true]:ring-ring"
    >
      {src ? (
        <img
          src={src}
          alt={alt}
          draggable={false}
          className="mx-auto max-h-[60vh] w-full object-contain"
        />
      ) : (
        <div className="flex items-center justify-center gap-2 p-6 text-sm text-muted-foreground">
          <ImageOff className="size-4" aria-hidden="true" />
          {ru ? "Фото недоступно" : "Photo unavailable"}
        </div>
      )}
      {!disabled && (
        <figcaption className="flex min-w-0 items-center gap-2 border-t border-border px-3 py-1.5">
          <input
            type="text"
            maxLength={300}
            aria-label={altLabel}
            placeholder={altLabel}
            value={alt}
            className="h-10 min-w-0 flex-1 rounded-md bg-transparent px-2 text-sm text-foreground placeholder:text-muted-foreground focus-visible:outline-2 focus-visible:outline-ring"
            onChange={(event) =>
              updateAttributes({
                alt: event.currentTarget.value.replace(
                  /[\u0000-\u001f\u007f]/g,
                  "",
                ),
              })
            }
            onKeyDown={(event) => {
              if (event.key === "Enter") event.preventDefault();
            }}
          />
          <button
            type="button"
            aria-label={ru ? "Удалить фото" : "Remove photo"}
            className="grid size-10 shrink-0 place-items-center rounded-lg text-muted-foreground hover:bg-destructive/10 hover:text-destructive focus-visible:outline-2 focus-visible:outline-ring"
            onClick={deleteNode}
          >
            <Trash2 className="size-4" aria-hidden="true" />
          </button>
        </figcaption>
      )}
    </NodeViewWrapper>
  );
}

export const Image = Node.create({
  name: "image",
  group: "publicationPhoto",
  atom: true,
  selectable: true,

  addAttributes() {
    return { src: { default: null }, alt: { default: "" } };
  },

  // The document JSON retains images. Pasted HTML does not create photo nodes.
  renderHTML({ node }) {
    const src = photoSource(node.attrs.src);
    return src
      ? ["img", { src, alt: node.attrs.alt }]
      : ["span", { "data-photo-placeholder": "" }];
  },

  addNodeView() {
    return ReactNodeViewRenderer(Photo);
  },
});
