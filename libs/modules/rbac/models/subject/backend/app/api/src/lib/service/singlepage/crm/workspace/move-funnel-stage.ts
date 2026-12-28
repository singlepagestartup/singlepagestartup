import type { Service as Workspace } from "./index";
import type { ICrmWorkspaceInputs } from "@sps/rbac/models/subject/sdk/model";
export class Service {
  constructor(protected readonly workspace: Workspace) {}
  async execute(
    actorId: string,
    funnel: ICrmWorkspaceInputs["moveFunnelStage"],
  ) {
    const { storeId } = funnel;
    await this.workspace.access(actorId, storeId);
    const saved =
      await this.workspace.subject.modules.ecommerce.storesToCrmModuleFunnels.edit(
        { kind: "move-funnel-stage", funnel },
        actorId,
        {
          validateStage: () =>
            this.workspace.lockFunnelAccess(actorId, storeId),
        },
      );
    return { kind: "move-funnel-stage" as const, data: saved };
  }
}
