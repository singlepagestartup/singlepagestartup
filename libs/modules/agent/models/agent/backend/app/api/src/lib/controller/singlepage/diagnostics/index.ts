import type { Context } from "hono";
import { getHttpErrorType } from "@sps/backend-utils";
import { HTTPException } from "hono/http-exception";
import type { Service } from "../../../service";

export class Handler {
  constructor(private readonly service: Service) {}

  async execute(c: Context): Promise<Response> {
    try {
      const result = await this.service.purgeExpiredDiagnostics();
      return c.json({ data: { ok: true, skipped: !result } });
    } catch (error) {
      const { status, message, details } = getHttpErrorType(error);
      throw new HTTPException(status, { message, cause: details });
    }
  }
}
