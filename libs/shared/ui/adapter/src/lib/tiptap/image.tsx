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
import { Carousel } from "./carousel";
import { mediaSource, type TResolvePhotoSrc } from "./photo-source";

interface IPhotoContext {
  language?: string;
  disabled?: boolean;
  onInsertSlides?: (files: File[]) => string[] | undefined;
  resolvePhotoSrc?: TResolvePhotoSrc;
}

export const PhotoContext = createContext<IPhotoContext>({});

export const DocumentWithMedia = Node.create({
  name: "doc",
  topNode: true,
  content: "(block | publicationMedia)+",
});

export function insertMediaAt(
  editor: Editor,
  position: number,
  src: string | string[],
  kind: "image" | "video" | "slider",
) {
  const { paragraph } = editor.schema.nodes;
  const media = editor.schema.nodes[kind].create(
    kind === "slider" ? { photos: src } : { src },
  );
  const inserted = editor.commands.command(({ tr, commands }) => {
    if (
      !commands.insertContentAt(position, media, { updateSelection: false })
    ) {
      return false;
    }

    let end: number | undefined;
    tr.doc.forEach((node, offset) => {
      if (node === media) end = offset + node.nodeSize;
    });
    if (end === undefined) return false;

    const $end = tr.doc.resolve(end);
    const next = $end.nodeAfter;
    const afterMedia = next && Selection.findFrom($end, 1, true);
    if (afterMedia && afterMedia.from < end + next.nodeSize) {
      tr.setSelection(afterMedia);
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

function Media({
  node,
  selected,
  updateAttributes,
  deleteNode,
}: NodeViewProps) {
  const { language, disabled, resolvePhotoSrc } = useContext(PhotoContext);
  const ru = language === "ru";
  const video = node.type.name === "video";
  const src = mediaSource(
    node.attrs.src,
    video ? "video" : "image",
    resolvePhotoSrc,
  );
  const alt = typeof node.attrs.alt === "string" ? node.attrs.alt : "";
  const altLabel = ru ? "Описание фото" : "Photo description";

  return (
    <NodeViewWrapper
      as="figure"
      contentEditable={false}
      data-selected={selected}
      className="not-prose my-5 min-w-0 overflow-hidden rounded-xl data-[selected=true]:ring-2 data-[selected=true]:ring-ring"
    >
      {src && video ? (
        <video
          src={src}
          controls
          playsInline
          preload="metadata"
          className="mx-auto max-h-[60vh] w-full rounded-xl object-contain"
        />
      ) : src ? (
        <img
          src={src}
          alt={alt}
          draggable={false}
          className="mx-auto max-h-[60vh] w-full object-contain"
        />
      ) : (
        <div className="flex items-center justify-center gap-2 p-6 text-sm text-muted-foreground">
          <ImageOff className="size-4" aria-hidden="true" />
          {video
            ? ru
              ? "Видео недоступно"
              : "Video unavailable"
            : ru
              ? "Фото недоступно"
              : "Photo unavailable"}
        </div>
      )}
      {!disabled && (
        <figcaption className="flex min-w-0 items-center justify-end gap-2 py-1.5">
          {!video && (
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
          )}
          <button
            type="button"
            aria-label={
              video
                ? ru
                  ? "Удалить видео"
                  : "Remove video"
                : ru
                  ? "Удалить фото"
                  : "Remove photo"
            }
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
  group: "publicationMedia",
  atom: true,
  selectable: true,

  addAttributes() {
    return { src: { default: null }, alt: { default: "" } };
  },

  // The document JSON retains images. Pasted HTML does not create photo nodes.
  renderHTML({ node }) {
    const src = mediaSource(node.attrs.src, "image");
    return src
      ? ["img", { src, alt: node.attrs.alt }]
      : ["span", { "data-photo-placeholder": "" }];
  },

  addNodeView() {
    return ReactNodeViewRenderer(Media);
  },
});

export const Video = Image.extend({
  name: "video",
  addAttributes() {
    return { src: { default: null } };
  },
  renderHTML({ node }) {
    const src = mediaSource(node.attrs.src, "video");
    return src
      ? ["video", { src, controls: "", playsinline: "", preload: "metadata" }]
      : ["span", { "data-video-placeholder": "" }];
  },
});

function SliderView({ node, updateAttributes, deleteNode }: NodeViewProps) {
  const { language, disabled, resolvePhotoSrc, onInsertSlides } =
    useContext(PhotoContext);
  return (
    <NodeViewWrapper contentEditable={false}>
      <Carousel
        language={language}
        resolvePhotoSrc={resolvePhotoSrc}
        photos={node.attrs.photos}
        edit={
          !disabled && onInsertSlides
            ? {
                insert: onInsertSlides,
                update: (photos) => updateAttributes({ photos }),
                remove: deleteNode,
              }
            : undefined
        }
      />
    </NodeViewWrapper>
  );
}

export const Slider = Node.create({
  name: "slider",
  group: "publicationMedia",
  atom: true,
  selectable: true,
  addAttributes() {
    return {
      id: { default: null },
      photos: { default: [] },
      orderIndex: { default: undefined },
    };
  },
  renderHTML() {
    return ["div", { "data-slider-placeholder": "" }];
  },
  addNodeView() {
    return ReactNodeViewRenderer(SliderView);
  },
});
