import type { Context } from "hono";
import { HTTPException } from "hono/http-exception";
import { getHttpErrorType } from "@sps/backend-utils";
import { READ_ONLY_OPERATION_CONTEXT_KEY } from "@sps/shared-utils";
import {
  isWalletRead,
  walletCommandSchema,
} from "@sps/rbac/models/subject/sdk/model";
import { z } from "zod";
import type { Service } from "../../../../service";

export class Handler {
  constructor(private readonly service: Service) {}
  async execute(c: Context) {
    c.header("Cache-Control", "private, no-store");
    c.header("X-SPS-SKIP-ACTION-LOGGER", "1");
    try {
      const id = z.uuid().safeParse(c.req.param("id"));
      if (!id.success)
        throw new HTTPException(400, { message: "Invalid account subject" });
      const token = c.req
        .header("authorization")
        ?.match(/^Bearer (\S+)$/i)?.[1];
      const accounts = this.service.walletAccounts;
      if (c.req.method === "GET")
        return c.json({ data: await accounts.read(id.data, token) });
      const input = await c.req.json<{ data?: unknown }>().catch(() => null);
      const data = walletCommandSchema.safeParse(input?.data);
      if (!data.success)
        throw new HTTPException(400, { message: "Invalid wallet command" });
      if (isWalletRead(data.data)) c.set(READ_ONLY_OPERATION_CONTEXT_KEY, true);
      return c.json({
        data: await accounts.execute(id.data, token, data.data),
      });
    } catch (error) {
      if (error instanceof HTTPException) throw error;
      const failure = getHttpErrorType(error);
      throw new HTTPException(failure.status, {
        cause: failure.details,
        message:
          failure.status >= 500
            ? "Wallet operation unavailable"
            : failure.message,
      });
    }
  }
}
