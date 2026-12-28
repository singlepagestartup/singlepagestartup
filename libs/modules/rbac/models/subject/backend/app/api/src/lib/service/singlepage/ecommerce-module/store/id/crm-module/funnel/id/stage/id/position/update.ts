import type { Service as Subject } from "../../../../../../../../../index";
import type { IStoreMoveFunnelStageInput } from "@sps/rbac/models/subject/sdk/model";
export class Service {
  constructor(protected readonly subject: Subject) {}
  async execute(actorId: string, funnel: IStoreMoveFunnelStageInput) {
    const { storeId } = funnel;
    await this.subject.storeAccess.access(actorId, storeId);
    const saved =
      await this.subject.modules.ecommerce.storesToCrmModuleFunnels.edit(
        { kind: "move-funnel-stage", funnel },
        actorId,
        {
          validateStage: () =>
            this.subject.storeFunnelAccess.lockFunnelAccess(actorId, storeId),
        },
      );
    return { kind: "move-funnel-stage" as const, data: saved };
  }
}
