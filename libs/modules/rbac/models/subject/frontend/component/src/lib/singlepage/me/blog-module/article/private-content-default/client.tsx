"use client";
import "client-only";

import { privateArticleWidgetPlacementVariant } from "@sps/blog/relations/articles-to-website-builder-module-widgets/sdk/model";
import { publicationPrivateDownloadVariant } from "@sps/blog/relations/articles-to-file-storage-module-files/sdk/model";
import { memo, useCallback } from "react";
import { publicationPrivateMaterialVariant } from "@sps/shared-utils";
import { publicationMaterialFileIds } from "@sps/website-builder/models/widget/sdk/model";
import { QueryScopeProvider } from "@sps/shared-frontend-client-api";
import { Component as Subject } from "@sps/rbac/models/subject/frontend/component";
import { Component as WebsiteBuilderModuleWidget } from "@sps/website-builder/models/widget/frontend/component";
import {
  privateContentArticleVariant,
  privatePublicationArticleVariant,
} from "@sps/blog/models/article/sdk/model";
import { publicationProductLimit } from "@sps/rbac/models/subject/sdk/model";
import { Component as BlogModuleArticlesToEcommerceModuleProducts } from "@sps/blog/relations/articles-to-ecommerce-module-products/frontend/component";
import { publicationAccessProductVariant } from "@sps/blog/relations/articles-to-ecommerce-module-products/sdk/model";
import { Component as EcommerceModuleProduct } from "@sps/ecommerce/models/product/frontend/component";
import { Component as BlogModuleArticle } from "@sps/blog/models/article/frontend/component";
import { Component as BlogModuleArticlesToWebsiteBuilderModuleWidgets } from "@sps/blog/relations/articles-to-website-builder-module-widgets/frontend/component";
import { api, privateMediaPath } from "@sps/rbac/models/subject/sdk/client";
import type { IClientProps } from "./interface";
import { Component as ChildComponent } from "./Component";
import { PrivateArticleFile } from "./PrivateArticleFile";

export default function Client(props: IClientProps) {
  const articleId = props.blogModuleArticle.id;
  const { language } = props;
  const managed =
    props.blogModuleArticle.variant !== privateContentArticleVariant;
  const hasContinuation =
    props.blogModuleArticle.variant === privatePublicationArticleVariant ||
    !managed;
  const fallback = props.inlineIndices?.length ? null : (
    <LockedContent
      articleId={articleId}
      language={language}
      managed={managed}
      guest
    />
  );
  return (
    <div data-article-reader="" className="min-w-0 space-y-8 empty:hidden">
      <Subject
        language={language}
        isServer={false}
        variant="authentication-me-default"
        waitForAuthenticationInit
        fallback={fallback}
      >
        {({ data, authenticated }) =>
          data ? (
            <QueryScopeProvider
              key={`${data.id}:${articleId}`}
              scopeKey={`article-widgets:${articleId}:${data.id}`}
            >
              <ArticleWidgets
                language={language}
                managed={managed}
                articleId={articleId}
                subjectId={data.id}
                guest={!authenticated}
                renderedIds={props.renderedIds}
                orderIndex={props.orderIndex}
                inlineIndices={props.inlineIndices}
                hasContinuation={hasContinuation}
              />
            </QueryScopeProvider>
          ) : (
            fallback
          )
        }
      </Subject>
    </div>
  );
}

interface IAuthorizedFileProps extends TArticleFile {
  inline?: boolean;
  language: string;
}

type TArticleFile = ReturnType<
  typeof api.blogArticleWidgetContent
>["files"][number];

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

interface IArticleWidgetsProps extends ILockedContentProps {
  subjectId: string;
  renderedIds?: string[];
  orderIndex?: number;
  inlineIndices?: number[];
  hasContinuation: boolean;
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
    <BlogModuleArticlesToEcommerceModuleProducts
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
          <EcommerceModuleProduct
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
                    placementIds: (data ?? [])
                      .filter(
                        (link) => link.ecommerceModuleProductId === product.id,
                      )
                      .map((link) => link.id),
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
                  actionProduct={actions.length === 1 ? actions[0] : undefined}
                  accessActions={actions.length > 1 ? actions : undefined}
                />
              );
            }}
          </EcommerceModuleProduct>
        );
      }}
    </BlogModuleArticlesToEcommerceModuleProducts>
  );
}

function ArticleWidgets({
  managed,
  articleId,
  subjectId,
  renderedIds,
  orderIndex,
  inlineIndices,
  hasContinuation,
  language,
  guest,
}: IArticleWidgetsProps) {
  const {
    blocks: allBlocks,
    files,
    denied,
    loading,
    error,
    retry,
  } = api.blogArticleWidgetContent({ articleId, subjectId, renderedIds });
  const blocks = allBlocks.filter(({ placement }) => {
    if (orderIndex !== undefined)
      return (
        placement.variant === privateArticleWidgetPlacementVariant &&
        placement.orderIndex === orderIndex
      );
    return (
      placement.variant !== privateArticleWidgetPlacementVariant ||
      !inlineIndices?.includes(placement.orderIndex)
    );
  });
  const inlineIds = new Set(
    allBlocks.flatMap(({ widget }) =>
      widget.material ? [...publicationMaterialFileIds(widget.material)] : [],
    ),
  );
  const visibleFiles = files.filter(
    ({ data }) =>
      (data.variant !== publicationPrivateMaterialVariant &&
        data.variant !== publicationPrivateDownloadVariant) ||
      inlineIds.has(data.fileStorageModuleFileId),
  );
  const media = Object.fromEntries(
    visibleFiles.map(({ data, metadata }) => [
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
  if (loading) {
    for (const id of inlineIds)
      media[id] ??= <span key={id} aria-busy="true" />;
  }
  const widgets = (
    <>
      {blocks.map(({ placement, widget }) => (
        <BlogModuleArticlesToWebsiteBuilderModuleWidgets
          key={placement.id}
          variant={placement.variant === "default" ? "default" : "private"}
          isServer={false}
          language={language}
          dataSource="props"
          data={placement}
        >
          <WebsiteBuilderModuleWidget
            isServer={false}
            variant={widget.variant as any}
            language={language}
            dataSource="props"
            data={widget}
            material={widget.material}
            media={media}
          />
        </BlogModuleArticlesToWebsiteBuilderModuleWidgets>
      ))}
      {error && (
        <BlogModuleArticle
          isServer={false}
          variant="private-content-default"
          language={language}
          access="error"
          onRetry={() => void retry()}
        />
      )}
      {!inlineIndices?.length &&
        (orderIndex !== undefined
          ? !loading && !error && !blocks.length
          : denied ||
            (hasContinuation &&
              !visibleFiles.length &&
              !blocks.length &&
              !loading &&
              !error)) && (
          <LockedContent
            articleId={articleId}
            language={language}
            managed={managed}
            guest={guest}
          />
        )}
    </>
  );
  return (
    <ChildComponent
      language={language}
      loading={loading}
      files={
        loading || orderIndex !== undefined
          ? []
          : Object.entries(media).flatMap(([id, node]) =>
              inlineIds.has(id) ? [] : [node],
            )
      }
      widgets={widgets}
    />
  );
}
