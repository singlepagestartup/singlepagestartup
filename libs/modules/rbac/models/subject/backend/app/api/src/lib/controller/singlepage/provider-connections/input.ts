import type { Context } from "hono";
import { HTTPException } from "hono/http-exception";
import { z } from "zod";
import { getHttpErrorType } from "@sps/backend-utils";

export function actorId(c: Context) {
  const id = c.get("signedInSubjectId");
  if (!id || id !== c.req.param("id"))
    throw new HTTPException(401, { message: "Sign in to manage agent keys" });
  return id as string;
}
export async function providerBody<T>(c: Context, schema: z.ZodType<T>) {
  const input = await c.req.json().catch(() => undefined);
  return z.strictObject({ data: schema }).parse(input).data as T;
}

export function providerFailure(error: unknown): never {
  if (error instanceof HTTPException) throw error;
  // Driver and schema errors can contain credentials.
  const status =
    error instanceof z.ZodError ? 422 : getHttpErrorType(error).status;
  throw new HTTPException(status, {
    message:
      status >= 500
        ? "Provider connection unavailable"
        : "Provider operation rejected",
  });
}
