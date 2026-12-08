"use client";

import { route, clientHost } from "@sps/rbac/models/subject/sdk/model";
import {
  DefaultError,
  useMutation,
  useQueryClient,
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
  clearRejectedAccessToken,
  persistAuthenticationTokens,
} from "../persist-authentication-tokens";

const rejectedVisitorSession =
  /^Authentication error\. (Invalid token(?: type)?|Token expired|Token revoked|No subject provided in the token|Subject not found|The visitor session is unavailable)$/i;

export type IProps = {
  reactQueryOptions?: Partial<UseMutationOptions<any, DefaultError, any>>;
};

export type IResult =
  IParentResult["IAuthenticationEmailAndPasswordRegistrationResult"];

export function action(props: IProps) {
  const queryClient = useQueryClient();

  return useMutation<
    IResult,
    DefaultError,
    IParentProps["IAuthenticationEmailAndPasswordRegistrationProps"]
  >({
    mutationKey: [`${route}/authentication/email-and-password/registration`],
    mutationFn: async (
      mutationFunctionProps: IParentProps["IAuthenticationEmailAndPasswordRegistrationProps"],
    ) => {
      const headers = new Headers(
        saturateHeaders(mutationFunctionProps.options?.headers),
      );
      const authorization = headers.get("Authorization");
      const register = () =>
        api.authenticationEmailAndPasswordRegistration({
          ...mutationFunctionProps,
          options: {
            ...mutationFunctionProps.options,
            headers: Object.fromEntries(headers),
          },
          host: clientHost,
          // Registration can fail with 401 for reasons other than the visitor token.
          onUnauthorized: () => undefined,
        });

      try {
        const result = await register().catch((error: unknown) => {
          if (
            !authorization ||
            !(error instanceof Error) ||
            !("status" in error) ||
            error.status !== 401 ||
            !rejectedVisitorSession.test(error.message)
          ) {
            throw error;
          }

          // The API rejected the optional visitor session before creating an account.
          clearRejectedAccessToken(authorization);
          headers.delete("Authorization");
          return register();
        });

        persistAuthenticationTokens(result);
        await queryClient.resetQueries();

        return result;
      } catch (error: any) {
        toast.error(error.message);

        throw error;
      }
    },
    onSuccess(data) {
      globalActionsStore.getState().addAction({
        type: "mutation",
        name: `${route}/authentication/email-and-password/registration`,
        props: this,
        result: data,
        timestamp: Date.now(),
        requestId: createId(),
      });

      return data;
    },
    ...props?.reactQueryOptions,
  });
}
