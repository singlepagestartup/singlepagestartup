import type { Context } from "hono";
import { HTTPException } from "hono/http-exception";
import { authorization, getHttpErrorType } from "@sps/backend-utils";
import { storefrontStoreSchema } from "@sps/rbac/models/subject/sdk/model";
import { z } from "zod";

export function storefrontScope(c: Context) {
  const subjectId = z.uuid().parse(c.req.param("id"));
  const store = storefrontStoreSchema.parse(c.req.param("store"));
  return {
    subjectId,
    options: {
      channel: "web" as const,
      storeId: store === "primary" ? undefined : store,
      senderAccessToken: authorization(c),
    },
  };
}

export async function assertEmptyBody(c: Context) {
  if ((await c.req.text()).trim())
    throw new Error(
      "Validation error. Use the identifiers in the storefront path",
    );
}

export function storefrontError(error: unknown): never {
  if (error instanceof HTTPException) throw error;
  if (error instanceof z.ZodError)
    throw new HTTPException(400, {
      message: "Validation error. Invalid storefront parameters",
    });
  const { status, message, details } = getHttpErrorType(error);
  throw new HTTPException(status, { message, cause: details });
}
