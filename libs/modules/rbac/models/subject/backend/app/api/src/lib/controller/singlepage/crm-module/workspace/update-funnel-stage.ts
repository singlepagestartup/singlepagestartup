import type { Context } from "hono";
import { crmWorkspaceInputs } from "@sps/rbac/models/subject/sdk/model";
import type { Service } from "../../../../service/singlepage/crm/workspace";
import { workspaceActor, readWorkspaceInput, workspaceError } from "./input";
export class Handler {
  constructor(protected readonly service: Service) {}
  async execute(c: Context): Promise<Response> {
    try {
      const actorId = workspaceActor(c);
      const { stageId, ...input } = await readWorkspaceInput(
        c,
        crmWorkspaceInputs.updateFunnelStage.extend({
          stageId: crmWorkspaceInputs.moveFunnelStage.shape.stageId,
        }),
      );
      if (input.stage.id !== stageId)
        throw new Error("Validation error. The stage must match the path");
      const data = await this.service.updateFunnelStage(actorId, input);
      return c.json({ data });
    } catch (error) {
      workspaceError(error);
    }
  }
}
