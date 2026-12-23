export const RBAC_COOKIE_SESSION_SECRET =
  process.env["RBAC_COOKIE_SESSION_SECRET"];
export const RBAC_COOKIE_SESSION_EXPIRATION_SECONDS =
  process.env["RBAC_COOKIE_SESSION_EXPIRATION_SECONDS"] || "3600"; // 1 hour
export const RBAC_COOKIE_SESSION_NAME =
  process.env["RBAC_COOKIE_SESSION_NAME"] || "rbac_ce_sn";
export const RBAC_SECRET_KEY = process.env["RBAC_SECRET_KEY"];
export const RBAC_SESSION_LIFETIME_IN_SECONDS =
  Number(process.env["RBAC_SESSION_LIFETIME_IN_SECONDS"]) || Number("3600"); // 1 hour
export const RBAC_JWT_TOKEN_LIFETIME_IN_SECONDS =
  Number(process.env["RBAC_JWT_TOKEN_LIFETIME_IN_SECONDS"]) ||
  Number(process.env["NEXT_PUBLIC_RBAC_JWT_TOKEN_LIFETIME_IN_SECONDS"]) ||
  Number("3600"); // 1 hour
export const RBAC_ANONYMOUS_JWT_REFRESH_TOKEN_LIFETIME_IN_SECONDS =
  Number(process.env["RBAC_ANONYMOUS_JWT_REFRESH_TOKEN_LIFETIME_IN_SECONDS"]) ||
  Number("2419200"); // 28 days
export const RBAC_JWT_REFRESH_TOKEN_LIFETIME_IN_SECONDS =
  Number(process.env["RBAC_JWT_REFRESH_TOKEN_LIFETIME_IN_SECONDS"]) ||
  Number("86400"); // 1 day
export const RBAC_ANONYMOUS_SUBJECT_ACTIVITY_INTERVAL_IN_SECONDS =
  Number(process.env["RBAC_ANONYMOUS_SUBJECT_ACTIVITY_INTERVAL_IN_SECONDS"]) ||
  Number("3600"); // 1 hour
export const RBAC_ANONYMOUS_SUBJECT_RETENTION_IN_SECONDS =
  Number(process.env["RBAC_ANONYMOUS_SUBJECT_RETENTION_IN_SECONDS"]) ||
  Number("2592000"); // 30 days
export const RBAC_ANONYMOUS_SUBJECT_CLEANUP_BATCH_SIZE =
  Number(process.env["RBAC_ANONYMOUS_SUBJECT_CLEANUP_BATCH_SIZE"]) ||
  Number("500");
export const RBAC_JWT_SECRET = process.env["RBAC_JWT_SECRET"];
export const WALLET_CONNECT_PROJECT_ID =
  process.env["NEXT_PUBLIC_WALLET_CONNECT_PROJECT_ID"] || "";

export const RBAC_OAUTH_GOOGLE_CLIENT_ID =
  process.env["RBAC_OAUTH_GOOGLE_CLIENT_ID"] || "";
export const RBAC_OAUTH_GOOGLE_CLIENT_SECRET =
  process.env["RBAC_OAUTH_GOOGLE_CLIENT_SECRET"] || "";
export const RBAC_OAUTH_GOOGLE_REDIRECT_URI =
  process.env["RBAC_OAUTH_GOOGLE_REDIRECT_URI"] || "";
export const RBAC_OAUTH_SUCCESS_REDIRECT_PATH =
  process.env["RBAC_OAUTH_SUCCESS_REDIRECT_PATH"] || "/";
export const RBAC_OAUTH_STATE_LIFETIME_IN_SECONDS =
  Number(process.env["RBAC_OAUTH_STATE_LIFETIME_IN_SECONDS"]) || 600;
export const RBAC_OAUTH_EXCHANGE_LIFETIME_IN_SECONDS =
  Number(process.env["RBAC_OAUTH_EXCHANGE_LIFETIME_IN_SECONDS"]) || 120;
/**
 * Compatibility knob for one release. The exchange code is a session-granting
 * credential, so it now travels in an HttpOnly cookie instead of the redirect
 * query string. A deployment whose API and host sit on different registrable
 * domains never receives that cookie on the `SameSite=Lax` exchange POST, and
 * sets this to `true` until the two are brought onto one site.
 */
export const RBAC_OAUTH_EXCHANGE_CODE_IN_QUERY =
  process.env["RBAC_OAUTH_EXCHANGE_CODE_IN_QUERY"] === "true";

export const RBAC_RATE_LIMIT_ENABLED =
  process.env["RBAC_RATE_LIMIT_ENABLED"] !== "false";

