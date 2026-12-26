"use client";

import { readRichTextContent } from "@sps/shared-frontend-client-utils/rich-text";
import { useState } from "react";
import { Component as BlogModuleArticle } from "@sps/blog/models/article/frontend/component";
import type { IPublicationFile } from "@sps/rbac/models/subject/sdk/model";
import { Component as WebsiteBuilderModuleWidget } from "@sps/website-builder/models/widget/frontend/component";
import { publicationMaterialFileIds } from "@sps/website-builder/models/widget/sdk/model";
import { Tabs, TabsList, TabsTrigger } from "@sps/shared-ui-shadcn";
import type { ISelectedFile } from "./DraftFile";
import type {
  IArticleFields,
  ISectionDraft,
  TPublicationLocale,
} from "./Fields";
import { DraftFile } from "./DraftFile";

interface IPreviewProps {
  author: string;
  locale: TPublicationLocale;
  fields: IArticleFields;
  resolvePhotoSrc: (src: string) => string | undefined;
  widgets: ISectionDraft[];
  access: "public" | "private" | "paid";
  language: string;
  saved: IPublicationFile[];
  selected: ISelectedFile[];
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
  const ru = language === "ru";
  const gated = access !== "public";
  const granted = audience === "reader";
  const sections =
    gated && granted ? widgets.filter((widget) => !widget.removed) : [];
  const inlineIds = new Set(
    sections.flatMap(({ material }) =>
      material ? [...publicationMaterialFileIds(material)] : [],
    ),
  );
  const files = gated && granted ? [...saved, ...selected] : [];
  const media = Object.fromEntries(
    files.map(({ id }) => [
      id,
      <DraftFile
        key={id}
        id={id}
        language={locale}
        selected={selected}
        saved={saved}
        inline={inlineIds.has(id)}
        downloadOnly={
          files.find((entry) => entry.id === id)?.purpose === "download"
        }
      />,
    ]),
  );
  const document = readRichTextContent(fields.description[locale] ?? "");
  const nodes = Array.isArray(document) ? document : (document?.content ?? []);
  const placed = new Set(
    nodes.flatMap(({ type, attrs }) =>
      type === "protectedBlock" ? [attrs?.orderIndex] : [],
    ),
  );
  const downloads = Object.fromEntries(
    nodes.flatMap(({ type, attrs }) => {
      if (type !== "download" || !attrs?.src) return [];
      return [
        [
          attrs.src,
          <DraftFile
            key={attrs.src}
            id={attrs.src.replace(/^draft:/, "")}
            language={locale}
            saved={[]}
            selected={selected}
            name={attrs.name}
            downloadOnly
          />,
        ],
      ];
    }),
  );
  function renderSection(section: ISectionDraft) {
    if (!granted)
      return (
        <BlogModuleArticle
          key={section.draftId}
          language={locale}
          isServer={false}
          variant="private-content-default"
          access="guest"
        />
      );
    return (
      <WebsiteBuilderModuleWidget
        key={section.draftId}
        language={locale}
        isServer={false}
        variant="content-protected-rich"
        dataSource="draft"
        draft={{
          title: section.title,
          description: section.description,
          material: section.material,
        }}
        media={media}
      />
    );
  }
  const slots = Object.fromEntries(
    widgets.map((widget) => [widget.orderIndex, renderSection(widget)]),
  );
  const content = gated && (
    <div className="min-w-0 space-y-8 empty:hidden" data-article-reader="">
      {widgets
        .filter((section) => !placed.has(section.orderIndex))
        .map(renderSection)}
      {files.map(({ id, purpose }) =>
        inlineIds.has(id) || purpose === "material" || purpose === "download"
          ? null
          : media[id],
      )}
    </div>
  );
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
      <BlogModuleArticle
        variant="overview-default"
        isServer={false}
        dataSource="draft"
        draft={fields}
        language={locale}
        className="px-0 pt-0 lg:px-0 lg:pt-0"
        author={author && <span className="font-medium">{author}</span>}
        resolvePhotoSrc={resolvePhotoSrc}
        articleWidgets={content}
        protectedBlocks={slots}
        downloads={downloads}
      />
    </div>
  );
}
