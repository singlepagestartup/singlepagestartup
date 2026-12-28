import type { Service as Workspace } from "./index";
import type { ICrmWorkspaceInputs } from "@sps/rbac/models/subject/sdk/model";
export class Service {
  constructor(protected readonly workspace: Workspace) {}
  async execute(
    actorId: string,
    funnel: ICrmWorkspaceInputs["deleteFunnelStage"],
  ) {
    const crm = this.workspace.subject.modules.crm;

    const { storeId } = funnel;
    await this.workspace.access(actorId, storeId);
    const saved =
      await this.workspace.subject.modules.ecommerce.storesToCrmModuleFunnels.edit(
        { kind: "delete-funnel-stage", funnel },
        actorId,
        {
          validateStage: () =>
            this.workspace.lockFunnelAccess(actorId, storeId),
          onMigrated: async (taskId, stage) => {
            const task = await crm.task.get({ storeId, taskId });
            const assigned = stage.defaultAssigneeSubjectId
              ? await this.workspace.subject.customerWork.assignStageEmployee(
                  task,
                  stage,
                  undefined,
                  "migration",
                )
              : task;
            await this.workspace.subject.customerWork.queueStageEntry(assigned);
          },
        },
      );
    return { kind: "delete-funnel-stage" as const, data: saved };
  }
}
