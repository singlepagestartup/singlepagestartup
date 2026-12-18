"use client";

import { route, clientHost } from "@sps/rbac/models/subject/sdk/model";
import {
  DefaultError,
  useMutation,
  UseMutationOptions,
} from "@tanstack/react-query";
import { toast } from "sonner";
import { globalActionsStore } from "@sps/shared-frontend-client-store";
import { createId } from "@paralleldrive/cuid2";
import {
  api,
  type IProps as IParentProps,
  type IResult as IParentResult,
} from "@sps/rbac/models/subject/sdk/server";
import { saturateHeaders } from "@sps/shared-frontend-client-utils";
import { beginBrowserSession } from "../persist-authentication-tokens";

export type IProps = {
  reactQueryOptions?: Partial<UseMutationOptions<any, DefaultError, any>>;
  mute?: boolean;
};

export type IResult = Pick<
  IParentResult["IAuthenticationOAuthExchangeResult"],
  "jwt"
>;

export function action(props: IProps) {
  return useMutation<
    IResult,
    DefaultError,
    IParentProps["IAuthenticationOAuthExchangeProps"]
  >({
    mutationKey: [`${route}/authentication/oauth/exchange`],
    mutationFn: async (
      mutationFunctionProps: IParentProps["IAuthenticationOAuthExchangeProps"],
    ) => {
      try {
        const result = await beginBrowserSession((browserSession) =>
          api.authenticationOAuthExchange({
            ...mutationFunctionProps,
            options: {
              ...mutationFunctionProps.options,
              headers: saturateHeaders(mutationFunctionProps.options?.headers),
            },
            host: clientHost,
            browserSession,
          }),
        );

        return result;
      } catch (error: any) {
        if (error.name === "AbortError") throw error;
        if (!props?.mute) {
          toast.error(error.message);
        }

        throw error;
      }
    },
    onSuccess(data) {
      globalActionsStore.getState().addAction({
        type: "mutation",
        name: `${route}/authentication/oauth/exchange`,
        props: {},
        timestamp: Date.now(),
        requestId: createId(),
      });

      return data;
    },
    ...props?.reactQueryOptions,
  });
}
