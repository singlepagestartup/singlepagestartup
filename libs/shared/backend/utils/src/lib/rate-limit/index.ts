import type { IAtomicStore } from "../kv-operation";
import { Context } from "hono";
import { HTTPException } from "hono/http-exception";
import { routePath } from "hono/route";
import { createHash } from "node:crypto";
import { KV_COMMAND_TIMEOUT_MS } from "@sps/shared-utils";
import { util as logger } from "../logger";
import { requestDiagnostics } from "../request-diagnostics";

/**
 * The part of the KV provider a limiter uses. `@sps/providers-kv` depends on
 * this package for its logger, so the provider is handed in, not imported.
 */
export interface IRateLimitStoreProvider extends Partial<IAtomicStore> {
  incr: (props: {
    prefix: string;
    key: string;
    options?: { ttl?: number };
  }) => Promise<number>;
  get: (props: { prefix: string; key: string }) => Promise<string | null>;
}

/**
 * Minimal logging surface, so a test can pass a recorder instead of the
 * backend logger.
 */
export interface IRateLimiterLogger {
  info: (...args: any[]) => void;
  warn: (...args: any[]) => void;
}

export interface IRateLimiterOptions {
  /** An explicit shared store overrides the default process-local counters. */
  storeProvider?: IRateLimitStoreProvider;
  maxKeysPerWindow?: number;
  timeoutMs?: number;
  logIntervalMs?: number;
  logger?: IRateLimiterLogger;
  now?: () => number;
  failureMode?: "open" | "closed";
}

export interface IRateLimitWindow {
  /** Namespace of the counter, such as `rate-limit:operator-secret`. */
  prefix: string;
  /** What is counted inside the namespace: a client address or an account. */
  key: string;
  /** Attempts allowed in one window. */
  limit: number;
  windowInSeconds: number;
}

export interface IRateLimitAttempts {
  attempts: number;
  limited: boolean;
  firstExceeded?: boolean;
  retryAfterInSeconds: number;
}

export interface IRateLimiter {
  /** Spends one attempt and reports the window after it. */
  count: (window: IRateLimitWindow) => Promise<IRateLimitAttempts | undefined>;
  /** Reports the window without spending an attempt. */
  read: (window: IRateLimitWindow) => Promise<IRateLimitAttempts | undefined>;
}

/**
 * How long the limiter stays quiet after reporting that the store failed.
 * While Redis is down every limited request would otherwise log its own line.
 */
export const DEFAULT_RATE_LIMITER_LOG_INTERVAL_MS = 60_000;

/** Expected admission refusal: the limiter logs transitions, not every refusal. */
export class RateLimitError extends HTTPException {
  constructor(status: 429 | 503) {
    const message =
      status === 429
        ? "Too many requests. Try again later"
        : "Request admission unavailable. Try again later";
    super(status, { message });
  }
}

/** Account identifiers can come from form data. Keep only a fixed-size digest. */
export function rateLimitKey(key: string) {
  return createHash("sha256").update(key).digest("base64url");
}

interface ICounterWindow {
  end: number;
  counts: Map<string, number>;
  overflow: number;
}

function localLimiter(options: IRateLimiterOptions): IRateLimiter {
  const capacity = options.maxKeysPerWindow ?? 10_000;
  if (!Number.isSafeInteger(capacity) || capacity < 1) {
    throw new Error("Invalid rate limit capacity");
  }
  const now = options.now ?? (() => Date.now());
  // Prefix and duration come from the configured rules, never from request data.
  const windows = new Map<string, ICounterWindow>();

  async function check(rule: IRateLimitWindow, spend: boolean) {
    const at = now();
    const duration = Math.max(1, Math.floor(rule.windowInSeconds)) * 1000;
    const end = (Math.floor(at / duration) + 1) * duration;
    const scope = rule.prefix + ":" + duration;
    let window = windows.get(scope);
    if (window?.end !== end) {
      window = { end, counts: new Map(), overflow: 0 };
      windows.set(scope, window);
      // One timer per active rule, including when traffic stops.
      setTimeout(
        () => {
          if (windows.get(scope)?.end === end && now() >= end) {
            windows.delete(scope);
          }
        },
        end - at + 1,
      ).unref();
    }
    const key = rateLimitKey(rule.key);
    const previous = window.counts.get(key);
    // New identities share the remaining overflow budget. Never evict a block.
    const overflow = previous === undefined && window.counts.size >= capacity;
    const attempts =
      (overflow ? window.overflow : (previous ?? 0)) + Number(spend);
    if (spend) {
      if (overflow) window.overflow = attempts;
      else window.counts.set(key, attempts);
    }
    return {
      attempts,
      limited: attempts > rule.limit,
      firstExceeded: spend && attempts === rule.limit + 1,
      retryAfterInSeconds: Math.max(1, Math.ceil((end - at) / 1000)),
    };
  }
  return {
    count: (rule) => check(rule, true),
    read: (rule) => check(rule, false),
  };
}

/** Local updates complete synchronously before another request can spend a slot.
 * Projects injecting a shared store retain its deadline and outage policy.
 */
