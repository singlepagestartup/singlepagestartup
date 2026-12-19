"use client";

import {
  route,
  clientHost,
  query,
  options,
  type IIndexingCheck,
  type IIndexingPages,
  type IIndexingRequest,
  type IIndexingScan,
  type IIndexingSubmission,
  type IPageSeoResult,
  type ISeoPreviewProps,
  type IResolvedPage,
  type IModel,
} from "@sps/host/models/page/sdk/model";
import {
  factory,
  consistencyQueryKey,
  queryClient,
  subscription,
} from "@sps/shared-frontend-client-api";
import { useEffect } from "react";
import {
  NextRequestOptions,
  responsePipe,
  STALE_TIME,
  transformResponseItem,
} from "@sps/shared-utils";
import { authorization } from "@sps/shared-frontend-client-utils";
import { useMutation, useQuery } from "@tanstack/react-query";
import QueryString from "qs";
import { globalActionsStore } from "@sps/shared-frontend-client-store";
import { createId } from "@paralleldrive/cuid2";
import { toast } from "sonner";
export { Provider, queryClient } from "@sps/shared-frontend-client-api";
import { PHASE_PRODUCTION_BUILD } from "next/constants";

export interface IFindByUrlProps {
  url: string;
  options?: NextRequestOptions;
}

export interface IUrlSegmentValueProps {
  url: string;
  segment: string;
  options?: NextRequestOptions;
}

export type IProps = {
  ISeoPreviewProps: ISeoPreviewProps;
  IUrlSegmentValueProps: IUrlSegmentValueProps;
  IFindByUrlProps: IFindByUrlProps;
};

export type IResult = {
  ISeoPreviewProps: IPageSeoResult;
  IUrlSegmentValueProps: string | null;
  IFindByUrlProps: IResolvedPage;
};

const indexingCheckKey = [`${route}/indexing`, "check"];

async function indexing<T>(
  input: IIndexingRequest,
  signal?: AbortSignal,
): Promise<T> {
  const headers = new Headers(authorization.headers());
  headers.set("Content-Type", "application/json");
  const res = await fetch(`${clientHost}${route}/indexing`, {
    method: "POST",
    headers,
    credentials: "omit",
    body: JSON.stringify(input),
    cache: "no-store",
    signal,
  });
  const result = await responsePipe<{ data: T }>({ res });
  return transformResponseItem<T>(result);
}

