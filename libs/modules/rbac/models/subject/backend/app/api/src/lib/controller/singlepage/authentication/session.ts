import type { Context } from "hono";
import { deleteCookie, getCookie, setCookie } from "hono/cookie";
import { decode } from "hono/jwt";
import { resolveCorsOrigin } from "@sps/backend-utils";
import {
  API_CORS_ALLOWED_ORIGINS,
  NEXT_PUBLIC_HOST_SERVICE_URL,
} from "@sps/shared-utils";
import { route } from "@sps/rbac/models/subject/sdk/model";

const prefix = "rbac.subject.refresh.";
const path = `${route}/authentication`;

interface ISessionTokens {
  jwt: string;
  refresh: string;
}

// A browser must explicitly select its cookie. A permissive CORS default
// must never grant arbitrary sites permission to change a browser session.
export function browserSession(c: Context) {
  c.header("Cache-Control", "no-store");
  const id = c.req.header("X-SPS-Session");
  const origin = c.req.header("Origin");
  const site = c.req.header("Sec-Fetch-Site");
  if (id === undefined && origin === undefined && site === undefined) {
    return undefined;
  }

  const trusted =
    origin !== undefined
      ? API_CORS_ALLOWED_ORIGINS.trim()
        ? resolveCorsOrigin(origin) === origin
        : origin === new URL(NEXT_PUBLIC_HOST_SERVICE_URL).origin
      : site === "same-origin";

  if (!trusted || !id || !/^[a-z0-9]{24}$/.test(id)) {
    throw new Error("Permission error. Invalid browser session request");
  }
  return id;
}

export function readRefreshCookie(c: Context, id: string) {
  const token = getCookie(c, prefix + id);
  if (!token) {
    throw new Error("Authentication error. No session");
  }
  return token;
}

export function removeRefreshCookie(c: Context, id: string) {
  deleteCookie(c, prefix + id, { path, httpOnly: true, sameSite: "Lax" });
}

export function sessionResponse(
  c: Context,
  id: string | undefined,
  { jwt, refresh }: ISessionTokens,
) {
  if (!id) {
    return c.json({ data: { jwt, refresh } }, 201);
  }

  // This token was just signed by the session service. Use its own deadline
  // so guest and account lifetimes follow the effective Startup configuration.
  const { exp } = decode(refresh).payload;
  if (typeof exp !== "number") {
    throw new Error("Configuration error. Missing refresh expiry");
  }
  const url = new URL(c.req.url);
  const local = ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
  // Only retire cookies present when a new login began. A late refresh
  // must never delete or replace another login's cookie.
  if (!getCookie(c, prefix + id)) {
    for (const name of Object.keys(getCookie(c))) {
      if (
        name.startsWith(prefix) &&
        /^[a-z0-9]{24}$/.test(name.slice(prefix.length))
      )
        removeRefreshCookie(c, name.slice(prefix.length));
    }
  }
  setCookie(c, prefix + id, refresh, {
    path,
    httpOnly: true,
    secure:
      !local ||
      url.protocol === "https:" ||
      c.req.header("Origin")?.startsWith("https://") === true,
    sameSite: "Lax",
    expires: new Date(exp * 1000),
  });
  return c.json({ data: { jwt } }, 201);
}
