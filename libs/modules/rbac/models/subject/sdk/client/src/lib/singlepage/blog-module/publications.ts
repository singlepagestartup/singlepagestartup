"use client";
import { useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { route as articles } from "@sps/blog/models/article/sdk/model";
import { route as articleProducts } from "@sps/blog/relations/articles-to-ecommerce-module-products/sdk/model";
import { route as articleFiles } from "@sps/blog/relations/articles-to-file-storage-module-files/sdk/model";
import { route as articleWidgets } from "@sps/blog/relations/articles-to-website-builder-module-widgets/sdk/model";
import { route as products } from "@sps/ecommerce/models/product/sdk/model";
import { route as widgets } from "@sps/website-builder/models/widget/sdk/model";
import {
  articleAccessTopics,
  clientHost,
  authorArticlesPath,
  articleAccessProductsPath,
  articleWorkspacePath,
  type IPublicationScope,
  type IPublicationSelection,
  type IPublicationDetail,
  type IPublicationProductsContext,
  type IPublicationWorkspace,
} from "@sps/rbac/models/subject/sdk/model";
import { api } from "@sps/rbac/models/subject/sdk/server";
import {
  consistencyQueryKey,
  invalidateRouteQueries,
  queryClient,
  removeFromListQueries,
  subscription,
} from "@sps/shared-frontend-client-api";
import { saturateHeaders } from "@sps/shared-frontend-client-utils";

export interface IRead {
  enabled?: boolean;
}

const topics = [
  ...new Set([
    ...articleAccessTopics,
    "social.profiles",
    "file-storage.files",
    "website-builder.buttons",
    "website-builder.buttons-arrays",
    "website-builder.features",
    "website-builder.logotypes",
    "website-builder.slides",
    "website-builder.sliders",
    "website-builder.buttons-arrays-to-buttons",
    "website-builder.buttons-to-file-storage-module-files",
    "website-builder.features-to-buttons-arrays",
    "website-builder.features-to-file-storage-module-files",
    "website-builder.logotypes-to-file-storage-module-files",
    "website-builder.sliders-to-slides",
    "website-builder.slides-to-buttons-arrays",
    "website-builder.slides-to-file-storage-module-files",
    "website-builder.widgets-to-buttons-arrays",
    "website-builder.widgets-to-features",
    "website-builder.widgets-to-file-storage-module-files",
    "website-builder.widgets-to-logotypes",
    "website-builder.widgets-to-sliders",
    "ecommerce.products",
    "rbac.subjects-to-ecommerce-module-stores",
    "ecommerce.stores",
    "ecommerce.stores-to-products",
    "ecommerce.attributes",
    "billing.currencies",
  ]),
];

function options(signal?: AbortSignal) {
  return { host: clientHost, options: { signal, headers: saturateHeaders() } };
}

function isAccessError(error: unknown) {
  return (
    typeof error === "object" &&
    error !== null &&
    "status" in error &&
    [401, 403, 404].includes(Number(error.status))
  );
}

function usePublicationRead<T>(
  path: string,
  enabled: boolean,
  read: (signal: AbortSignal) => Promise<T>,
) {
  useEffect(
    () => (enabled ? subscription(path, queryClient) : undefined),
    [path, enabled],
  );
  const queryKey = consistencyQueryKey(path, undefined, clientHost);
  return useQuery<T>(
    {
      enabled,
      queryKey,
      gcTime: 0,
      retry: false,
      refetchOnMount: "always",
      refetchOnWindowFocus: "always",
      meta: { topics },
      queryFn: async ({ signal }) => {
        try {
          return await read(signal);
        } catch (error) {
          if (isAccessError(error)) {
            queryClient
              .getQueryCache()
              .find({ queryKey, exact: true })
              ?.setState({ data: undefined });
          }
          throw error;
        }
      },
    },
    queryClient,
  );
}

export function articleWorkspace(props: IPublicationSelection & IRead) {
  return usePublicationRead(
    articleWorkspacePath(props),
    Boolean(props.id) && props.enabled !== false,
    (signal) => api.articleWorkspace({ ...props, ...options(signal) }),
  );
}

export function socialModuleProfileFindByIdBlogModuleArticleAccessProductFind(
  props: IPublicationScope & IRead,
) {
  return usePublicationRead(
    articleAccessProductsPath(props),
    Boolean(props.id && props.socialModuleProfileId) && props.enabled !== false,
    (signal) =>
      api.socialModuleProfileFindByIdBlogModuleArticleAccessProductFind({
        ...props,
        ...options(signal),
      }),
  );
}

async function reconcile(paths: string[]) {
  await Promise.all(
    paths.map((path) => invalidateRouteQueries(queryClient, path)),
  );
}

export async function createArticleAccessProduct(
  props: Parameters<typeof api.createArticleAccessProduct>[0],
) {
  const path = articleAccessProductsPath(props);
  const key = consistencyQueryKey(path, undefined, clientHost);
  const result = await api.createArticleAccessProduct({
    ...props,
    ...options(),
  });
  queryClient.setQueryData<IPublicationProductsContext>(
    key,
    (current) =>
      current && {
        ...current,
        products: [
          result,
          ...current.products.filter(
            (product) => product.productId !== result.productId,
          ),
        ],
      },
  );
  await reconcile([path, products]);
  return result;
}

async function changeArticle<T extends IPublicationDetail | { id: string }>(
  scope: IPublicationScope,
  write: () => Promise<T>,
) {
  const root = articleWorkspacePath({ id: scope.id });
  const selection = articleWorkspacePath({
    id: scope.id,
    socialModuleProfileId: scope.socialModuleProfileId,
  });
  const key = consistencyQueryKey(selection, undefined, clientHost);
  const detail = await write().catch(async (error: unknown) => {
    if (isAccessError(error)) {
      await queryClient.resetQueries({
        predicate: ({ queryKey }) =>
          typeof queryKey[0] === "string" &&
          (queryKey[0] === root || queryKey[0].startsWith(root + "?")),
      });
    }
    throw error;
  });
  const patch = articlePatch(detail);
  if (!("title" in detail)) {
    removeFromListQueries(queryClient, articles, detail.id);
    queryClient.removeQueries({ queryKey: [`${articles}/${detail.id}`] });
  }
  queryClient.setQueryData<IPublicationWorkspace>(key, patch);
  queryClient.setQueryData<IPublicationWorkspace>(
    [articleWorkspacePath({ ...scope, articleId: detail.id }), ...key.slice(1)],
    patch,
  );
  await reconcile([
    root,
    articles,
    articleProducts,
    articleFiles,
    articleWidgets,
    authorArticlesPath(scope, detail.id) + "/widgets",
    widgets,
  ]);
  return detail;
}

function articlePatch(detail: IPublicationDetail | { id: string }) {
  if (!("title" in detail)) {
    return (current?: IPublicationWorkspace) =>
      current && {
        ...current,
        articles: current.articles.filter(({ id }) => id !== detail.id),
        article: current.article?.id === detail.id ? null : current.article,
      };
  }
  const {
    id,
    slug,
    title,
    subtitle,
    variant,
    visibility,
    productId,
    productIds,
    updatedAt,
  } = detail;
  const summary = {
    id,
    slug,
    title,
    subtitle,
    variant,
    visibility,
    productId,
    productIds,
    updatedAt,
  };
  // Keep the protected body exclusively in the selected detail query.
  return (current?: IPublicationWorkspace) =>
    current && {
      ...current,
      articles: [
        summary,
        ...current.articles.filter((article) => article.id !== id),
      ],
      article: current.article?.id === id ? detail : current.article,
    };
}

export function createArticle(props: Parameters<typeof api.createArticle>[0]) {
  return changeArticle(props, () =>
    api.createArticle({ ...props, ...options() }),
  );
}

export function updateArticle(props: Parameters<typeof api.updateArticle>[0]) {
  return changeArticle(props, () =>
    api.updateArticle({ ...props, ...options() }),
  );
}

export function deleteArticle(props: Parameters<typeof api.deleteArticle>[0]) {
  return changeArticle(props, () =>
    api.deleteArticle({ ...props, ...options() }),
  );
}

export function createArticleWidget(
  props: Parameters<typeof api.createArticleWidget>[0],
) {
  return changeArticle(props, () =>
    api.createArticleWidget({ ...props, ...options() }),
  );
}

export function updateArticleWidget(
  props: Parameters<typeof api.updateArticleWidget>[0],
) {
  return changeArticle(props, () =>
    api.updateArticleWidget({ ...props, ...options() }),
  );
}

export function uploadArticleFile(
  props: Parameters<typeof api.uploadArticleFile>[0],
) {
  return changeArticle(props, () =>
    api.uploadArticleFile({ ...props, ...options() }),
  );
}

export function updateArticleCover(
  props: Parameters<typeof api.updateArticleCover>[0],
) {
  return changeArticle(props, () =>
    api.updateArticleCover({ ...props, ...options() }),
  );
}

export function updateArticleAccessProducts(
  props: Parameters<typeof api.updateArticleAccessProducts>[0],
) {
  return changeArticle(props, () =>
    api.updateArticleAccessProducts({ ...props, ...options() }),
  );
}

export function socialModuleProfileFindByIdBlogModuleArticleFindByIdWidgetPlacementFind(
  props: Parameters<
    typeof api.socialModuleProfileFindByIdBlogModuleArticleFindByIdWidgetPlacementFind
  >[0] &
    IRead,
) {
  return usePublicationRead(
    `${authorArticlesPath(props, props.articleId)}/widgets`,
    Boolean(props.id && props.socialModuleProfileId && props.articleId) &&
      props.enabled !== false,
    (signal) =>
      api.socialModuleProfileFindByIdBlogModuleArticleFindByIdWidgetPlacementFind(
        { ...props, ...options(signal) },
      ),
  );
}

export function socialModuleProfileFindByIdBlogModuleArticleFindByIdWidgetPlacementFindById(
  props: Parameters<
    typeof api.socialModuleProfileFindByIdBlogModuleArticleFindByIdWidgetPlacementFindById
  >[0] &
    IRead,
) {
  return usePublicationRead(
    `${authorArticlesPath(props, props.articleId)}/widgets/${encodeURIComponent(props.placementId)}`,
    Boolean(
      props.id &&
      props.socialModuleProfileId &&
      props.articleId &&
      props.placementId,
    ) && props.enabled !== false,
    (signal) =>
      api.socialModuleProfileFindByIdBlogModuleArticleFindByIdWidgetPlacementFindById(
        { ...props, ...options(signal) },
      ),
  );
}

export function reorderArticleWidgets(
  props: Parameters<typeof api.reorderArticleWidgets>[0],
) {
  return changeArticle(props, () =>
    api.reorderArticleWidgets({ ...props, ...options() }),
  );
}

export function updateArticleWidgetVisibility(
  props: Parameters<typeof api.updateArticleWidgetVisibility>[0],
) {
  return changeArticle(props, () =>
    api.updateArticleWidgetVisibility({ ...props, ...options() }),
  );
}

export function deleteArticleWidget(
  props: Parameters<typeof api.deleteArticleWidget>[0],
) {
  return changeArticle(props, () =>
    api.deleteArticleWidget({ ...props, ...options() }),
  );
}
