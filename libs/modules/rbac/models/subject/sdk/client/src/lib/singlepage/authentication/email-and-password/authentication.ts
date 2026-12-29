"use client";

import { route, clientHost } from "@sps/rbac/models/subject/sdk/model";
import {
  DefaultError,
  useMutation,
  useQueryClient,
  UseMutationOptions,
} from "@tanstack/react-query";
import { resetSessionQueries } from "@sps/shared-frontend-client-api";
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
};

export type IResult = Pick<
  IParentResult["IAuthenticationEmailAndPasswordAuthenticationResult"],
  "jwt"
>;

export function action(props: IProps) {
  const queryClient = useQueryClient();

  return useMutation<
    IResult,
    DefaultError,
    IParentProps["IAuthenticationEmailAndPasswordAuthenticationProps"]
  >({
    mutationKey: [`${route}/authentication/email-and-password/authentication`],
    mutationFn: async (
      mutationFunctionProps: IParentProps["IAuthenticationEmailAndPasswordAuthenticationProps"],
    ) => {
      try {
        const result = await beginBrowserSession((browserSession) =>
          api.authenticationEmailAndPasswordAuthentication({
            ...mutationFunctionProps,
            options: {
              ...mutationFunctionProps.options,
              headers: saturateHeaders(mutationFunctionProps.options?.headers),
            },
            host: clientHost,
            browserSession,
          }),
        );
        await resetSessionQueries(queryClient);

        return result;
      } catch (error: any) {
        if (error.name === "AbortError") throw error;
        toast.error(error.message);

        throw error;
      }
    },
    onSuccess(data) {
      globalActionsStore.getState().addAction({
        type: "mutation",
        name: `${route}/authentication/email-and-password/authentication`,
        props: {},
        timestamp: Date.now(),
        requestId: createId(),
      });

      return data;
    },
    ...props?.reactQueryOptions,
  });
}
