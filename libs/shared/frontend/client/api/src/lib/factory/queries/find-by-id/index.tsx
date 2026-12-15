"use client";

import { actions, IFindByIdProps } from "@sps/shared-frontend-api";
import { toast } from "sonner";
import { consistencyPrincipal } from "../../../consistency";
import { requestLimiter } from "../../../request-limmiter";
import {
  authorization,
  saturateHeaders,
} from "@sps/shared-frontend-client-utils";

export interface IQueryProps<T> {
  id: IFindByIdProps["id"];
  params?: IFindByIdProps["params"];
  options?: IFindByIdProps["options"];
  principalId?: string;
  silent?: boolean;
  host: string;
  route: string;
  cb?: (data: T | undefined) => void;
}

export function query<T>(props: IQueryProps<T>) {
  return async (context?: { signal: AbortSignal }): Promise<T | undefined> => {
    try {
      const cookies = document.cookie;

      const jwt = cookies
        .split("; ")
        .find((cookie) => cookie.startsWith("rbac.subject.jwt="))
        ?.split("=")[1];

      if (jwt) {
        const parsedJwt = authorization.parseJwt(jwt);

        if (
          parsedJwt?.["exp"] &&
          new Date(parsedJwt.exp * 1000).getTime() < new Date().getTime()
        ) {
          await new Promise((resolve) => {
            setTimeout(() => {
              resolve("");
            }, 1000);
          });
        }
      }

      return await requestLimiter.run(async () => {
        const headers = saturateHeaders(props.options?.headers);
        if (props.principalId !== undefined) {
          context?.signal.throwIfAborted();
          const bearer = new Headers(headers).get("Authorization");
          const principal = consistencyPrincipal(bearer?.slice(7) ?? "");
          if (
            !props.principalId ||
            (principal !== props.principalId &&
              !principal.startsWith(`${props.principalId}:`))
          )
            return undefined;
        }
        const res = await actions.findById<T>({
          id: props.id,
          host: props.host,
          route: props.route,
          params: props.params,
          options: {
            ...props.options,
            headers,
            ...(props.principalId !== undefined &&
              context && { signal: context.signal }),
          },
        });

        if (props.cb) {
          props.cb(res);
        }

        return res;
      });
    } catch (error: any) {
      if (props.silent || error.status === 404) {
        throw error;
      }

      const networkError =
        error instanceof TypeError && /fetch|network/i.test(error.message);
      toast.error(networkError ? "Connection error" : error.message, {
        id: `api-read:${props.host}${props.route}`,
        ...(networkError
          ? { description: "Couldn’t reach the server. Try again." }
          : {}),
      });

      throw error;
    }
  };
}
