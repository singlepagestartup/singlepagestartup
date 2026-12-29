import { getHttpErrorType } from "@sps/backend-utils";
import type { Context } from "hono";
import { z } from "zod";
import { HTTPException } from "hono/http-exception";

export async function customerWorkInput<T extends z.ZodRawShape>(
  c: Context,
  schema: z.ZodObject<T>,
) {
  const raw = await c.req.json().catch(() => null);
  const body = z.record(z.string(), z.unknown()).parse(raw);
  const { id: _actorId, ...scope } = c.req.param();
  for (const key of Object.keys(scope)) {
    if (key in body)
      throw new HTTPException(422, {
        message: "Validation error. Specify identifiers in the path",
      });
  }
  return schema.strict().parse({ ...body, ...scope });
}

export function customerWorkFailure(error: unknown): never {
  if (error instanceof HTTPException) throw error;
  if (error instanceof z.ZodError)
    throw new HTTPException(422, {
      message: "Validation error. Invalid customer work parameters",
    });
  const { status, message, details } = getHttpErrorType(error);
  throw new HTTPException(status, { message, cause: details });
}
