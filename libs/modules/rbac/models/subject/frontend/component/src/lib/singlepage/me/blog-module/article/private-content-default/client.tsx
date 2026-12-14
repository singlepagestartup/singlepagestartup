"use client";
import "client-only";

import { memo, useCallback } from "react";
import { useQueries } from "@tanstack/react-query";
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
import { Component as BlogModuleArticlesToFileStorageModuleFiles } from "@sps/blog/relations/articles-to-file-storage-module-files/frontend/component";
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
          <BlogModuleArticlesToFileStorageModuleFiles
            key={data.id}
            language={language}
            isServer={false}
            variant="find"
            skeleton={
              <ChildComponent
                loading
                language={language}
                error={false}
                files={null}
                widgets={null}
              />
            }
            apiProps={{
              params: {
                filters: {
                  and: [
                    { column: "articleId", method: "eq", value: articleId },
                    { column: "variant", method: "eq", value: "private" },
                  ],
                },
                orderBy: { and: [{ column: "orderIndex", method: "asc" }] },
              },
            }}
          >
            {({ data: placements }) => (
              <ArticleFiles
                managed={managed}
                articleId={articleId}
                language={language}
                subjectId={data.id}
                placements={placements ?? []}
              />
            )}
          </BlogModuleArticlesToFileStorageModuleFiles>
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
  placements: IBlogModuleArticlesToFileStorageModuleFiles[];
}

type TMediaMetadata = Awaited<ReturnType<typeof api.privateMediaMetadata>>;

function ArticleFiles(props: IArticleFilesProps) {
  const results = useQueries(
    {
      queries: props.placements.map(({ fileStorageModuleFileId: fileId }) => ({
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
  const files = props.placements.flatMap((data, index) => {
    const result = results[index];
    if (!result?.data || result.isError) return [];
    return (
      <AuthorizedFile
        key={data.id}
        data={data}
        metadata={result.data}
        language={props.language}
      />
    );
  });
  const loading = results.some((result) => result.isPending);
  const error = results.some(
    (result) =>
      result.isError && ![401, 403, 404].includes(Number(result.error.cause)),
  );
  return (
    <ChildComponent
      language={props.language}
      loading={loading}
      error={error}
      files={files}
      widgets={
        <ArticleWidgets
          managed={props.managed}
          articleId={props.articleId}
          language={props.language}
          showLocked={!files.length && !loading}
        />
      }
    />
  );
}

interface IAuthorizedFileProps {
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
      data={props.data}
      metadata={props.metadata}
      streamSrc={privateMediaPath(["files", fileId])}
      language={props.language}
      onDownload={onDownload}
    />
  );
});

interface IArticleWidgetsProps {
  managed: boolean;
  articleId: string;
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
  language,
  showLocked,
}: IArticleWidgetsProps) {
  const blocks = api.blogArticlePrivateWidgets({ articleId });
  if (blocks.isPending) {
    return (
      <p role="status">
        {language === "ru" ? "Проверяем доступ…" : "Checking access…"}
      </p>
    );
  }
  if (blocks.isError) {
    const status =
      blocks.error && "status" in blocks.error
        ? blocks.error.status
        : undefined;
    if (status === 401 || status === 403 || status === 404)
      return showLocked ? (
        <LockedContent
          articleId={articleId}
          language={language}
          managed={managed}
        />
      ) : null;
    return (
      <BlogModuleArticle
        isServer={false}
        variant="private-content-default"
        language={language}
        access="error"
        onRetry={() => void blocks.refetch()}
      />
    );
  }
  if (blocks.data.locked || !blocks.data.widgets.length)
    return blocks.data.locked || showLocked ? (
      <LockedContent
        articleId={articleId}
        language={language}
        managed={managed}
      />
    ) : null;
  return blocks.data.widgets.map(({ placement, widget }) => (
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
      />
    </BlogModuleArticlesToWebsiteBuilderModuleWidgets>
  ));
}
