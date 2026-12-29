"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { IComponentPropsExtended } from "./interface";
import {
  AUTHENTICATION_STORAGE_EVENT,
  api,
  clearAuthenticationTokens,
  readAuthenticationTokens,
  removeLegacyAuthenticationStorage,
} from "@sps/rbac/models/subject/sdk/client";
import { decodeToken } from "react-jwt";
import { cn } from "@sps/shared-frontend-client-utils";
import { AUTHORIZATION_REJECTED_EVENT } from "@sps/shared-utils";
import { usePathname, useSearchParams } from "next/navigation";

type IAuthenticationJwtPayload = {
  exp?: number;
  iat?: number;
  subject?: { id: string };
};

function decodeAuthenticationToken<T extends object>(token?: string) {
  if (!token) {
    return null;
  }

  return decodeToken<T>(token);
}

function isAuthenticationTokenValid(
  token: { exp?: number } | null,
  now: number,
) {
  return typeof token?.exp === "number" && token.exp * 1000 > now;
}

export function Component(props: IComponentPropsExtended) {
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const [seconds, setSeconds] = useState(new Date().getTime());
  const [session, setSession] =
    useState<ReturnType<typeof readAuthenticationTokens>>();
  const jwtCookie = session?.jwt;
  const lastAuthActionRef = useRef<string | null>(null);

  const refresh = api.authenticationRefresh({
    mute: true,
  });
  const init = api.authenticationInit({
    reactQueryOptions: {
      enabled: false,
    },
  });
  const tokenDecoded = useMemo(
    () => decodeAuthenticationToken<IAuthenticationJwtPayload>(jwtCookie),
    [jwtCookie],
  );
  // `oauthExchange` is the marker the callback leaves when the code travels in
  // the cookie; `code` is only present while RBAC_OAUTH_EXCHANGE_CODE_IN_QUERY
  // is on. Either way the exchange must not race an anonymous session.
  const isOAuthCallbackPending =
    pathname?.includes("/rbac/subject/authentication/select-method") &&
    (Boolean(searchParams.get("oauthExchange")) ||
      Boolean(searchParams.get("code")) ||
      Boolean(searchParams.get("oauthError")));

  const me = api.authenticationMe({
    subjectId: tokenDecoded?.subject?.id,
    reactQueryOptions: {
      enabled:
        !isOAuthCallbackPending &&
        Boolean(tokenDecoded?.subject?.id) &&
        isAuthenticationTokenValid(tokenDecoded, seconds),
      retry: false,
    },
  });

  useEffect(() => {
    removeLegacyAuthenticationStorage();
    const sync = () => setSession(readAuthenticationTokens());
    const retry = () => {
      lastAuthActionRef.current = null;
      sync();
    };
    sync();
    window.addEventListener(AUTHENTICATION_STORAGE_EVENT, sync);
    window.addEventListener("storage", sync);
    window.addEventListener("focus", retry);
    window.addEventListener("online", retry);
    return () => {
      window.removeEventListener(AUTHENTICATION_STORAGE_EVENT, sync);
      window.removeEventListener("storage", sync);
      window.removeEventListener("focus", retry);
      window.removeEventListener("online", retry);
    };
  }, []);

  useEffect(() => {
    if (!jwtCookie || isOAuthCallbackPending) return;
    const verify = () => {
      // Several readers can reject the same session at once. Share the
      // pending check instead of restarting it for every response.
      if (jwtCookie === readAuthenticationTokens().jwt)
        void me.refetch({ cancelRefetch: false });
    };
    window.addEventListener(AUTHORIZATION_REJECTED_EVENT, verify);
    return () =>
      window.removeEventListener(AUTHORIZATION_REJECTED_EVENT, verify);
  }, [jwtCookie, me.refetch, isOAuthCallbackPending]);

  useEffect(() => {
    if (!session || isOAuthCallbackPending) return;
    if (isAuthenticationTokenValid(tokenDecoded, seconds)) {
      lastAuthActionRef.current = null;
      return;
    }

    // Cookies expire without a storage event. Another tab may already have
    // renewed while this tab was asleep.
    const current = readAuthenticationTokens();
    if (current.jwt !== session.jwt || current.revision !== session.revision) {
      setSession(current);
      return;
    }

    const key = session.revision ?? "initial";
    if (
      lastAuthActionRef.current === key ||
      refresh.isPending ||
      init.isFetching
    )
      return;
    lastAuthActionRef.current = key;
    if (session.sessionId) {
      refresh.mutate({});
    } else if (session.jwt) {
      clearAuthenticationTokens(session);
    } else {
      void init.refetch();
    }
  }, [
    session,
    isOAuthCallbackPending,
    tokenDecoded,
    seconds,
    refresh.isPending,
    refresh.mutate,
    init.isFetching,
    init.refetch,
  ]);

  useEffect(() => {
    const interval = setInterval(() => setSeconds(Date.now()), 1000);

    return () => {
      clearInterval(interval);
    };
  }, []);

  return (
    <div
      data-variant={props.variant}
      className={cn("w-full flex flex-col", props.className)}
    ></div>
  );
}
