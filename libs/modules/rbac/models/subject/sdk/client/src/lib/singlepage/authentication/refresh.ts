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
import {
  clearAuthenticationTokens,
  persistAuthenticationTokens,
  readAuthenticationTokens,
} from "./persist-authentication-tokens";

type IRequest = Omit<IParentProps["IAuthenticationRefreshProps"], "data">;

export type IProps = {
  reactQueryOptions?: Partial<UseMutationOptions<any, DefaultError, any>>;
  mute?: boolean;
};

export type IResult = Pick<
  IParentResult["IAuthenticationRefreshResult"],
  "jwt"
>;

export function action(props: IProps) {
  return useMutation<IResult, DefaultError, IRequest>({
    mutationKey: [`${route}/authentication/refresh`],
    mutationFn: async (mutationFunctionProps: IRequest) => {
      const previous = readAuthenticationTokens();
      const browserSession = previous.sessionId;
      if (!browserSession)
        throw new Error("Session expired. Please sign in again.");
      try {
        const result = await api.authenticationRefresh({
          ...mutationFunctionProps,
          options: {
            ...mutationFunctionProps.options,
            headers: saturateHeaders(mutationFunctionProps.options?.headers),
          },
          host: clientHost,
          browserSession,
          onUnauthorized: () => clearAuthenticationTokens(previous),
        });

        if (
          !persistAuthenticationTokens(
            { jwt: result.jwt, sessionId: browserSession },
            previous,
          )
        ) {
          throw new DOMException("Session changed", "AbortError");
        }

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
        name: `${route}/authentication/refresh`,
        props: {},
        timestamp: Date.now(),
        requestId: createId(),
      });

      return data;
    },
    ...props?.reactQueryOptions,
  });
}
