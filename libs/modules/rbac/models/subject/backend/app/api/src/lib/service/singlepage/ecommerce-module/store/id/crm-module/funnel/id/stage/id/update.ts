import type { Service as Subject } from "../../../../../../../../index";
import type { IStoreUpdateFunnelStageInput } from "@sps/rbac/models/subject/sdk/model";
export class Service {
  constructor(protected readonly subject: Subject) {}
  async execute(actorId: string, funnel: IStoreUpdateFunnelStageInput) {
    const { storeId, stage } = funnel;
    const options =
      await this.subject.ecommerceModuleStoreFindByIdCrmModuleTaskOptions.execute(
        actorId,
        storeId,
        false,
      );
    const saved =
      await this.subject.modules.ecommerce.storesToCrmModuleFunnels.edit(
        { kind: "save-funnel-stage", funnel },
        actorId,
        {
          validateStage: async (definition, previous) => {
            await this.subject.storeFunnelAccess.lockFunnelAccess(
              actorId,
              storeId,
            );
            if (
              !previous.definition.stages.some((entry) => entry.id === stage.id)
            )
              throw new Error("Not Found error. The stage is unavailable");
            this.subject.storeFunnelAccess.validateFunnelStages(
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
