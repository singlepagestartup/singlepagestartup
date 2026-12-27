import type { IComponentPropsExtended } from "./interface";
import { cn } from "@sps/shared-frontend-client-utils";
import { Component as ArticlesToWebsiteBuilderModuleWidgets } from "@sps/blog/relations/articles-to-website-builder-module-widgets/frontend/component";
import { Component as ArticlesToFileStorageModuleFiles } from "@sps/blog/relations/articles-to-file-storage-module-files/frontend/component";
import { publicationSliderPlacementVariant } from "@sps/blog/relations/articles-to-website-builder-module-widgets/sdk/model";
import { TipTap } from "@sps/shared-ui-shadcn";
import { Categories } from "../default/Categories";
import { readRichTextContent } from "@sps/shared-frontend-client-utils/rich-text";
import {
  Component as ClientComponent,
  PublicDownload,
} from "./ClientComponent";

export function Component(props: IComponentPropsExtended) {
  const preview = props.dataSource === "draft";
  const data = preview ? props.draft : props.data;
  const record = preview ? undefined : props.data;
  const createdAt =
    record?.createdAt instanceof Date
      ? record.createdAt
      : new Date(String(record?.createdAt));
  const hasDate = !Number.isNaN(createdAt.getTime());
  const subtitle = data.subtitle?.[props.language] || data.subtitle?.en;
  const description =
    data.description?.[props.language] || data.description?.en;
  const document =
    description && description.includes('"download"')
      ? readRichTextContent(description)
      : undefined;
  const downloads = preview
    ? props.downloads
    : Object.fromEntries(
        (!Array.isArray(document) ? (document?.content ?? []) : []).flatMap(
          ({ type, attrs }) =>
            type === "download" && attrs?.src && attrs.name
              ? [
                  [
                    attrs.src,
                    <PublicDownload
                      key={attrs.src}
                      language={props.language}
                      src={attrs.src}
                      name={attrs.name}
                    />,
                  ],
                ]
              : [],
        ),
      );
  return (
    <ClientComponent
      preview={preview}
      articleId={preview ? undefined : props.data.id}
      variant={props.variant}
      language={props.language}
      title={
        data.title?.[props.language] ||
        data.title?.en ||
        (preview
          ? props.language === "ru"
            ? "Без заголовка"
            : "Untitled"
          : props.language === "ru"
            ? "Статья"
            : "Article")
      }
      className={cn(record?.className, props.className)}
      dateTime={hasDate ? createdAt.toISOString() : undefined}
      dateLabel={
        hasDate
          ? createdAt.toLocaleDateString(props.language, {
              year: "numeric",
              month: "short",
              day: "numeric",
              timeZone: "UTC",
            })
          : undefined
      }
      categories={
        !preview && (
          <Categories
            isServer={props.isServer}
            articleId={props.data.id}
            language={props.language}
          />
        )
      }
      subtitle={
        subtitle ? (
          <TipTap
            typography="article"
            value={subtitle}
            className="text-lg leading-8 text-muted-foreground"
          />
        ) : undefined
      }
      author={props.author}
      authorCard={props.authorCard}
      navigation={props.navigation}
      commentsContent={props.commentsContent}
      media={
        preview ? (
          props.cover
        ) : (
          <ArticlesToFileStorageModuleFiles
            language={props.language}
            isServer={props.isServer}
            variant="find"
            apiProps={{
              params: {
                filters: {
                  and: [
                    { column: "articleId", method: "eq", value: props.data.id },
                    { column: "variant", method: "eq", value: "default" },
                  ],
                },
                orderBy: { and: [{ column: "orderIndex", method: "asc" }] },
              },
            }}
          >
            {({ data }) =>
              data?.length ? (
                <div className="grid w-full min-w-0 gap-4 overflow-hidden rounded-2xl [&_[data-model=file]]:min-w-0 [&_img]:w-full">
                  {data.map((link) => (
                    <ArticlesToFileStorageModuleFiles
                      key={link.id}
                      isServer={props.isServer}
                      variant="default"
                      dataSource="props"
                      data={link}
                      language={props.language}
                    />
                  ))}
                </div>
              ) : null
            }
          </ArticlesToFileStorageModuleFiles>
        )
      }
      body={
        description && record && description.includes('"slider"') ? (
          <ArticlesToWebsiteBuilderModuleWidgets
            language={props.language}
            isServer={props.isServer}
            variant="find"
            apiProps={{
              params: {
                filters: {
                  and: [
                    { column: "articleId", method: "eq", value: record.id },
                    {
                      column: "variant",
                      method: "eq",
                      value: publicationSliderPlacementVariant,
                    },
                  ],
                },
              },
            }}
          >
            {({ data: placements }) => (
              <TipTap
                typography="article"
                value={description}
                protectedBlocks={props.protectedBlocks}
                downloads={downloads}
                language={props.language}
                sliders={Object.fromEntries(
                  (placements ?? []).map((link) => [
                    link.orderIndex,
                    <ArticlesToWebsiteBuilderModuleWidgets
                      key={link.id}
                      dataSource="props"
                      data={link}
                      variant="default"
                      language={props.language}
                      isServer={props.isServer}
                      className="not-prose my-5 min-w-0 [&>section]:p-0"
                    />,
                  ]),
                )}
              />
            )}
          </ArticlesToWebsiteBuilderModuleWidgets>
        ) : description ? (
          <TipTap
            language={props.language}
            typography="article"
            value={description}
            protectedBlocks={props.protectedBlocks}
            downloads={downloads}
            resolvePhotoSrc={preview ? props.resolvePhotoSrc : undefined}
          />
        ) : undefined
      }
      content={preview ? undefined : props.children}
      publicContent={
        props.articleWidgets ??
        (!preview && (
          <ArticlesToWebsiteBuilderModuleWidgets
            language={props.language}
            isServer={props.isServer}
            variant="find"
            apiProps={{
              params: {
                filters: {
                  and: [
                    { column: "articleId", method: "eq", value: props.data.id },
                    { column: "variant", method: "eq", value: "default" },
                  ],
                },
                orderBy: { and: [{ column: "orderIndex", method: "asc" }] },
              },
            }}
          >
            {({ data }) =>
              data?.map((link) => (
                <ArticlesToWebsiteBuilderModuleWidgets
                  key={link.id}
                  isServer={props.isServer}
                  variant="default"
                  dataSource="props"
                  data={link}
                  language={props.language}
                />
              ))
            }
          </ArticlesToWebsiteBuilderModuleWidgets>
        ))
      }
    />
  );
}
