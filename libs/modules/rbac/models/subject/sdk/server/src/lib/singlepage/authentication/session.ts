import type { NextRequestOptions } from "@sps/shared-utils";

export interface IBrowserSession {
  browserSession: string;
}

export interface IBrowserResult {
  jwt: string;
}

export function sessionRequest(
  props: { browserSession?: string },
  options: NextRequestOptions,
): NextRequestOptions {
  if (props.browserSession === undefined) return options;
  const headers = new Headers(options.headers);
  headers.set("X-SPS-Session", props.browserSession);
  return {
    ...options,
    credentials: "include",
    redirect: "error",
    cache: "no-store",
    headers,
  };
}

// Keep a legacy API's JSON pair out of the browser cache during rollout.
export function sessionResult(
  props: { browserSession?: string },
  result: IBrowserResult,
) {
  return props.browserSession === undefined ? result : { jwt: result.jwt };
}
