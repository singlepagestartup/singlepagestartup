import { getHttpErrorType } from "@sps/backend-utils";
import type { Context } from "hono";
import { HTTPException } from "hono/http-exception";
import { z } from "zod";

export function orderWorkIds(c: Context) {
  return {
    actorId: z.uuid().parse(c.get("signedInSubjectId")),
    orderId: z.uuid().parse(c.req.param("orderId")),
  };
}

export function orderArtifactIds(c: Context) {
  return {
    ...orderWorkIds(c),
    artifactId: z.uuid().parse(c.req.param("artifactId")),
  };
}

export function orderWorkError(error: unknown): never {
  if (error instanceof HTTPException) throw error;
  if (error instanceof z.ZodError) {
    throw new HTTPException(422, {
      message: "Validation error. Invalid order work parameters",
    });
  }
  const { status, message, details } = getHttpErrorType(error);
  throw new HTTPException(status, { message, cause: details });
}
