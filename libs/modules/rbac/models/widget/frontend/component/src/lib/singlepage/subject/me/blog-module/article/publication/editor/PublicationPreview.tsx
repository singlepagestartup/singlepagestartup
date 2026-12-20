"use client";

import { useCallback, useId, useState } from "react";
import { LockKeyhole } from "lucide-react";
import { ArticleOverview } from "@sps/blog/models/article/frontend/component";
import {
  api as subjectApi,
  privateMediaPath,
} from "@sps/rbac/models/subject/sdk/client";
import type { IPublicationFile } from "@sps/rbac/models/subject/sdk/model";
import { PublicationSection } from "@sps/website-builder/models/widget/frontend/component";
import { publicationMaterialFileIds } from "@sps/website-builder/models/widget/sdk/model";
import { Tabs, TabsList, TabsTrigger, TipTap } from "@sps/shared-ui-shadcn";
import { FilePreview } from "@sps/ui-adapter";
import type { ISelectedFile } from "./Attachments";
import type {
  IArticleFields,
  ISectionDraft,
  TPublicationLocale,
} from "./Fields";

interface IDraftLibrary {
  language: string;
  saved: IPublicationFile[];
  selected: ISelectedFile[];
}
interface IPreviewProps extends IDraftLibrary {
  author: string;
  locale: TPublicationLocale;
  fields: IArticleFields;
  resolvePhotoSrc: (src: string) => string | undefined;
  widgets: ISectionDraft[];
  access: "public" | "private" | "paid";
}

export function DraftFile({
  language,
  id,
  saved,
  selected,
  inline = true,
}: IDraftLibrary & { id: string; inline?: boolean }) {
  const local = selected.find((entry) => entry.id === id)?.file;
  const stored = saved.find((entry) => entry.id === id);
  const download = useCallback(
    (signal?: AbortSignal, maxBytes?: number) =>
      subjectApi.privateMediaDownload({
        target: ["files", id],
        signal,
        maxBytes,
      }),
    [id],
  );
  const name = local?.name || stored?.name;
  if (!name) return null;
  const mimeType = local?.type || stored?.mimeType;
  const image = inline && mimeType?.startsWith("image/");
  return (
    <FilePreview
      language={language}
      name={name}
      mimeType={mimeType}
      localFile={local}
      streamSrc={stored ? privateMediaPath(["files", id]) : undefined}
      videoPlaybackOnly={Boolean(stored)}
      onDownload={stored ? download : undefined}
      layout={image ? "gallery" : "rail"}
      thumbnailClassName={
        image ? "aspect-[4/3] min-h-24 max-h-[60vh]" : undefined
      }
    />
  );
}

export function PublicationPreview({
  author,
  fields,
  resolvePhotoSrc,
  widgets,
  language,
  locale,
  saved,
  selected,
  access,
}: IPreviewProps) {
  const [audience, setAudience] = useState("reader");
  const articleId = useId();
  const ru = language === "ru";
  const gated = access !== "public";
  const sections = widgets.filter((widget) => !widget.removed);
  const inlineIds = new Set(
    sections.flatMap(({ material }) =>
      material ? [...publicationMaterialFileIds(material)] : [],
    ),
  );
  const media = Object.fromEntries(
    [...saved, ...selected].map(({ id }) => [
      id,
      <DraftFile
        key={id}
        id={id}
        language={language}
        selected={selected}
        saved={saved}
        inline={inlineIds.has(id)}
      />,
    ]),
  );
  const body = fields.description[locale];
  const summary = fields.subtitle[locale];
  return (
    <div className="min-w-0">
      {gated && (
        <Tabs
          value={audience}
          onValueChange={setAudience}
          className="mt-6 grid justify-center"
        >
          <TabsList
            aria-label={ru ? "Аудитория предпросмотра" : "Preview audience"}
          >
            <TabsTrigger value="reader">
              {ru ? "С доступом" : "With access"}
            </TabsTrigger>
            <TabsTrigger value="guest">{ru ? "Гость" : "Guest"}</TabsTrigger>
          </TabsList>
        </Tabs>
      )}
      <ArticleOverview
        preview
        articleId={articleId}
        variant="overview-default"
        language={locale}
        className="px-0 pt-0 lg:px-0 lg:pt-0"
        title={fields.title[locale] || (ru ? "Без заголовка" : "Untitled")}
        author={author && <span className="font-medium">{author}</span>}
        categories={null}
        media={null}
        subtitle={
          summary ? (
            <TipTap
              value={summary}
              className="text-lg leading-8 text-muted-foreground"
            />
          ) : undefined
        }
        body={
          body ? (
            <TipTap value={body} resolvePhotoSrc={resolvePhotoSrc} />
          ) : undefined
        }
        content={
          gated &&
          (audience === "guest" ? (
            <div className="flex items-center gap-3 border-t border-border pt-6 text-muted-foreground">
              <LockKeyhole aria-hidden className="size-4 shrink-0" />
              {access === "paid"
                ? ru
                  ? "Продолжение доступно после покупки."
                  : "Purchase access to continue reading."
                : ru
                  ? "Продолжение доступно только автору."
                  : "Only the author can read the continuation."}
            </div>
          ) : (
            <>
              {sections.map((section) => {
                const lang =
                  ([locale, "en", "ru"] as const).find(
                    (code) => section.description[code],
                  ) ??
                  ([locale, "en", "ru"] as const).find(
                    (code) => section.title[code],
                  ) ??
                  locale;
                return (
                  <PublicationSection
                    key={section.placementId ?? section.orderIndex}
                    language={locale}
                    title={section.title[lang]}
                    description={section.description[lang]}
                    material={section.material}
                    media={media}
                    preview
                  />
                );
              })}
              {Object.entries(media).map(([id, node]) =>
                inlineIds.has(id) ? null : node,
              )}
            </>
          ))
        }
      />
    </div>
  );
}
