import type { Service as Subject } from "../../../../../../../../index";
import type { IStoreDeleteFunnelStageInput } from "@sps/rbac/models/subject/sdk/model";
export class Service {
  constructor(protected readonly subject: Subject) {}
  async execute(actorId: string, funnel: IStoreDeleteFunnelStageInput) {
    const crm = this.subject.modules.crm;

    const { storeId } = funnel;
    await this.subject.storeAccess.access(actorId, storeId);
    const saved =
      await this.subject.modules.ecommerce.storesToCrmModuleFunnels.edit(
        { kind: "delete-funnel-stage", funnel },
        actorId,
        {
          validateStage: () =>
            this.subject.storeFunnelAccess.lockFunnelAccess(actorId, storeId),
          onMigrated: async (taskId, stage) => {
            const task = await crm.task.get({ storeId, taskId });
            const assigned = stage.defaultAssigneeSubjectId
              ? await this.subject.customerWork.assignStageEmployee(
                  task,
                  stage,
                  undefined,
                  "migration",
                )
              : task;
            await this.subject.customerWork.queueStageEntry(assigned);
          },
        },
      );
    return { kind: "delete-funnel-stage" as const, data: saved };
  }
}
