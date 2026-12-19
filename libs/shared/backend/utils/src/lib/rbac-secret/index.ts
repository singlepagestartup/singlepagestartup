import { createHmac, timingSafeEqual } from "node:crypto";
import type { Context } from "hono";
import { RBAC_SECRET_KEY } from "@sps/shared-utils";

/**
 * Reads the operator credential from a request's `X-RBAC-SECRET-KEY` header.
 *
 * The secret is a service credential: Telegram, the agents, the cron jobs and
 * the API's own loopback calls send it as this header. A cookie is never read,
 * so a browser never presents the secret by attaching a stored cookie.
 */
export function readRbacSecret(c: Context): string | undefined {
  return c.req.header("X-RBAC-SECRET-KEY");
}

// An observer may replay only the exact empty POST the producer signed.
export function signObserverPost(url: string) {
  if (!RBAC_SECRET_KEY) {
    throw new Error("Configuration error. RBAC secret key not found");
  }
  return createHmac("sha256", RBAC_SECRET_KEY)
    .update("sps.observer.post:")
    .update(url)
    .digest("hex");
}

export function validObserverPost(url: string, signature: string) {
  const expected = Buffer.from(signObserverPost(url));
  const provided = Buffer.from(signature);
  return (
    expected.length === provided.length && timingSafeEqual(expected, provided)
  );
}

interface IRbacSecretMatchOptions {
  configuredSecret: string | null | undefined;
}

/**
 * Compares a caller-supplied credential with the configured `RBAC_SECRET_KEY`
 * in constant time. Callers with a different configuration source, such as
 * the MCP HTTP service, can supply its current value explicitly.
 *
 * A deployment that configures no secret matches nobody: a guard standing on an
 * unset variable must refuse every caller rather than admit every caller.
 */
export function rbacSecretMatches(
  provided?: string | null,
  { configuredSecret }: IRbacSecretMatchOptions = {
    configuredSecret: RBAC_SECRET_KEY,
  },
): boolean {
  if (!configuredSecret || !provided) {
    return false;
  }

  const expected = Buffer.from(configuredSecret, "utf8");
  const candidate = Buffer.from(provided, "utf8");

  // timingSafeEqual throws on buffers of different sizes, so the length is
  // compared first and is the one bit this comparison cannot hide.
  return (
    expected.length === candidate.length && timingSafeEqual(expected, candidate)
  );
}
