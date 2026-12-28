import type { Service as Workspace } from "./index";
import type { ICrmWorkspaceInputs } from "@sps/rbac/models/subject/sdk/model";
export class Service {
  constructor(protected readonly workspace: Workspace) {}
  async execute(
    actorId: string,
    funnel: ICrmWorkspaceInputs["updateFunnelStage"],
  ) {
    const { storeId, stage } = funnel;
    const options = await this.workspace.options(actorId, storeId, false);
    const saved =
      await this.workspace.subject.modules.ecommerce.storesToCrmModuleFunnels.edit(
        { kind: "save-funnel-stage", funnel },
        actorId,
        {
          validateStage: async (definition, previous) => {
            await this.workspace.lockFunnelAccess(actorId, storeId);
            if (
              !previous.definition.stages.some((entry) => entry.id === stage.id)
            )
              throw new Error("Not Found error. The stage is unavailable");
            this.workspace.validateFunnelStages(
              definition,
              previous,
              options,
              previous.kind,
              stage.id,
            );
          },
        },
      );
    return { kind: "save-funnel-stage" as const, data: saved };
  }
}
