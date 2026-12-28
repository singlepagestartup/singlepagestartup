import type { Context } from "hono";
import type { Service } from "../../../service/singlepage/provider-connections/rotate-store";
import { actorId, providerFailure, providerBody } from "./input";
import { z } from "zod";
import { providerRotateBody } from "@sps/rbac/models/subject/sdk/model/src/lib/provider-connections";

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
      const input = await providerBody(c, providerRotateBody);
      const result = await this.service.execute(actor, {
        ...input,
        storeId,
        agentSubjectId,
        connectionId,
      });
      return c.json({ data: { id: result.id } });
    } catch (error) {
      providerFailure(error);
    }
  }
}
