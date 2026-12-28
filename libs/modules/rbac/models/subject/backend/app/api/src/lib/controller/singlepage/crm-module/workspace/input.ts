import { getHttpErrorType } from "@sps/backend-utils";
import type { Context } from "hono";
import { HTTPException } from "hono/http-exception";
import { z } from "zod";

export function workspaceActor(c: Context): string {
  const actorId = c.get("signedInSubjectId");
  if (!actorId || actorId !== c.req.param("id")) {
    throw new HTTPException(401, {
      message: "Authentication error. Sign in as the workspace subject",
    });
  }
  return actorId;
}

export async function readWorkspaceInput<T extends z.ZodRawShape>(
  c: Context,
  schema: z.ZodObject<T>,
) {
  const raw: unknown = await c.req.json().catch(() => undefined);
  const { data } = z
    .object({ data: z.record(z.string(), z.unknown()) })
    .strict()
    .parse(raw);
  const { id: _actorId, ...scope } = c.req.param();
  for (const key of Object.keys(scope)) {
    if (key !== "stageId") scope[key] = scope[key].toLowerCase();
    if (key in data)
      throw new HTTPException(422, {
        message: "Validation error. Specify resource identifiers in the path",
      });
  }
  return schema.strict().parse({ ...data, ...scope });
}

export function workspaceError(error: unknown): never {
  if (error instanceof HTTPException) throw error;
  if (error instanceof z.ZodError)
    throw new HTTPException(422, {
      message: "Validation error. Invalid CRM workspace parameters",
    });
  const { status, message, details } = getHttpErrorType(error);
  throw new HTTPException(status, { message, cause: details });
}
