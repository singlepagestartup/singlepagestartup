import type { Context } from "hono";
import { z } from "zod";
import { HTTPException } from "hono/http-exception";
import { getHttpErrorType } from "@sps/backend-utils";

export function catalogSubjectId(c: Context): string {
  const subjectId = c.get("signedInSubjectId");
  if (!subjectId)
    throw new HTTPException(401, {
      message: "Authentication error. Sign in to manage the catalog",
    });
  return subjectId;
}

export async function readCatalogInput(c: Context) {
  const subjectId = catalogSubjectId(c);
  const { id: _subject, ...resources } = c.req.param();
  const scope = z.record(z.string(), z.uuid().toLowerCase()).parse(resources);
  const body: unknown =
    c.req.method === "DELETE"
      ? undefined
      : await c.req.json().catch(() => undefined);
  if (c.req.method === "DELETE" && (await c.req.text()).trim()) {
    throw new Error("Validation error. Catalogue deletions have no body");
  }
  if (
    body &&
    typeof body === "object" &&
    Object.keys(body).some((key) => key in scope || key === "subjectId")
  ) {
    throw new Error("Validation error. Use resource identifiers from the path");
  }
  return {
    subjectId,
    ...scope,
    ...(body === undefined && c.req.method === "DELETE"
      ? {}
      : z.record(z.string(), z.unknown()).parse(body)),
  };
}

export function catalogError(error: unknown): never {
  if (error instanceof HTTPException) throw error;
  if (error instanceof z.ZodError)
    throw new HTTPException(422, {
      message: "Validation error. Invalid catalogue parameters",
    });
  const { status, message, details } = getHttpErrorType(error);
  throw new HTTPException(status, { message, cause: details });
}