export const api = {
  ...factory<IModel>({
    queryClient,
    route,
    host: clientHost,
    params: query,
    options,
  }),
  findByUrl: (props: IFindByUrlProps) => {
    const stringifiedQuery = QueryString.stringify(
      {
        url: props.url,
      },
      { encodeValuesOnly: true },
    );
    const queryKey = `${route}/find-by-url?${stringifiedQuery}`;
    useEffect(() => subscription(queryKey, queryClient), [queryKey]);
    return useQuery<IResolvedPage>({
      queryKey: [queryKey],
      meta: { topics: ["host.pages"] },
      queryFn: async () => {
        try {
          const noCache = process.env.NEXT_PHASE === PHASE_PRODUCTION_BUILD;
          const cacheControlOptions: NextRequestOptions["headers"] = noCache
            ? { "Cache-Control": "no-store" }
            : {};

          const requestOptions: NextRequestOptions = {
            credentials: "include",
            method: "GET",
            headers: {
              ...cacheControlOptions,
              ...options?.headers,
            },
            next: {
              ...props?.options?.next,
            },
          };

          const res = await fetch(
            `${clientHost}${route}/find-by-url?${stringifiedQuery}`,
            requestOptions,
          );

          const json = await responsePipe<{ data: IResolvedPage }>({
            res,
          });

          const transformedData = transformResponseItem<IResolvedPage>(json);

          return transformedData;
        } catch (error: any) {
          toast.error(error.message);

          throw error;
        }
      },
      select(data) {
        globalActionsStore.getState().addAction({
          type: "query",
          name: `${route}/find-by-url`,
          props: this,
          result: data,
          timestamp: Date.now(),
          requestId: createId(),
        });

        return data;
      },
      staleTime: STALE_TIME,
    });
  },
  urlSegmentValue: (props: IUrlSegmentValueProps) => {
    const { url, segment } = props;

    const stringifiedQuery = QueryString.stringify(
      {
        url,
        segment,
      },
      {
        encodeValuesOnly: true,
      },
    );
    const queryKey = `${route}/url-segment-value?${stringifiedQuery}`;
    useEffect(() => subscription(queryKey, queryClient), [queryKey]);
    return useQuery<string | null>({
      queryKey: [queryKey],
      meta: { topics: ["host.pages"] },
      queryFn: async () => {
        try {
          const noCache = process.env.NEXT_PHASE === PHASE_PRODUCTION_BUILD;
          const cacheControlOptions: NextRequestOptions["headers"] = noCache
            ? { "Cache-Control": "no-store" }
            : {};

          const requestOptions: NextRequestOptions = {
            credentials: "include",
            headers: {
              ...cacheControlOptions,
              ...options?.headers,
            },
            next: {
              ...props?.options?.next,
            },
          };

          const res = await fetch(
            `${clientHost}${route}/url-segment-value?${stringifiedQuery}`,
            requestOptions,
          );

          const json = await responsePipe<{ data: string | null }>({
            res,
          });

          const transformedData = transformResponseItem<string | null>(json);

          return transformedData ?? null;
        } catch (error: any) {
          toast.error(error.message);

          throw error;
        }
      },
      select(data) {
        globalActionsStore.getState().addAction({
          type: "query",
          name: `${route}/url-segment-value?${stringifiedQuery}`,
          props: this,
          result: data,
          timestamp: Date.now(),
          requestId: createId(),
        });

        return data;
      },
      staleTime: STALE_TIME,
    });
  },
  checkIndexing: () =>
    useQuery({
      queryKey: indexingCheckKey,
      queryFn: ({ signal }) =>
        indexing<IIndexingCheck>({ action: "check" }, signal),
      enabled: false,
      gcTime: 0,
      retry: false,
      refetchOnWindowFocus: false,
    }),
  scanIndexing: () =>
    useMutation({
      mutationKey: [`${route}/indexing`, "scan"],
      mutationFn: () => indexing<IIndexingScan>({ action: "scan" }),
      onSuccess: (scan) => {
        queryClient.setQueryData<IIndexingCheck>(
          indexingCheckKey,
          (previous) => (previous ? { ...previous, scan } : previous),
        );
      },
      gcTime: 0,
      retry: false,
    }),
  indexingPages: (query: string, offset: number) =>
    useQuery({
      queryKey: [`${route}/indexing`, "pages", query, offset],
      queryFn: () =>
        indexing<IIndexingPages>({ action: "pages", query, offset }),
      retry: false,
      gcTime: 0,
      refetchOnWindowFocus: false,
    }),
  submitIndexing: () =>
    useMutation({
      mutationKey: [`${route}/indexing`, "submit"],
      mutationFn: (urls: string[]) =>
        indexing<IIndexingSubmission>({ action: "submit", urls }),
      gcTime: 0,
      retry: false,
    }),
  previewSeo: (props: ISeoPreviewProps, activationKey?: string) =>
    useQuery<IPageSeoResult>({
      queryKey: props.page
        ? [
            ...consistencyQueryKey(
              `${route}/seo-preview/page`,
              undefined,
              clientHost,
            ),
            props,
            ...(activationKey ? [activationKey] : []),
          ]
        : ["host.pages.seo-preview", props],
      enabled: false,
      gcTime: 0,
      retry: false,
      queryFn: async () => {
        const path = props.page ? "seo-preview/page" : "seo-preview";
        const headers = new Headers(props.page ? authorization.headers() : {});
        headers.set("Content-Type", "application/json");
        const response = await fetch(`${clientHost}${route}/${path}`, {
          method: "POST",
          headers,
          credentials: "omit",
          body: JSON.stringify(props),
          cache: "no-store",
        });
        const result = await responsePipe<{ data: IPageSeoResult }>({
          res: response,
        });
        return transformResponseItem<IPageSeoResult>(result);
      },
    }),
};
