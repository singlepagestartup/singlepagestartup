export const NEXT_PUBLIC_API_SERVICE_WS_URL =
  process.env["NEXT_PUBLIC_API_SERVICE_WS_URL"] || "ws://localhost:4000";
export const NEXT_PUBLIC_API_SERVICE_URL =
  process.env["NEXT_PUBLIC_API_SERVICE_URL"] ||
  process.env["API_SERVICE_URL"] ||
  "http://localhost:4000";
export const API_SERVICE_URL =
  process.env["API_SERVICE_URL"] || "http://localhost:4000";
/**
 * Payment providers the API accepts, comma-separated (issue #302). Payment
 * creation and provider webhooks both refuse a provider that is not an entry.
 * `dummy` marks an invoice paid without a payment provider, so the default
 * leaves it out; a project that runs without real payments lists it.
 */
export const ALLOWED_BILLING_SERVICE_PROVIDERS =
  process.env["ALLOWED_BILLING_SERVICE_PROVIDERS"] ||
  "stripe,0xprocessing,payselection,cloudpayments,tiptoppay";
export const API_SERVICE_PORT = Number(process.env["API_SERVICE_PORT"]) || 4000;
export const NEXT_PUBLIC_HOST_SERVICE_URL =
  process.env["NEXT_PUBLIC_HOST_SERVICE_URL"] || "http://localhost:3000";
export const HOST_SERVICE_URL =
  process.env["HOST_SERVICE_URL"] || "http://localhost:3000";
/**
 * Shared by apps.api and apps.host (issue #315). The API sends it with every
 * call to the host's revalidation route, and the host refuses a call without
 * it. No default: an absent value refuses every call instead of admitting
 * every caller.
 */
export const HOST_SERVICE_REVALIDATION_SECRET =
  process.env["HOST_SERVICE_REVALIDATION_SECRET"];
export const STALE_TIME =
  Number(process.env["NEXT_PUBLIC_STALE_TIME"]) || 60 * 1000;
export const REVALIDATE: number | undefined =
  Number(process.env["NEXT_PUBLIC_REVALIDATE"]) || undefined;

export const DATABASE_HOST = `${process.env["DATABASE_HOST"] || process.env["POSTGRES_HOST"] || "localhost"}`;
export const DATABASE_PORT = parseInt(
  `${process.env["DATABASE_PORT"] || "5432"}`,
);
export const DATABASE_NAME = `${process.env["DATABASE_NAME"] || process.env["POSTGRES_DATABASE"] || "sps"}`;
export const DATABASE_USERNAME = process.env["DATABASE_USERNAME"] || "";
export const DATABASE_PASSWORD = process.env["DATABASE_PASSWORD"] || "";
export const DATABASE_NO_SSL = process.env["DATABASE_NO_SSL"];
export const DATABASE_URL = `postgres://${DATABASE_USERNAME}:${DATABASE_PASSWORD}@${DATABASE_HOST}:${DATABASE_PORT}/${DATABASE_NAME}`;

const DEFAULT_DATABASE_OPTIONS = {
  host: DATABASE_HOST,
  port: DATABASE_PORT,
  user: DATABASE_USERNAME,
  password: DATABASE_PASSWORD,
  database: DATABASE_NAME,
};

export const DATABASE_OPTIONS = DATABASE_NO_SSL
  ? DEFAULT_DATABASE_OPTIONS
  : {
      ...DEFAULT_DATABASE_OPTIONS,
      ssl: true,
    };

/**
 * Cache service environment variables
 */
export const KV_PROVIDER: "redis" | "vercel-kv" =
  process.env["KV_PROVIDER"] === "redis" ? "redis" : "vercel-kv";
export const KV_HOST = process.env["KV_HOST"] || "localhost";
export const KV_PORT = Number(process.env["KV_PORT"]) || 80;
export const KV_SSL = process.env["KV_SSL"] || "true";
export const KV_TTL = Number(process.env["KV_TTL"]) || 30;
export const KV_URL = process.env["KV_URL"]?.replace("redis://", "rediss://");
export const KV_USERNAME = process.env["KV_USERNAME"] || "default";
export const KV_PASSWORD = process.env["KV_PASSWORD"];
export const KV_REST_API_URL = process.env["KV_REST_API_URL"];
export const KV_REST_API_TOKEN = process.env["KV_REST_API_TOKEN"];
export const KV_REST_API_READ_ONLY_TOKEN =
  process.env["KV_REST_API_READ_ONLY_TOKEN"];
