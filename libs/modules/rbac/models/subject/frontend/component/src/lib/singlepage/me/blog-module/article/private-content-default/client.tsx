"use client";
import "client-only";

import { memo, useCallback } from "react";
import { publicationMaterialFileIds } from "@sps/website-builder/models/widget/sdk/model";
import { useQueries } from "@tanstack/react-query";
import { QueryScopeProvider } from "@sps/shared-frontend-client-api";
import { Component as Subject } from "@sps/rbac/models/subject/frontend/component";
import { Component as WebsiteBuilderModuleWidget } from "@sps/website-builder/models/widget/frontend/component";
import { privatePublicationArticleVariant } from "@sps/blog/models/article/sdk/model";
import {
  articleAccessTopics,
  publicationProductLimit,
} from "@sps/rbac/models/subject/sdk/model";
import { Component as ArticleProducts } from "@sps/blog/relations/articles-to-ecommerce-module-products/frontend/component";
import { publicationAccessProductVariant } from "@sps/blog/relations/articles-to-ecommerce-module-products/sdk/model";
import { Component as Product } from "@sps/ecommerce/models/product/frontend/component";
import { Component as BlogModuleArticle } from "@sps/blog/models/article/frontend/component";
import { Component as BlogModuleArticlesToWebsiteBuilderModuleWidgets } from "@sps/blog/relations/articles-to-website-builder-module-widgets/frontend/component";
import type { IModel as IBlogModuleArticlesToFileStorageModuleFiles } from "@sps/blog/relations/articles-to-file-storage-module-files/sdk/model";
import {
  api,
  privateMediaPath,
  queryClient,
} from "@sps/rbac/models/subject/sdk/client";
import type { IComponentProps } from "./interface";
import { Component as ChildComponent } from "./Component";
import { PrivateArticleFile } from "./PrivateArticleFile";

export default function Client(props: IComponentProps) {
  const articleId = props.blogModuleArticle.id;
  const { language } = props;
  const managed =
    props.blogModuleArticle.variant === privatePublicationArticleVariant;
  const widgets = (
    <LockedContent
      articleId={articleId}
      language={language}
      managed={managed}
      guest
    />
  );
  return (
    <Subject
      language={language}
      isServer={false}
      variant="authentication-me-default"
      fallback={widgets}
    >
      {({ data, authenticated }) =>
        data && authenticated ? (
          <ArticleFiles
            key={`${data.id}:${articleId}`}
            language={language}
            managed={managed}
            articleId={articleId}
            subjectId={data.id}
          />
        ) : (
          widgets
        )
      }
    </Subject>
  );
}

interface IArticleFilesProps {
  managed: boolean;
  articleId: string;
  language: string;
  subjectId: string;
}

type TMediaMetadata = Awaited<ReturnType<typeof api.privateMediaMetadata>>;

function ArticleFiles(props: IArticleFilesProps) {
  const list = api.blogArticlePrivateFilePlacements({
    articleId: props.articleId,
  });
  const placements = list.isError ? [] : (list.data?.placements ?? []);
  const results = useQueries(
    {
      queries: placements.map(({ fileStorageModuleFileId: fileId }) => ({
        queryKey: [privateMediaPath(["files", fileId]), props.subjectId],
        queryFn: ({ signal }: { signal: AbortSignal }) =>
          api.privateMediaMetadata({
            target: ["files", fileId],
            signal,
          }),
        meta: { topics: articleAccessTopics },
        gcTime: 0,
        retry: false,
      })),
    },
    queryClient,
  );
  const files = placements.flatMap((data, index) => {
    const result = results[index];
    if (!result?.data || result.isError) return [];
    return [{ data, metadata: result.data, language: props.language }];
  });
  const loading = list.isPending || results.some((result) => result.isPending);
  const listStatus =
    list.error && "status" in list.error
      ? Number(list.error.status)
      : undefined;
  const error =
    (list.isError && ![401, 403, 404].includes(listStatus ?? 0)) ||
    results.some(
      (result) =>
        result.isError && ![401, 403, 404].includes(Number(result.error.cause)),
    );
  return (
    <QueryScopeProvider
      scopeKey={`article-widgets:${props.articleId}:${props.subjectId}`}
    >
      <ArticleWidgets
        managed={props.managed}
        articleId={props.articleId}
        subjectId={props.subjectId}
        language={props.language}
        showLocked={!files.length && !loading}
        files={files}
        loadingFiles={loading}
        fileError={error}
      />
    </QueryScopeProvider>
  );
}

interface IAuthorizedFileProps {
  inline?: boolean;
  data: IBlogModuleArticlesToFileStorageModuleFiles;
  metadata: TMediaMetadata;
  language: string;
}

const AuthorizedFile = memo(function AuthorizedFile(
  props: IAuthorizedFileProps,
) {
  const fileId = props.data.fileStorageModuleFileId;
  const onDownload = useCallback(
    (signal?: AbortSignal, maxBytes?: number) =>
      api.privateMediaDownload({
        target: ["files", fileId],
        signal,
        maxBytes,
      }),
    [fileId],
  );
  return (
    <PrivateArticleFile
      inline={props.inline}
      data={props.data}
      metadata={props.metadata}
      streamSrc={privateMediaPath(["files", fileId])}
      language={props.language}
      onDownload={onDownload}
    />
  );
});

