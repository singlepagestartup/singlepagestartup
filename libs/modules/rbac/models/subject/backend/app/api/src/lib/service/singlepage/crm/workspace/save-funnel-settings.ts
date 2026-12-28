import type { Service as Workspace } from "./index";
import type { ICrmWorkspaceInputs } from "@sps/rbac/models/subject/sdk/model";
export class Service {
  constructor(protected readonly workspace: Workspace) {}
  async execute(
    actorId: string,
    funnel: ICrmWorkspaceInputs["saveFunnelSettings"],
  ) {
    const { storeId } = funnel;
    const options = await this.workspace.options(actorId, storeId, false);
    const saved =
      await this.workspace.subject.modules.ecommerce.storesToCrmModuleFunnels.edit(
        { kind: "save-funnel-settings", funnel },
        actorId,
        {
          validateStage: async (definition, previous) => {
            await this.workspace.lockFunnelAccess(actorId, funnel.storeId);
            this.workspace.validateFunnelStages(
              definition,
              previous,
              options,
              previous.kind,
            );
          },
        },
      );
    return { kind: "save-funnel-settings" as const, data: saved };
  }
}
