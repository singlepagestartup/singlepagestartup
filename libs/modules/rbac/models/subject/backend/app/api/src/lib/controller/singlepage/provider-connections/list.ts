import type { Context } from "hono";
import type { Service } from "../../../service/singlepage/provider-connections/list";
import { actorId, providerFailure } from "./input";
import { z } from "zod";

export class Handler {
  constructor(protected readonly service: Service) {}
  async execute(c: Context): Promise<Response> {
    c.header("X-SPS-SKIP-ACTION-LOGGER", "1");
    c.header("Cache-Control", "private, no-store");
    try {
      const actor = actorId(c);
      const storeId = z.uuid().parse(c.req.param("storeId"));
      const { before } = z
        .strictObject({ before: z.uuid().optional() })
        .parse(c.req.query());
      const result = await this.service.execute(actor, { storeId, before });
      return c.json({ data: result });
    } catch (error) {
      providerFailure(error);
    }
  }
}