export function createRateLimiter(
  options: IRateLimiterOptions = {},
): IRateLimiter {
  const { storeProvider } = options;
  if (!storeProvider) return localLimiter(options);
  const timeoutMs = options.timeoutMs ?? KV_COMMAND_TIMEOUT_MS;
  const logIntervalMs =
    options.logIntervalMs ?? DEFAULT_RATE_LIMITER_LOG_INTERVAL_MS;
  const log = options.logger ?? logger;
  const now = options.now ?? (() => Date.now());

  let lastReportedAt: number | undefined;
  let suppressedFailures = 0;
  let isDegraded = false;
  let retryStoreAt = 0;

  function reportFailure(error: unknown): void {
    const timestamp = now();

    if (
      isDegraded &&
      lastReportedAt !== undefined &&
      timestamp - lastReportedAt < logIntervalMs
    ) {
      suppressedFailures += 1;
      return;
    }

    const reason = error instanceof Error ? error.message : String(error);
    const suppressed = suppressedFailures
      ? ` (${suppressedFailures} similar failures suppressed)`
      : "";

    isDegraded = true;
    lastReportedAt = timestamp;
    suppressedFailures = 0;

    const action = options.failureMode === "closed" ? "refused" : "let through";
    log.warn(
      `Rate limit store unavailable, requests are ${action}: ${reason}${suppressed}`,
    );
  }

  function reportRecovery(): void {
    if (!isDegraded) {
      return;
    }

    isDegraded = false;
    retryStoreAt = 0;
    lastReportedAt = undefined;
    suppressedFailures = 0;

    log.info("Rate limit store available again.");
  }

  async function withinDeadline<T>(execute: () => Promise<T>): Promise<T> {
    let timer: ReturnType<typeof setTimeout> | undefined;

    try {
      const pending = execute();
      // The losing member of the race must not surface as an unhandled
      // rejection once the deadline has answered the caller.
      pending.catch(() => undefined);

      return await Promise.race([
        pending,
        new Promise<never>((_, reject) => {
          timer = setTimeout(
            () => reject(new Error(`timed out after ${timeoutMs}ms`)),
            timeoutMs,
          );
        }),
      ]);
    } finally {
      if (timer) {
        clearTimeout(timer);
      }
    }
  }

  function locate(window: IRateLimitWindow, at: number) {
    const windowInSeconds = Math.max(1, Math.floor(window.windowInSeconds));
    const windowMs = windowInSeconds * 1000;
    const index = Math.floor(at / windowMs);

    return {
      windowInSeconds,
      key: `${window.key}:${index}`,
      retryAfterInSeconds: Math.max(
        1,
        Math.ceil(((index + 1) * windowMs - at) / 1000),
      ),
    };
  }

  function handleFailure(error: unknown): undefined {
    reportFailure(error);
    if (options.failureMode === "closed") {
      retryStoreAt = now() + 1000;
      throw new RateLimitError(503);
    }
    return undefined;
  }

  return {
    async count(window) {
      if (options.failureMode === "closed" && now() < retryStoreAt) {
        throw new RateLimitError(503);
      }
      const at = now();
      const located = locate(window, at);

      try {
        const attempts = await withinDeadline(() =>
          storeProvider.incr({
            prefix: window.prefix,
            key: located.key,
            options: { ttl: located.windowInSeconds },
          }),
        );

        reportRecovery();

        return {
          attempts,
          limited: attempts > window.limit,
          firstExceeded: attempts === window.limit + 1,
          retryAfterInSeconds: located.retryAfterInSeconds,
        };
      } catch (error) {
        return handleFailure(error);
      }
    },

    async read(window) {
      const at = now();
      const located = locate(window, at);

      try {
        const value = await withinDeadline(() =>
          storeProvider.get({
            prefix: window.prefix,
            key: located.key,
          }),
        );
        const attempts = Number(value) || 0;

        reportRecovery();

        return {
          attempts,
          limited: attempts > window.limit,
          retryAfterInSeconds: located.retryAfterInSeconds,
        };
      } catch (error) {
        return handleFailure(error);
      }
    },
  };
}

/**
 * Refuses a request whose window is over its budget: 429 with `Retry-After`
 * set to the seconds left in the window. The header is set on the context
 * before the throw, so the exception filter's response carries it. Nothing
 * happens for a window within budget or one the store could not report.
 */
export function assertWithinRateLimit(
  c: Context,
  attempts?: IRateLimitAttempts,
  details?: { scope: string; subjectId?: string; address?: string },
): void {
  if (!attempts?.limited) {
    return;
  }

  c.header("Retry-After", String(attempts.retryAfterInSeconds));

  c.header("Cache-Control", "no-store");
  if (attempts.firstExceeded) {
    logger.warn({
      event: "rate_limit.exceeded",
      ...details,
      requestId: requestDiagnostics(c).requestId,
      method: c.req.method,
      route: routePath(c, -1) || "<unmatched>",
      retryAfterInSeconds: attempts.retryAfterInSeconds,
    });
  }
  throw new RateLimitError(429);
}
