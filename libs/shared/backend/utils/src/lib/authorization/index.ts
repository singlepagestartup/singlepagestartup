import { Context } from "hono";

/**
 * Reads the subject JWT from a request's `Authorization` header, with or
 * without the `Bearer ` prefix.
 *
 * Only this header authenticates a normal request. The API uses the
 * HttpOnly refresh cookie exclusively for session renewal.
 */
export function util(c: Context) {
  return c.req.header("Authorization")?.replace(/^Bearer\s+/i, "");
}
