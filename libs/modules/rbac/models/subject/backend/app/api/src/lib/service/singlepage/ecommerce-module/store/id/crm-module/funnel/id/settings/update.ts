import type { Service as Subject } from "../../../../../../../index";
import type { IStoreSaveFunnelSettingsInput } from "@sps/rbac/models/subject/sdk/model";
export class Service {
  constructor(protected readonly subject: Subject) {}
  async execute(actorId: string, funnel: IStoreSaveFunnelSettingsInput) {
    const { storeId } = funnel;
    const options =
      await this.subject.ecommerceModuleStoreFindByIdCrmModuleTaskOptions.execute(
        actorId,
        storeId,
        false,
      );
    const saved =
      await this.subject.modules.ecommerce.storesToCrmModuleFunnels.edit(
        { kind: "save-funnel-settings", funnel },
        actorId,
        {
          validateStage: async (definition, previous) => {
            await this.subject.storeFunnelAccess.lockFunnelAccess(
              actorId,
              funnel.storeId,
            );
            this.subject.storeFunnelAccess.validateFunnelStages(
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
