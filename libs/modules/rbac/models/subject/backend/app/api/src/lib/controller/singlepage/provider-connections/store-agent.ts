import type { Context } from "hono";
import type { Service } from "../../../service/singlepage/provider-connections/store-agent";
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
      const agentSubjectId = z.uuid().parse(c.req.param("agentSubjectId"));
      const result = await this.service.execute(actor, {
        storeId,
        agentSubjectId,
      });
      return c.json({ data: result });
    } catch (error) {
      providerFailure(error);
    }
  }
}
