import {
  PUBLIC_REVALIDATE_SECONDS,
  type NextRequestOptions,
} from "@sps/shared-utils";
import { cache } from "react";

interface IGuestEntry {
  body: string;
  expiresAt: number;
}

// React owns the lifetime of this map. A separate render, even in the same
// process, gets a fresh map. Only confirmed guest bodies can resolve a read.
const renderReads = cache(() => new Map<string, Promise<IGuestEntry>>());

/** Cache one confirmed guest response. Lists and their detail reads have independent tags. */
export async function readNext(url: string, options: NextRequestOptions) {
  const headers = new Headers(options.headers);
  const tag = headers.get("X-SPS-Query-Tag");
  const ttl =
    typeof options.next.revalidate === "number"
      ? Math.min(options.next.revalidate, PUBLIC_REVALIDATE_SECONDS)
      : undefined;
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
  const reads = renderReads();
  const key = JSON.stringify([url, tag, ttl, options.next.tags]);
  const existing = reads.get(key);
  const pending = existing ?? load();
  if (!existing) reads.set(key, pending);
  try {
    // If the first read was denied or private, every waiter needs its own response.
    const entry = await (existing ? existing.catch(() => load()) : pending);
    if (options.signal?.aborted) options.signal.throwIfAborted();
    // Next can serve stale data during background renewal. Never extend the
    // API's registration lifetime when the replacement is a denial or error.
    if (entry.expiresAt <= Date.now()) {
      reads.delete(key);
      return bypass ?? request();
    }
    return new Response(entry.body, {
      headers: { "Content-Type": "application/json" },
    });
  } catch (error) {
    if (reads.get(key) === pending) reads.delete(key);
    if (bypass) return bypass;
    throw error;
  }
}
