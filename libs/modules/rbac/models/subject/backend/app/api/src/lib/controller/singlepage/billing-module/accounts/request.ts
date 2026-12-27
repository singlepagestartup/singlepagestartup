import type { Context } from "hono";
import { HTTPException } from "hono/http-exception";
import { getHttpErrorType } from "@sps/backend-utils";
import { z } from "zod";
import type { Service } from "../../../../service";
export abstract class WalletRequest {
  constructor(protected readonly service: Service) {}

  protected async respond<T>(
    c: Context,
    schema: z.ZodType<T>,
    run: (actorId: string, input: T) => Promise<unknown>,
  ) {
    c.header("Cache-Control", "private, no-store");
    c.header("X-SPS-SKIP-ACTION-LOGGER", "1");
    try {
      const { id, ...path } = c.req.param();
      const actorId = z.uuid().toLowerCase().parse(id);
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
      const parsed = schema.safeParse({ ...path, ...fields });
      if (!parsed.success) {
        throw new HTTPException(400, { message: "Invalid wallet input" });
      }
      const data = await run(actorId, parsed.data);
      return c.json({ data });
    } catch (error) {
      if (error instanceof HTTPException) {
        throw error;
      }
      const failure = getHttpErrorType(error);
      throw new HTTPException(failure.status, {
        cause: error,
        message:
          failure.status >= 500
            ? "Wallet operation unavailable"
            : failure.message,
      });
    }
  }
}
