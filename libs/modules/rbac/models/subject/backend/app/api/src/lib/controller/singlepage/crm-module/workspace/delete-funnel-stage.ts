import type { Context } from "hono";
import { crmWorkspaceInputs } from "@sps/rbac/models/subject/sdk/model";
import type { Service } from "../../../../service/singlepage/crm/workspace";
import { workspaceActor, workspaceError } from "./input";
import { z } from "zod";
export class Handler {
  constructor(protected readonly service: Service) {}
  async execute(c: Context): Promise<Response> {
    try {
      const actorId = workspaceActor(c);
      if ((await c.req.text()).length)
        throw new Error("Validation error. Send the revision in the query");
      const { expectedRevision, targetStageId } = z
        .object({
          expectedRevision: z
            .string()
            .regex(/^[1-9]\d*$/)
            .transform(Number),
          targetStageId:
            crmWorkspaceInputs.deleteFunnelStage.shape.targetStageId,
        })
        .strict()
        .parse(c.req.query());
      const input = crmWorkspaceInputs.deleteFunnelStage.parse({
        storeId: c.req.param("storeId")?.toLowerCase(),
        funnelId: c.req.param("funnelId")?.toLowerCase(),
        stageId: c.req.param("stageId"),
        expectedRevision,
        targetStageId,
      });
      const data = await this.service.deleteFunnelStage(actorId, input);
      return c.json({ data });
    } catch (error) {
      workspaceError(error);
    }
  }
}
