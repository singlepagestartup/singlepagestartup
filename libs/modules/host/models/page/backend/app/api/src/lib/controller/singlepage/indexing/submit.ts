import type { Context } from "hono";
import { HTTPException } from "hono/http-exception";
import { indexingSubmitSchema } from "@sps/host/models/page/sdk/model";
import { PRIVATE_RESPONSE_CONTEXT_KEY } from "@sps/shared-utils";
import type { Service } from "../../../service/singlepage/indexing/submit";

export class Handler {
  constructor(protected readonly operation: Service) {}
  async execute(c: Context): Promise<Response> {
    c.set(PRIVATE_RESPONSE_CONTEXT_KEY, true);
    c.header("Cache-Control", "private, no-store");
    c.header("X-Robots-Tag", "noindex");
    const input = indexingSubmitSchema.safeParse(
      await c.req.json().catch((error) => {
        if (error instanceof HTTPException) throw error;
        return null;
      }),
    );
    if (!input.success)
      throw new HTTPException(400, {
        message: "Validation error. Invalid indexing request",
      });
    try {
      const data = await this.operation.execute(input.data);
      return c.json({ data });
    } catch {
      throw new HTTPException(503, {
        message: "Internal error. Indexing submit unavailable",
      });
    }
  }
}
