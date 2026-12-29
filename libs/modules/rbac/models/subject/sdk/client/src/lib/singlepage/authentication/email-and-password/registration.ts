"use client";

import { route, clientHost } from "@sps/rbac/models/subject/sdk/model";
import {
  type DefaultError,
  useMutation,
  useQueryClient,
  type UseMutationOptions,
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
import {
  clearRejectedAccessToken,
  persistAuthenticationTokens,
  readAuthenticationTokens,
} from "../persist-authentication-tokens";

const registrationPath = `${route}/authentication/email-and-password/registration`;
const rejectedVisitorSession =
  /^Authentication error\. (Invalid token(?: type)?|Token expired|Token revoked|No subject provided in the token|Subject not found|The visitor session is unavailable)$/i;

type TRegistrationProps =
  IParentProps["IAuthenticationEmailAndPasswordRegistrationProps"];
type TCodeProps =
  IParentProps["IAuthenticationEmailAndPasswordRegistrationCodeProps"];

export interface IProps {
  reactQueryOptions?: Partial<UseMutationOptions<any, DefaultError, any>>;
}

export interface ICodeProps {
  reactQueryOptions?: Partial<
    UseMutationOptions<ICodeResult, DefaultError, TCodeProps>
  >;
}

export type IResult = Pick<
  IParentResult["IAuthenticationEmailAndPasswordRegistrationResult"],
  "jwt"
>;
export type ICodeResult =
  IParentResult["IAuthenticationEmailAndPasswordRegistrationCodeResult"];

export function action(props: IProps) {
  const queryClient = useQueryClient();

  return useMutation<IResult, DefaultError, TRegistrationProps>({
    mutationKey: [registrationPath],
    gcTime: 0,
    mutationFn: async (registration) => {
      const previous = readAuthenticationTokens();
      const browserSession = createId();
      try {
        const result = await api.authenticationEmailAndPasswordRegistration({
          ...registration,
          options: {
            ...registration.options,
            headers: saturateHeaders(registration.options?.headers),
          },
          host: clientHost,
          browserSession,
          onUnauthorized: () => undefined,
        });

        registration.options?.signal?.throwIfAborted();
        const currentSession = readAuthenticationTokens();
        if (
          currentSession.jwt !== previous.jwt ||
          currentSession.revision !== previous.revision
        ) {
          const error = new Error(
            "The session changed. Request a new verification code.",
          );
          error.name = "RegistrationSessionChangedError";
          throw error;
        }

        persistAuthenticationTokens(
          { jwt: result.jwt, sessionId: browserSession },
          previous,
        );
        await resetSessionQueries(queryClient);

        globalActionsStore.getState().addAction({
          type: "mutation",
          name: registrationPath,
          props: {},
          timestamp: Date.now(),
          requestId: createId(),
        });
        return result;
      } catch (error) {
        if (error instanceof Error && !props.reactQueryOptions?.onError) {
          toast.error(error.message);
        }
        throw error;
      }
    },
    ...props.reactQueryOptions,
  });
}

export function requestCode(props: ICodeProps) {
  return useMutation<ICodeResult, DefaultError, TCodeProps>({
    mutationKey: [`${registrationPath}/code`],
    mutationFn: async (request) => {
      const headers = new Headers(saturateHeaders(request.options?.headers));
      const authorization = headers.get("Authorization");
      const send = () =>
        api.authenticationEmailAndPasswordRegistrationCode({
          ...request,
          options: { ...request.options, headers: Object.fromEntries(headers) },
          host: clientHost,
          onUnauthorized: () => undefined,
        });

      try {
        return await send();
      } catch (error) {
        if (
          !authorization ||
          request.data.purpose === "add-password" ||
          request.data.previousChallengeId ||
          !(error instanceof Error) ||
          !("status" in error) ||
          error.status !== 401 ||
          !rejectedVisitorSession.test(error.message)
        ) {
          throw error;
        }

        request.onUnauthorized?.();
        clearRejectedAccessToken(authorization);
        headers.delete("Authorization");
        return send();
      }
    },
    ...props.reactQueryOptions,
  });
}
