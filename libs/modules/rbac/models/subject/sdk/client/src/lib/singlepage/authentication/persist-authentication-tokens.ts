"use client";

import { createId } from "@paralleldrive/cuid2";
import Cookies from "js-cookie";
import { authorization } from "@sps/shared-frontend-client-utils";

export const AUTHENTICATION_STORAGE_EVENT = "sps-rbac-auth-storage-change";

const sessionKey = "rbac.subject.session";

interface ISessionState {
  jwt?: string;
  sessionId?: string;
  revision?: string;
}

interface IProps {
  jwt: string;
  sessionId: string;
}

// Temporary upgrade cleanup. Never read or exchange the old credential.
export function removeLegacyAuthenticationStorage() {
  try {
    localStorage.removeItem("rbac.subject.refresh");
  } catch {
    // Storage can be disabled independently for each origin.
  }
  try {
    if (
      sessionStorage.getItem("global-actions-store")?.includes('"refresh":')
    ) {
      sessionStorage.removeItem("global-actions-store");
    }
  } catch {
    // A diagnostic snapshot must not prevent sign-in.
  }
}

function notify(sessionId?: string) {
  // Neither value authenticates a request. Advance the revision even on
  // logout from an empty session and on renewal of the same cookie.
  try {
    localStorage.setItem(sessionKey, `${sessionId ?? ""}.${createId()}`);
  } catch {
    // The access cookie still works until expiry.
  }
  window.dispatchEvent(new Event(AUTHENTICATION_STORAGE_EVENT));
}

export function readAuthenticationTokens(): ISessionState {
  let revision: string | undefined;
  try {
    revision = localStorage.getItem(sessionKey) ?? undefined;
  } catch {
    // No persistent selector means no automatic renewal.
  }
  return {
    jwt: Cookies.get("rbac.subject.jwt"),
    sessionId: revision?.split(".")[0] || undefined,
    revision,
  };
}

function isCurrentSession(previous: ISessionState) {
  const current = readAuthenticationTokens();
  return (
    current.revision === previous.revision &&
    (current.jwt === previous.jwt || (!current.jwt && !!previous.sessionId))
  );
}

export function persistAuthenticationTokens(
  props: IProps,
  previous?: ISessionState,
) {
  if (previous && !isCurrentSession(previous)) return false;

  let expires: Date | undefined;

  try {
    const parsedJwt = authorization.parseJwt(props.jwt) as { exp?: number };

    if (typeof parsedJwt?.exp === "number") {
      expires = new Date(parsedJwt.exp * 1000);
    }
  } catch {
    expires = undefined;
  }

  Cookies.set("rbac.subject.jwt", props.jwt, {
    path: "/",
    sameSite: "strict",
    ...(expires ? { expires } : {}),
    ...(typeof window !== "undefined" && window.location.protocol === "https:"
      ? { secure: true }
      : {}),
  });

  notify(props.sessionId);
  return true;
}

export async function beginBrowserSession(
  request: (browserSession: string) => Promise<{ jwt: string }>,
) {
  const previous = readAuthenticationTokens();
  const sessionId = createId();
  const { jwt } = await request(sessionId);
  if (!persistAuthenticationTokens({ jwt, sessionId }, previous)) {
    throw new DOMException("Session changed", "AbortError");
  }
  return { jwt };
}

export function clearRejectedAccessToken(authorization: string | null) {
  const jwt = Cookies.get("rbac.subject.jwt");
  if (jwt && authorization === `Bearer ${jwt}`) {
    removeAuthenticationCookie();
    notify(readAuthenticationTokens().sessionId);
  }
}

function removeAuthenticationCookie() {
  Cookies.remove("rbac.subject.jwt", {
    path: "/",
  });
  Cookies.remove("rbac.subject.jwt");
}

export function clearAuthenticationTokens(previous?: ISessionState) {
  if (previous && !isCurrentSession(previous)) return false;
  removeAuthenticationCookie();
  notify();
  return true;
}
