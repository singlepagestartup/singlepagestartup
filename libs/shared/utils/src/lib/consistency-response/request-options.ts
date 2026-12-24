import type { NextRequestOptions } from "../types";
import { PUBLIC_REVALIDATE_SECONDS } from "../constants/consistency";

/** A finite, identity-specific Next entry; private reads always reach the API. */
export async function consistencyRequestOptions(
  url: string,
  options: NextRequestOptions,
): Promise<NextRequestOptions> {
  const headers = new Headers(
    options.headers as ConstructorParameters<typeof Headers>[0],
  );
  headers.delete("X-SPS-Query-Tag");
  headers.set("X-SPS-Consistency", "1");
  const privateRead =
    headers.has("Authorization") ||
    headers.has("Cookie") ||
    headers.has("X-RBAC-SECRET-KEY");
  const noStore =
    privateRead ||
    (options.cache !== undefined &&
      !["default", "force-cache"].includes(options.cache)) ||
    options.next?.cache === "no-store" ||
    options.next?.revalidate === 0 ||
    /(?:no-store|no-cache)/i.test(headers.get("Cache-Control") || "") ||
    "window" in globalThis;
  if (noStore) {
    return { ...options, headers, cache: "no-store", next: { revalidate: 0 } };
  }
  // The legacy tuple included an operator slot even for guests. Keep new
  // per-record tags distinct while those broad registrations are retained.
  const identity = JSON.stringify([
    url,
    headers.get("Accept-Language"),
    headers.get("Accept"),
  ]);
  const hash = await globalThis.crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(identity),
  );
  const tag =
    "sps:q:" +
    Array.from(new Uint8Array(hash), (v) =>
      v.toString(16).padStart(2, "0"),
    ).join("");
  headers.set("X-SPS-Query-Tag", tag);
  return {
    ...options,
    headers,
    next: {
      ...options.next,
      revalidate: Math.min(
        options.next?.revalidate ?? PUBLIC_REVALIDATE_SECONDS,
        PUBLIC_REVALIDATE_SECONDS,
      ),
      tags: [...new Set([...(options.next?.tags || []), tag])],
    },
  };
}
