import type { Service as Subject } from "../../../../../../../index";
import type { IStoreCreateFunnelStageInput } from "@sps/rbac/models/subject/sdk/model";
export class Service {
  constructor(protected readonly subject: Subject) {}
  async execute(actorId: string, funnel: IStoreCreateFunnelStageInput) {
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
              previous.definition.stages.some((entry) => entry.id === stage.id)
            )
              throw new Error("Conflict error. The stage already exists");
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