interface IArticleWidgetsProps {
  files: IAuthorizedFileProps[];
  loadingFiles: boolean;
  fileError: boolean;
  managed: boolean;
  articleId: string;
  subjectId: string;
  language: string;
  showLocked: boolean;
}

interface ILockedContentProps {
  managed: boolean;
  language: string;
  articleId: string;
  guest?: boolean;
}

function LockedContent({
  articleId,
  language,
  guest,
  managed,
}: ILockedContentProps) {
  if (!managed)
    return (
      <BlogModuleArticle
        isServer={false}
        variant="private-content-default"
        language={language}
        access="locked"
        actionHref={`/${language}/ecommerce`}
      />
    );
  const fallback = (
    <BlogModuleArticle
      isServer={false}
      variant="private-content-default"
      language={language}
      access={guest ? "guest" : "locked"}
      actionHref={
        guest
          ? `/${language}/rbac/subject/authentication/select-method`
          : undefined
      }
    />
  );
  return (
    <ArticleProducts
      variant="find"
      isServer={false}
      language={language}
      apiProps={{
        params: {
          limit: publicationProductLimit,
          filters: {
            and: [
              { column: "articleId", method: "eq", value: articleId },
              {
                column: "variant",
                method: "eq",
                value: publicationAccessProductVariant,
              },
            ],
          },
        },
      }}
    >
      {({ data }) => {
        const productIds = [
          ...new Set((data ?? []).map((link) => link.ecommerceModuleProductId)),
        ];
        if (!productIds.length) return fallback;
        return (
          <Product
            variant="find"
            isServer={false}
            language={language}
            apiProps={{
              params: {
                limit: productIds.length,
                filters: {
                  and: [{ column: "id", method: "inArray", value: productIds }],
                },
              },
            }}
          >
            {({ data: products }) => {
              const actions = (products ?? []).flatMap((product) => {
                if (!product.slug || !productIds.includes(product.id))
                  return [];
                const label =
                  product.type === "subscription"
                    ? language === "ru"
                      ? "Оформить подписку"
                      : "Subscribe"
                    : language === "ru"
                      ? "Купить доступ"
                      : "Buy access";
                return [
                  {
                    id: product.id,
                    href: `/${language}/ecommerce/products/${encodeURIComponent(product.slug)}`,
                    title:
                      product.title?.[language] ||
                      product.title?.en ||
                      product.title?.ru ||
                      product.slug,
                    label,
                  },
                ];
              });
              if (!actions.length) return fallback;
              return (
                <BlogModuleArticle
                  isServer={false}
                  variant="private-content-default"
                  language={language}
                  access="locked"
                  actionHref={
                    actions.length === 1 ? actions[0].href : undefined
                  }
                  actionLabel={
                    actions.length === 1 ? actions[0].label : undefined
                  }
                  accessActions={actions.length > 1 ? actions : undefined}
                />
              );
            }}
          </Product>
        );
      }}
    </ArticleProducts>
  );
}

function ArticleWidgets({
  managed,
  articleId,
  subjectId,
  language,
  showLocked,
  files,
  loadingFiles,
  fileError,
}: IArticleWidgetsProps) {
  const { blocks, denied, loading, error, retry } =
    api.blogArticleWidgetContent({
      articleId,
      subjectId,
    });
  const inlineIds = new Set(
    blocks.flatMap(({ widget }) =>
      widget.material ? [...publicationMaterialFileIds(widget.material)] : [],
    ),
  );
  const media = Object.fromEntries(
    files.map(({ data, metadata }) => [
      data.fileStorageModuleFileId,
      <AuthorizedFile
        key={data.id}
        data={data}
        metadata={metadata}
        language={language}
        inline={inlineIds.has(data.fileStorageModuleFileId)}
      />,
    ]),
  );
  if (loadingFiles) {
    for (const id of inlineIds)
      media[id] ??= <span key={id} aria-busy="true" />;
  }
  const widgets = (
    <>
      {blocks.map(({ placement, widget }) => (
        <BlogModuleArticlesToWebsiteBuilderModuleWidgets
          key={placement.id}
          variant="private"
          isServer={false}
          language={language}
          dataSource="props"
          data={placement}
        >
          <WebsiteBuilderModuleWidget
            isServer={false}
            variant="content-protected-rich"
            language={language}
            dataSource="props"
            data={widget}
            material={widget.material}
            media={media}
          />
        </BlogModuleArticlesToWebsiteBuilderModuleWidgets>
      ))}
      {loading && (
        <p role="status">
          {language === "ru" ? "Проверяем доступ…" : "Checking access…"}
        </p>
      )}
      {error && (
        <BlogModuleArticle
          isServer={false}
          variant="private-content-default"
          language={language}
          access="error"
          onRetry={() => void retry()}
        />
      )}
      {(denied || (showLocked && !loading && !error && !blocks.length)) && (
        <LockedContent
          articleId={articleId}
          language={language}
          managed={managed}
        />
      )}
    </>
  );
  return (
    <ChildComponent
      language={language}
      loading={loadingFiles}
      error={fileError}
      files={
        loading
          ? []
          : Object.entries(media).flatMap(([id, node]) =>
              inlineIds.has(id) ? [] : [node],
            )
      }
      widgets={widgets}
    />
  );
}
