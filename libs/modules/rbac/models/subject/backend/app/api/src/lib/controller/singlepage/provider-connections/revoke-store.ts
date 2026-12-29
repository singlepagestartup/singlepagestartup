import type { Context } from "hono";
import type { Service } from "../../../service/singlepage/provider-connections/revoke-store";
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
      const connectionId = z.uuid().parse(c.req.param("connectionId"));
      const { expectedVersion } = z
        .strictObject({ expectedVersion: z.uuid() })
        .parse(c.req.query());
      if ((await c.req.text()).trim())
        throw new Error("Validation error. Do not send a revocation body");
      const result = await this.service.execute(actor, {
        storeId,
        agentSubjectId,
        connectionId,
        expectedVersion,
      });
      return c.json({ data: { id: result.id } });
    } catch (error) {
      providerFailure(error);
    }
  }
}
