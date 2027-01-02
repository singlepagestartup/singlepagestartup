"use client";

import { useState } from "react";
import { ArrowLeft, ArrowRight, ArrowUpRight } from "lucide-react";
import { PhotoCarousel } from "@sps/shared-ui-shadcn/tiptap";
import { Button } from "@sps/shared-ui-shadcn/button";
import { cn } from "@sps/shared-frontend-client-utils/cn";
import {
  isPublicationGallery,
  type IPublicationMaterialItem,
} from "@sps/website-builder/models/widget/sdk/model";
import type { IMaterialViewProps } from "./interface";

export function MaterialView({
  material,
  subtitle,
  language,
  media,
  preview,
}: IMaterialViewProps) {
  const [index, setIndex] = useState(0);
  const { kind, items } = material;
  const ru = language === "ru";
  const active = Math.min(index, items.length - 1);
  if (!items.length) return null;
  const text = (value: IPublicationMaterialItem["title"]) =>
    value?.[ru ? "ru" : "en"] || value?.en || value?.ru;
  function file(id?: string) {
    if (!id) return null;
    if (media && Object.hasOwn(media, id)) return media[id];
    return (
      <span className="text-sm text-muted-foreground">
        {ru ? "Файл недоступен" : "File unavailable"}
      </span>
    );
  }
  function link(
    item: IPublicationMaterialItem,
    label: string,
    primary: boolean,
  ) {
    const classes = cn(
      "inline-flex min-h-11 max-w-full items-center gap-2 rounded-xl text-sm font-medium focus-visible:outline-2 focus-visible:outline-offset-4",
      primary
        ? "bg-primary px-4 py-2 text-primary-foreground hover:bg-primary/85"
        : "underline underline-offset-4",
    );
    const content = (
      <>
        <span>{label}</span>
        <ArrowUpRight aria-hidden className="size-4 shrink-0" />
      </>
    );
    if (
      preview ||
      !item.url ||
      !/^(https?:\/\/|mailto:|tel:|\/(?!\/)|#)/i.test(item.url)
    ) {
      return <span className={classes}>{content}</span>;
    }
    return (
      <a
        className={classes}
        href={item.url}
        target="_blank"
        rel="noopener noreferrer nofollow"
      >
        {content}
      </a>
    );
  }
  function buttons(links: IPublicationMaterialItem[]) {
    return (
      <div className="flex flex-wrap items-start gap-3">
        {links.map((button, i) => (
          <div
            key={button.relationId ?? i}
            className="grid min-w-0 max-w-full gap-2"
          >
            {file(button.fileStorageModuleFileId)}
            {link(
              button,
              text(button.title) || (ru ? "Перейти" : "Open"),
              true,
            )}
          </div>
        ))}
      </div>
    );
  }
  function card(item: IPublicationMaterialItem) {
    const title = text(item.title);
    const description = text(item.description);
    return (
      <div className="flex min-w-0 flex-col gap-3 p-5 @lg:p-7">
        {file(item.fileStorageModuleFileId)}
        {title && (
          <h3 className="text-xl font-semibold leading-tight tracking-tight">
            {title}
          </h3>
        )}
        {description && (
          <p className="whitespace-pre-line leading-7">{description}</p>
        )}
        {item.url && link(item, ru ? "Подробнее" : "Learn more", false)}
        {item.buttons?.length ? buttons(item.buttons) : null}
      </div>
    );
  }

  if (kind === "media") {
    return (
      <div className="grid min-w-0 gap-5">
        {items.map((item, position) => {
          const caption =
            text(item.description) || (position === 0 ? subtitle : undefined);
          const content = file(item.fileStorageModuleFileId);
          if (!content) {
            return null;
          }
          return (
            <figure
              key={item.relationId ?? item.fileStorageModuleFileId}
              {...(item.relationId && {
                "data-module": "website-builder",
                "data-relation": "widgets-to-file-storage-module-files",
                "data-id": item.relationId,
                "data-variant": "publication-private",
              })}
              className="min-w-0 space-y-2"
            >
              {content}
              {caption && (
                <figcaption className="text-sm leading-5 text-muted-foreground">
                  {caption}
                </figcaption>
              )}
            </figure>
          );
        })}
      </div>
    );
  }
  if (kind === "buttons") return buttons(items);
  if (kind === "logotype") {
    const item = items[0];
    const label = text(item.title);
    return (
      <div className="flex flex-wrap items-center gap-4">
        {item.fileStorageModuleFileId && (
          <div className="max-w-40">{file(item.fileStorageModuleFileId)}</div>
        )}
        {item.url ? (
          link(item, label || (ru ? "Перейти" : "Open"), false)
        ) : (
          <strong>{label}</strong>
        )}
      </div>
    );
  }
  if (kind === "features")
    return (
      <div
        className={cn(
          "grid min-w-0 gap-4",
          items.length > 1 && "@lg:grid-cols-2",
        )}
      >
        {items.map((item, i) => (
          <div
            key={item.relationId ?? i}
            className="min-w-0 overflow-hidden rounded-2xl border border-border bg-card"
          >
            {card(item)}
          </div>
        ))}
      </div>
    );
  if (isPublicationGallery(material)) {
    return (
      <PhotoCarousel
        language={language}
        photos={items.flatMap(({ fileStorageModuleFileId }) =>
          fileStorageModuleFileId ? [fileStorageModuleFileId] : [],
        )}
        renderPhoto={(id, label) => (
          <div
            className="size-full [&_img]:size-full [&_img]:object-contain [&_button]:size-full"
            role="group"
            aria-label={label}
          >
            {file(id)}
          </div>
        )}
      />
    );
  }
  const previous = ru ? "Предыдущий слайд" : "Previous slide";
  const next = ru ? "Следующий слайд" : "Next slide";
  return (
    <section
      aria-label={ru ? "Слайды" : "Slides"}
      className="min-w-0 overflow-hidden rounded-2xl border border-border bg-card"
    >
      <div
        aria-live="polite"
        aria-atomic="true"
        key={items[active].relationId ?? active}
      >
        {card(items[active])}
      </div>
      {items.length > 1 && (
        <div className="flex items-center justify-between gap-4 border-t border-border px-5 py-3 @lg:px-7">
          <span className="text-sm tabular-nums text-muted-foreground">
            {active + 1} / {items.length}
          </span>
          <div className="flex gap-2">
            <Button
              type="button"
              className="size-11 rounded-full"
              variant="outline"
              aria-label={previous}
              disabled={!active}
              onClick={() => setIndex(active - 1)}
            >
              <ArrowLeft aria-hidden className="size-4" />
            </Button>
            <Button
              type="button"
              className="size-11 rounded-full"
              variant="outline"
              aria-label={next}
              disabled={active === items.length - 1}
              onClick={() => setIndex(active + 1)}
            >
              <ArrowRight aria-hidden className="size-4" />
            </Button>
          </div>
        </div>
      )}
    </section>
  );
}
