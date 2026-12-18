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
import { beginBrowserSession } from "./persist-authentication-tokens";

export type IProps = IParentProps["IAuthenticationInitProps"] & {
  reactQueryOptions?: Partial<UseQueryOptions<any>>;
};

export type IResult = Pick<IParentResult["IAuthenticationInitResult"], "jwt">;

export function action(props: IProps) {
  return useQuery<IResult>({
    queryKey: [`${route}/authentication/init`],
    queryFn: async () => {
      try {
        const result = await beginBrowserSession((browserSession) =>
          api.authenticationInit({
            ...props,
            options: {
              ...props.options,
              headers: saturateHeaders(props.options?.headers),
            },
            host: clientHost,
            browserSession,
          }),
        );

        return result;
      } catch (error: any) {
        if (error.name === "AbortError") throw error;
        toast.error(error.message);

        throw error;
      }
    },
    select(data) {
      globalActionsStore.getState().addAction({
        type: "query",
        name: `${route}/authentication/init`,
        props: {},
        timestamp: Date.now(),
        requestId: createId(),
      });

      return data;
    },
    staleTime: STALE_TIME,
    retry: false,
    ...(props ? props.reactQueryOptions : {}),
  });
}
