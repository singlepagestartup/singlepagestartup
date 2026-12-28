import { z } from "zod";
import type { Context } from "hono";
import type { Service } from "../../../../../../../../../../service/singlepage/ecommerce-module/store/id/crm-module/funnel/id/stage/id/delete";
import { storeActor, storeRequestError } from "../../../../../../input";
import { storeDeleteFunnelStageSchema } from "@sps/rbac/models/subject/sdk/model";

export class Handler {
  constructor(protected readonly operation: Service) {}
  async execute(c: Context): Promise<Response> {
    try {
      const actorId = storeActor(c);
      if ((await c.req.text()).length)
        throw new Error("Validation error. Send the revision in the query");
      const { expectedRevision, targetStageId } = z
        .object({
          expectedRevision: z
            .string()
            .regex(/^[1-9]\d*$/)
            .transform(Number),
          targetStageId: storeDeleteFunnelStageSchema.shape.targetStageId,
        })
        .strict()
        .parse(c.req.query());
      const input = storeDeleteFunnelStageSchema.parse({
        storeId: c.req.param("storeId")?.toLowerCase(),
        funnelId: c.req.param("funnelId")?.toLowerCase(),
        stageId: c.req.param("stageId"),
        expectedRevision,
        targetStageId,
      });
      const data = await this.operation.execute(actorId, input);
      return c.json({ data });
    } catch (error) {
      storeRequestError(error);
    }
  }
}
