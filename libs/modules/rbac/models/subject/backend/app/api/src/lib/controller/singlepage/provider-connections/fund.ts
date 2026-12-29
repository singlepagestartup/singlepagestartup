import type { Context } from "hono";
import type { Service } from "../../../service/singlepage/provider-connections/fund";
import { actorId, providerFailure, providerBody } from "./input";
import { z } from "zod";
import { providerFundBody } from "@sps/rbac/models/subject/sdk/model/src/lib/provider-connections";

export class Handler {
  constructor(protected readonly service: Service) {}
  async execute(c: Context): Promise<Response> {
    c.header("X-SPS-SKIP-ACTION-LOGGER", "1");
    c.header("Cache-Control", "private, no-store");
    try {
      const actor = actorId(c);
      const storeId = z.uuid().parse(c.req.param("storeId"));
      const connectionId = z.uuid().parse(c.req.param("connectionId"));
      const executionId = z.uuid().parse(c.req.param("executionId"));
      const taskId = z.uuid().parse(c.req.param("taskId"));
      const input = await providerBody(c, providerFundBody);
      const result = await this.service.execute(actor, {
        ...input,
        storeId,
        connectionId,
        executionId,
        taskId,
      });
      return c.json({ data: { id: result.id } });
    } catch (error) {
      providerFailure(error);
    }
  }
}
