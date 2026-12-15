"use client";

import { useEffect } from "react";
import { useQueries } from "@tanstack/react-query";
import { api as placementApi } from "@sps/blog/relations/articles-to-website-builder-module-widgets/sdk/client";
import {
  clientHost as placementHost,
  privateArticleWidgetPlacementVariant,
  route as placementRoute,
  type IModel as IPlacement,
} from "@sps/blog/relations/articles-to-website-builder-module-widgets/sdk/model";
import {
  clientHost as widgetHost,
  protectedTextWidgetVariant,
  route as widgetRoute,
  type IModel as IWidget,
  type IPublicationMaterial,
} from "@sps/website-builder/models/widget/sdk/model";
import { articleAccessTopics } from "@sps/rbac/models/subject/sdk/model";
import { actions } from "@sps/shared-frontend-api";
import {
  consistencyPrincipal,
  consistencyQueryKey,
  queryClient,
  requestLimiter,
  subscription,
  useQueryScope,
} from "@sps/shared-frontend-client-api";
import { saturateHeaders } from "@sps/shared-frontend-client-utils";

interface IArticleWidgetContentProps {
  articleId: string;
  subjectId: string;
}

interface IDetailQueryOptions {
  id: string;
  route: string;
  host: string;
  scope: string | null;
  subjectId: string;
}

type TPlacementMetadata = Pick<IPlacement, "id" | "orderIndex">;

function isArticleWidgetAccessDenied(error: unknown) {
  return (
    typeof error === "object" &&
    error !== null &&
    "status" in error &&
    [401, 403, 404].includes(Number(error.status))
  );
}

function detailQuery<T>({
  id,
  route,
  host,
  scope,
  subjectId,
}: IDetailQueryOptions) {
  const key = consistencyQueryKey(`${route}/${id}`, undefined, host);
  return {
    queryKey: [...key, { protectedContentScope: scope }],
    enabled: Boolean(scope),
    gcTime: 0,
    retry: false,
    refetchOnWindowFocus: "always" as const,
    meta: { topics: articleAccessTopics, protectedContentScope: scope },
    queryFn: async ({ signal }: { signal: AbortSignal }): Promise<T | null> => {
      try {
        return await requestLimiter.run(async () => {
          signal.throwIfAborted();
          const headers = saturateHeaders();
          const bearer = new Headers(headers).get("Authorization");
          const principal = consistencyPrincipal(bearer?.slice(7) ?? "");
          if (principal !== subjectId && !principal.startsWith(`${subjectId}:`))
            return null;
          return (
            (await actions.findById<T>({
              id,
              route,
              host,
              options: { cache: "no-store", headers, signal },
            })) ?? null
          );
        });
      } catch (error) {
        if (isArticleWidgetAccessDenied(error)) return null;
        throw error;
      }
    },
  };
}

export function blogArticleWidgetContent({
  articleId,
  subjectId,
}: IArticleWidgetContentProps) {
  const scope = useQueryScope();
  const list = placementApi.find({
    params: {
      filters: {
        and: [
          { column: "articleId", method: "eq", value: articleId },
          {
            column: "variant",
            method: "eq",
            value: privateArticleWidgetPlacementVariant,
          },
        ],
      },
      orderBy: {
        and: [
          { column: "orderIndex", method: "asc" },
          { column: "id", method: "asc" },
        ],
      },
    },
    options: { cache: "no-store" },
    reactQueryOptions: {
      enabled: Boolean(scope),
      retry: false,
      refetchOnWindowFocus: "always",
      meta: {
        topics: articleAccessTopics,
        reconcileOnListPatch: true,
      },
      select: (records: TPlacementMetadata[]) =>
        records.map(({ id, orderIndex }) => ({ id, orderIndex })),
    },
  });
  const listDenied = isArticleWidgetAccessDenied(list.error);
  const metadata = listDenied ? [] : (list.data ?? []);
  const placements = useQueries(
    {
      queries: metadata.map(({ id }) =>
        detailQuery<IPlacement>({
          id,
          route: placementRoute,
          host: placementHost,
          scope,
          subjectId,
        }),
      ),
    },
    queryClient,
  );

  const authorized = placements.flatMap(({ data }) =>
    data?.articleId === articleId &&
    data.variant === privateArticleWidgetPlacementVariant
      ? [data]
      : [],
  );
  const widgetIds = [
    ...new Set(authorized.map((data) => data.websiteBuilderModuleWidgetId)),
  ];
  const widgets = useQueries(
    {
      queries: widgetIds.map((id) =>
        detailQuery<IWidget & { material?: IPublicationMaterial }>({
          id,
          route: widgetRoute,
          host: widgetHost,
          scope,
          subjectId,
        }),
      ),
    },
    queryClient,
  );

  useEffect(() => subscription(widgetRoute, queryClient), []);

  const widgetById = new Map(
    widgets.flatMap(({ data }) =>
      data?.variant === protectedTextWidgetVariant
        ? [[data.id, data] as const]
        : [],
    ),
  );
  const details = [...placements, ...widgets];
  return {
    blocks: authorized.flatMap((placement) => {
      const widget = widgetById.get(placement.websiteBuilderModuleWidgetId);
      return widget ? [{ placement, widget }] : [];
    }),
    denied: listDenied || details.some(({ data }) => data === null),
    loading: list.isPending || details.some(({ isPending }) => isPending),
    error:
      (list.isError && !listDenied) || details.some(({ isError }) => isError),
    async retry() {
      await Promise.all([
        ...(list.isError ? [list.refetch()] : []),
        ...details
          .filter((query) => query.isError)
          .map((query) => query.refetch()),
      ]);
    },
  };
}
