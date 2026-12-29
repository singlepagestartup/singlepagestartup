import type { Context } from "hono";
import { HTTPException } from "hono/http-exception";
import { getHttpErrorType } from "@sps/backend-utils";
import { z } from "zod";

export async function readWalletInput<T>(c: Context, schema: z.ZodType<T>) {
  c.header("X-SPS-SKIP-ACTION-LOGGER", "1");
  const { id, ...path } = c.req.param();
  const actor = z.uuid().toLowerCase().safeParse(id);
  if (!actor.success) {
    throw new HTTPException(400, { message: "Invalid account subject" });
  }
  const query = c.req.query();
  const read = c.req.method === "GET";
  if (
    read &&
    Object.values(c.req.queries()).some((values) => values?.length !== 1)
  ) {
    throw new HTTPException(400, {
      message: "Repeated wallet query parameter",
    });
  }
  const fields = read ? query : await c.req.json().catch(() => null);
  if (
    !fields ||
    typeof fields !== "object" ||
    Array.isArray(fields) ||
    (!read && Object.keys(query).length)
  ) {
    throw new HTTPException(400, { message: "Invalid wallet request" });
  }
  if (Object.keys(path).some((key) => Object.hasOwn(fields, key))) {
    throw new HTTPException(400, {
      message: "Wallet route parameters must appear only in the path",
    });
  }
  if (read && "limit" in fields && typeof fields.limit === "string") {
    fields.limit = Number(fields.limit);
  }
  if (read && "offset" in fields && typeof fields.offset === "string")
    fields.offset = Number(fields.offset);
  const parsed = schema.safeParse({ ...path, ...fields });
  if (!parsed.success) {
    throw new HTTPException(400, { message: "Invalid wallet input" });
  }
  return { actorId: actor.data, input: parsed.data };
}

export function walletRequestError(error: unknown): HTTPException {
  if (error instanceof HTTPException) {
    return error;
  }
  const failure = getHttpErrorType(error);
  return new HTTPException(failure.status, {
    cause: error,
    message:
      failure.status >= 500 ? "Wallet operation unavailable" : failure.message,
  });
}
