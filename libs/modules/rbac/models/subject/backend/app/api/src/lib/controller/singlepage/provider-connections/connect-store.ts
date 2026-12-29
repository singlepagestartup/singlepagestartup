import type { Context } from "hono";
import type { Service } from "../../../service/singlepage/provider-connections/connect-store";
import { actorId, providerFailure, providerBody } from "./input";
import { z } from "zod";
import { providerConnectBody } from "@sps/rbac/models/subject/sdk/model/src/lib/provider-connections";

export class Handler {
  constructor(protected readonly service: Service) {}
  async execute(c: Context): Promise<Response> {
    c.header("X-SPS-SKIP-ACTION-LOGGER", "1");
    c.header("Cache-Control", "private, no-store");
    try {
      const actor = actorId(c);
      const storeId = z.uuid().parse(c.req.param("storeId"));
      const agentSubjectId = z.uuid().parse(c.req.param("agentSubjectId"));
      const input = await providerBody(c, providerConnectBody);
      const result = await this.service.execute(actor, {
        ...input,
        storeId,
        agentSubjectId,
      });
      return c.json({ data: { id: result.id } });
    } catch (error) {
      providerFailure(error);
    }
  }
}