/**
 * Bounds for the shared KV client (issue #233). A cache lookup must never
 * outlive the request it is supposed to speed up: `KV_COMMAND_TIMEOUT_MS` is
 * the per-command deadline, `KV_CONNECT_TIMEOUT_MS` the connection deadline,
 * and `KV_MAX_RETRIES_PER_REQUEST` how many times a queued command is resent
 * across reconnects before it is failed. Raise them only when a project
 * knowingly prefers waiting over serving an uncached response.
 */
export const KV_COMMAND_TIMEOUT_MS =
  Number(process.env["KV_COMMAND_TIMEOUT_MS"]) || 250;
export const KV_CONNECT_TIMEOUT_MS =
  Number(process.env["KV_CONNECT_TIMEOUT_MS"]) || 2000;
export const KV_MAX_RETRIES_PER_REQUEST =
  Number(process.env["KV_MAX_RETRIES_PER_REQUEST"]) || 1;
/**
 * Whether a command issued while the connection is down waits for the
 * reconnect (issue #233). The default is off: the command fails at once and
 * the caller falls back. Set it to `true` to absorb short reconnects instead;
 * `KV_COMMAND_TIMEOUT_MS` still applies to a queued command, so the wait
 * stays bounded either way.
 */
export const KV_ENABLE_OFFLINE_QUEUE =
  process.env["KV_ENABLE_OFFLINE_QUEUE"] === "true";
/** Coalesce concurrent commands in one socket write, without waiting for a batch to fill. */
export const KV_ENABLE_AUTO_PIPELINING =
  process.env["KV_ENABLE_AUTO_PIPELINING"] !== "false";
/**
 * Admission cap for the HTTP response cache (issue #233). Responses larger
 * than this are served but never stored, so one unbounded collection read
 * cannot be multiplied across cache generations and query variants.
 */
export const HTTP_CACHE_MAX_ENTRY_BYTES =
  Number(process.env["HTTP_CACHE_MAX_ENTRY_BYTES"]) || 1024 * 1024;

/** Per API process. Set TTL to zero to verify every read in PostgreSQL. */
const publicReadTtl = Number(process.env["PUBLIC_READ_CACHE_TTL_MS"] ?? 30_000);
const publicReadLimit = Number(
  process.env["PUBLIC_READ_CACHE_MAX_SIZE"] ?? 10_000,
);
export const PUBLIC_READ_CACHE_TTL_MS =
  Number.isSafeInteger(publicReadTtl) && publicReadTtl > 0 ? publicReadTtl : 0;
export const PUBLIC_READ_CACHE_MAX_SIZE =
  Number.isSafeInteger(publicReadLimit) && publicReadLimit > 0
    ? publicReadLimit
    : 10_000;

/**
 * SEO metadata
 */
export const NEXT_PUBLIC_HOST_METADATA_TITLE =
  process.env["NEXT_PUBLIC_HOST_METADATA_TITLE"] || "Single Page Startup";
export const NEXT_PUBLIC_HOST_METADATA_DESCRIPTION =
  process.env["NEXT_PUBLIC_HOST_METADATA_DESCRIPTION"] ||
  "The fastest way to create service oriented Next.js project.";
export const NEXT_PUBLIC_HOST_METADATA_ICON =
  process.env["NEXT_PUBLIC_HOST_METADATA_ICON"] || "/images/favicon.svg";
export const NEXT_PUBLIC_HOST_METADATA_KEYWORDS =
  process.env["NEXT_PUBLIC_HOST_METADATA_KEYWORDS"] ||
  "nextjs,startup,sps,singlepagestartup,nx";

export const MIDDLEWARE_LOGGER = process.env["MIDDLEWARE_LOGGER"];
export const MIDDLEWARE_HTTP_CACHE = process.env["MIDDLEWARE_HTTP_CACHE"];

export const BUG_SERVICE_TELEGRAM_BOT_TOKEN =
  process.env["BUG_SERVICE_TELEGRAM_BOT_TOKEN"];
export const BUG_SERVICE_TELEGRAM_CHAT_ID =
  process.env["BUG_SERVICE_TELEGRAM_CHAT_ID"];
export const BUG_SERVICE_PROJECT = process.env["BUG_SERVICE_PROJECT"];
/**
 * How long the exception filter remembers a reported failure (issue #314). A
 * 5xx reaches the bug chat once per status, method and matched route pattern
 * within this window, so a burst of one failure sends one message and a failure
 * that persists is reported again after the window passes.
 */
const reportWindow = Number(
  process.env["BUG_SERVICE_REPORT_WINDOW_IN_SECONDS"],
);
export const BUG_SERVICE_REPORT_WINDOW_IN_SECONDS =
  Number.isSafeInteger(reportWindow) &&
  reportWindow > 0 &&
  reportWindow <= 86400
    ? reportWindow
    : 300;

export const ADMIN_BASE_PATH = process.env["ADMIN_BASE_PATH"] || "/admin";
