"use client";

import { publicationPhotoAccept } from "@sps/shared-utils";
import { type ReactNode, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  ImagePlus,
  Trash2,
  X,
} from "lucide-react";
import { mediaSource, type TResolvePhotoSrc } from "./photo-source";

interface ICarouselProps {
  language?: string;
  photos: string[];
  renderPhoto?: (photo: string, label: string) => ReactNode;
  resolvePhotoSrc?: TResolvePhotoSrc;
  edit?: {
    insert: (files: File[]) => string[] | undefined;
    update: (photos: string[]) => void;
    remove: () => void;
  };
}

export function Carousel({
  photos,
  renderPhoto,
  language,
  resolvePhotoSrc,
  edit,
}: ICarouselProps) {
  const ru = language === "ru";
  const [selected, select] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  if (!Array.isArray(photos) || !photos.length) return null;
  const index = Math.min(selected, photos.length - 1);
  const src = mediaSource(photos[index], "image", resolvePhotoSrc);
  const control =
    "grid size-10 shrink-0 place-items-center rounded-lg focus-visible:outline-2 focus-visible:outline-ring disabled:opacity-30";
  const button = control + " hover:bg-muted";
  const removeButton = control + " text-destructive hover:bg-destructive/10";
  const arrow =
    "absolute top-1/2 grid size-10 -translate-y-1/2 place-items-center rounded-full bg-background/95 text-foreground shadow-sm hover:bg-background focus-visible:outline-2 focus-visible:outline-ring";
  const label = ru ? "Карусель фото" : "Photo carousel";
  const current = ru
    ? `Слайд ${index + 1} из ${photos.length}`
    : `Slide ${index + 1} of ${photos.length}`;
  function move(to: number) {
    const next = photos.slice();
    [next[index], next[to]] = [next[to], next[index]];
    edit?.update(next);
    select(to);
  }
  return (
    <section aria-label={label} className="not-prose my-5 min-w-0">
      <div className="relative flex aspect-[16/10] w-full items-center justify-center overflow-hidden rounded-xl bg-muted">
        {renderPhoto
          ? renderPhoto(photos[index], current)
          : src && (
              <img
                src={src}
                draggable={false}
                alt={current}
                className="size-full object-contain"
              />
            )}
        {photos.length > 1 && (
          <>
            <button
              type="button"
              className={arrow + " left-3"}
              aria-label={ru ? "Предыдущий слайд" : "Previous slide"}
              onClick={() =>
                select((index + photos.length - 1) % photos.length)
              }
            >
              <ChevronLeft className="size-5" />
            </button>
            <button
              type="button"
              className={arrow + " right-3"}
              aria-label={ru ? "Следующий слайд" : "Next slide"}
              onClick={() => select((index + 1) % photos.length)}
            >
              <ChevronRight className="size-5" />
            </button>
          </>
        )}
        <span
          aria-live="polite"
          aria-label={current}
          className="absolute bottom-3 rounded-full bg-black/65 px-3 py-1 text-xs tabular-nums text-white"
        >
          {index + 1} / {photos.length}
        </span>
      </div>
      {edit && (
        <div className="mt-2 flex flex-wrap items-center gap-1 text-sm">
          <input
            ref={input}
            hidden
            type="file"
            multiple
            accept={publicationPhotoAccept}
            aria-label={ru ? "Выбрать ещё фото" : "Choose more photos"}
            onChange={(event) => {
              const files = Array.from(event.currentTarget.files ?? []);
              event.currentTarget.value = "";
              if (!files.length) return;
              const added = edit.insert(files);
              if (added?.length) {
                edit.update([...photos, ...added]);
                select(photos.length);
              }
            }}
          />
          <button
            type="button"
            className="inline-flex min-h-10 items-center gap-2 rounded-lg px-2 hover:bg-muted"
            onClick={() => input.current?.click()}
          >
            <ImagePlus className="size-4" />
            {ru ? "Добавить фото" : "Add photos"}
          </button>
          <button
            type="button"
            className={button + " ms-auto"}
            aria-label={ru ? "Переместить слайд влево" : "Move slide left"}
            disabled={index === 0}
            onClick={() => move(index - 1)}
          >
            <ArrowLeft className="size-4" />
          </button>
          <button
            type="button"
            className={button}
            aria-label={ru ? "Переместить слайд вправо" : "Move slide right"}
            disabled={index === photos.length - 1}
            onClick={() => move(index + 1)}
          >
            <ArrowRight className="size-4" />
          </button>
          {photos.length > 1 && (
            <button
              type="button"
              className={removeButton}
              aria-label={ru ? "Убрать слайд" : "Remove slide"}
              onClick={() => {
                edit.update(photos.filter((_, i) => i !== index));
                select(Math.min(index, photos.length - 2));
              }}
            >
              <X className="size-4" />
            </button>
          )}
          <button
            type="button"
            className={removeButton}
            aria-label={ru ? "Удалить карусель" : "Remove carousel"}
            onClick={edit.remove}
          >
            <Trash2 className="size-4" />
          </button>
        </div>
      )}
    </section>
  );
}