/** Per API process. Zero disables optional, version-checked RBAC reads. */
const readTtl = Number(process.env["RBAC_READ_CACHE_TTL_MS"] ?? 30000);
export const RBAC_READ_CACHE_TTL_MS =
  process.env["MIDDLEWARE_HTTP_CACHE"] === "true" &&
  Number.isSafeInteger(readTtl) &&
  readTtl > 0
    ? readTtl
    : 0;
export const RBAC_RATE_LIMIT_WINDOW_IN_SECONDS =
  Number(process.env["RBAC_RATE_LIMIT_WINDOW_IN_SECONDS"]) || 60;
/** No forwarding headers are trusted on a direct API installation. */
export const RBAC_RATE_LIMIT_TRUSTED_PROXY_CIDRS = (
  process.env["RBAC_RATE_LIMIT_TRUSTED_PROXY_CIDRS"] || ""
)
  .split(",")
  .map((value) => value.trim())
  .filter(Boolean);
export const RBAC_RATE_LIMIT_CREDENTIAL_ATTEMPTS_PER_ADDRESS =
  Number(process.env["RBAC_RATE_LIMIT_CREDENTIAL_ATTEMPTS_PER_ADDRESS"]) || 20;
export const RBAC_RATE_LIMIT_CREDENTIAL_ATTEMPTS_PER_ACCOUNT =
  Number(process.env["RBAC_RATE_LIMIT_CREDENTIAL_ATTEMPTS_PER_ACCOUNT"]) || 10;
export const RBAC_RATE_LIMIT_PASSWORD_FAILURES_PER_HOUR =
  Number(process.env["RBAC_RATE_LIMIT_PASSWORD_FAILURES_PER_HOUR"]) || 50;
export const RBAC_RATE_LIMIT_SESSION_ATTEMPTS_PER_ADDRESS =
  Number(process.env["RBAC_RATE_LIMIT_SESSION_ATTEMPTS_PER_ADDRESS"]) || 60;
export const RBAC_RATE_LIMIT_OPERATOR_SECRET_FAILURES_PER_ADDRESS =
  Number(process.env["RBAC_RATE_LIMIT_OPERATOR_SECRET_FAILURES_PER_ADDRESS"]) ||
  10;

/** Only explicit API budgets add a shared counter check to every request. */
export const API_RATE_LIMIT_CONFIGURED = [
  process.env["API_RATE_LIMIT_BURST_PER_ADDRESS"],
  process.env["API_RATE_LIMIT_MINUTE_PER_ADDRESS"],
  process.env["API_RATE_LIMIT_BURST_PER_SUBJECT"],
  process.env["API_RATE_LIMIT_MINUTE_PER_SUBJECT"],
].some((value) => Boolean(value?.trim()));

/** Unspecified windows use these values when a project opts in. */
export const API_RATE_LIMIT_BURST_PER_ADDRESS =
  Number(process.env["API_RATE_LIMIT_BURST_PER_ADDRESS"]) || 100_000;
export const API_RATE_LIMIT_MINUTE_PER_ADDRESS =
  Number(process.env["API_RATE_LIMIT_MINUTE_PER_ADDRESS"]) || 600_000;
export const API_RATE_LIMIT_BURST_PER_SUBJECT =
  Number(process.env["API_RATE_LIMIT_BURST_PER_SUBJECT"]) || 20_000;
export const API_RATE_LIMIT_MINUTE_PER_SUBJECT =
  Number(process.env["API_RATE_LIMIT_MINUTE_PER_SUBJECT"]) || 120_000;

/** Lifetime of the single-use Sign-In with Ethereum message. */
export const RBAC_EVM_NONCE_LIFETIME_IN_SECONDS =
  Number(process.env["RBAC_EVM_NONCE_LIFETIME_IN_SECONDS"]) || 120;
export const RBAC_EVM_MAX_CLOCK_SKEW_IN_SECONDS =
  Number(process.env["RBAC_EVM_MAX_CLOCK_SKEW_IN_SECONDS"]) || 0;
/** Temporary compatibility for clients that still sign millisecond timestamps. */
export const RBAC_EVM_LEGACY_TIMESTAMP_MESSAGE =
  process.env["RBAC_EVM_LEGACY_TIMESTAMP_MESSAGE"] === "true";
export const RBAC_EVM_RPC_URL = process.env["RBAC_EVM_RPC_URL"] || "";
export const RBAC_EVM_RPC_TIMEOUT_IN_MILLISECONDS =
  Number(process.env["RBAC_EVM_RPC_TIMEOUT_IN_MILLISECONDS"]) || 5000;
