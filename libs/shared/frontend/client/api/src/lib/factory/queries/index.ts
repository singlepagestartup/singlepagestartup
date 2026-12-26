"use client";

import { toast } from "sonner";
import type { NextRequestOptions } from "@sps/shared-utils";
import {
  authorization,
  saturateHeaders,
} from "@sps/shared-frontend-client-utils";
import { requestLimiter } from "../../request-limmiter";

interface IReadProps<T> {
  host: string;
  route: string;
  options?: Partial<NextRequestOptions>;
  silent?: boolean;
  silentErrorStatuses?: readonly number[];
  cb?: (data: T) => void;
}

export function readQuery<T>(
  props: IReadProps<T>,
  read: (options: Partial<NextRequestOptions>) => Promise<T>,
) {
  return async (context?: { signal: AbortSignal }): Promise<T> => {
    const callerSignal = props.options?.signal;
    const signal =
      callerSignal && context?.signal
        ? AbortSignal.any([callerSignal, context.signal])
        : (callerSignal ?? context?.signal);
    try {
      const jwt = document.cookie
        .split("; ")
        .find((cookie) => cookie.startsWith("rbac.subject.jwt="))
        ?.split("=")[1];
      const expiry = jwt && authorization.parseJwt(jwt)?.exp;
      if (expiry && expiry * 1000 < Date.now()) {
        await new Promise((resolve) => setTimeout(resolve, 1000));
      }

      return await requestLimiter.run(async () => {
        // A logout can cancel this read while it waits for a slot. Never
        // send a queued request under the next visitor's credentials.
        signal?.throwIfAborted();
        const data = await read({
          ...props.options,
          headers: saturateHeaders(props.options?.headers),
          ...(signal && { signal }),
        });
        signal?.throwIfAborted();
        if (data !== undefined) props.cb?.(data);
        return data;
      });
    } catch (error) {
      const status = (error as { status?: number } | null)?.status;
      // responsePipe already delegates 401 to the session owner. Keep the
      // rejection for cache reconciliation without a toast for each endpoint.
      if (
        signal?.aborted ||
        props.silent ||
        status === 401 ||
        status === 404 ||
        (status !== undefined && props.silentErrorStatuses?.includes(status))
      )
        throw error;

      const networkError =
        error instanceof TypeError && /fetch|network/i.test(error.message);
      const message = error instanceof Error ? error.message : String(error);
      toast.error(networkError ? "Connection error" : message, {
        id: `api-read:${props.host}${props.route}`,
        ...(networkError
          ? { description: "Couldn’t reach the server. Try again." }
          : {}),
      });
      throw error;
    }
  };
}
