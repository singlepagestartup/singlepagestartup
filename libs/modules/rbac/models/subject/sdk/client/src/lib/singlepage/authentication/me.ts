"use client";

import { STALE_TIME } from "@sps/shared-utils";
import { useQuery, UseQueryOptions } from "@tanstack/react-query";
import { route, clientHost } from "@sps/rbac/models/subject/sdk/model";
import { toast } from "sonner";
import { globalActionsStore } from "@sps/shared-frontend-client-store";
import { createId } from "@paralleldrive/cuid2";
import {
  api,
  type IProps as IParentProps,
  type IResult as IParentResult,
} from "@sps/rbac/models/subject/sdk/server";
import { saturateHeaders } from "@sps/shared-frontend-client-utils";
import {
  isCurrentSubject,
  queryClient,
  subscription,
} from "@sps/shared-frontend-client-api";
import { useEffect } from "react";
import { clearRejectedAccessToken } from "./persist-authentication-tokens";

export type IProps = IParentProps["IAuthenticationMeProps"] & {
  subjectId?: string;
  reactQueryOptions?: Partial<UseQueryOptions<any>>;
};

export type IResult = IParentResult["IAuthenticationMeResult"];

export function action(props: IProps) {
  const queryKey = `${route}/authentication/me`;
  const { meta, enabled, ...reactQueryOptions } = props.reactQueryOptions ?? {};
  useEffect(() => subscription(queryKey, queryClient), [queryKey]);
  return useQuery<IResult>({
    queryKey: [queryKey, props.subjectId],
    meta: { topics: ["rbac.subjects"], ...meta },
    queryFn: async () => {
      const headers = saturateHeaders(props.options?.headers);
      const authorization = new Headers(headers).get("Authorization");
      try {
        const result = await api.authenticationMe({
          ...props,
          options: {
            ...props.options,
            headers,
          },
          onUnauthorized: () => clearRejectedAccessToken(authorization),
          host: clientHost,
        });

        return result;
      } catch (error: any) {
        if (error.status !== 401) {
          toast.error(error.message);
        }

        throw error;
      }
    },
    select(data) {
      globalActionsStore.getState().addAction({
        type: "query",
        name: `${route}/authentication/me`,
        props: this,
        result: data,
        timestamp: Date.now(),
        requestId: createId(),
      });

      return data;
    },
    staleTime: STALE_TIME,
    ...reactQueryOptions,
    enabled: (query) =>
      (!props.subjectId || isCurrentSubject(props.subjectId)) &&
      (typeof enabled === "function" ? enabled(query) : enabled !== false),
  });
}
