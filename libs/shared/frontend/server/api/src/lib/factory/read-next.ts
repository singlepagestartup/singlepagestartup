import type { NextRequestOptions } from "@sps/shared-utils";

/** Cache one confirmed guest response. Lists and their detail reads have independent tags. */
export async function readNext(url: string, options: NextRequestOptions) {
  const headers = new Headers(options.headers);
  const tag = headers.get("X-SPS-Query-Tag");
  const ttl = options.next.revalidate;
  const origin: NextRequestOptions = {
    ...options,
    headers,
    cache: "no-store",
    next: { revalidate: 0 },
  };
  const request = () => fetch(url, origin);

  // Unknown headers may change the principal or representation outside the query identity.
  if (
    !process.env.HOST_SERVICE_REVALIDATION_SECRET ||
    !tag ||
    !/^sps:q:[a-f0-9]{64}$/.test(tag) ||
    !ttl ||
    ttl < 1 ||
    options.cache === "no-store" ||
    (options.method && options.method !== "GET") ||
    [...headers.keys()].some(
      (key) =>
        ![
          "accept",
          "accept-language",
          "x-sps-consistency",
          "x-sps-query-tag",
        ].includes(key),
    )
  ) {
    return request();
  }

  const { unstable_cache } = await import("next/cache");
  // A denial or a response without complete Consistency coverage must reach
  // responsePipe unchanged. Returning it from the callback would cache it.
  let bypass: Response | undefined;
  const load = unstable_cache(
    async () => {
      const response = await request();
      if (
        response.status !== 200 ||
        response.redirected ||
        response.headers.has("Set-Cookie") ||
        response.headers.get("X-SPS-Public-Cache") !== "1" ||
        !response.headers.get("X-SPS-Consistency")
      ) {
        bypass = response;
        throw new Error("Uncacheable guest response");
      }
      return {
        body: await response.text(),
        expiresAt: Date.now() + ttl * 1000,
      };
    },
    [tag, String(ttl)],
    { revalidate: ttl, tags: options.next.tags },
  );
  try {
    const entry = await load();
    // Next can serve stale data during background renewal. Never extend the
    // API's registration lifetime when the replacement is a denial or error.
    if (entry.expiresAt <= Date.now()) return request();
    return new Response(entry.body, {
      headers: { "Content-Type": "application/json" },
    });
  } catch (error) {
    if (bypass) return bypass;
    throw error;
  }
}
