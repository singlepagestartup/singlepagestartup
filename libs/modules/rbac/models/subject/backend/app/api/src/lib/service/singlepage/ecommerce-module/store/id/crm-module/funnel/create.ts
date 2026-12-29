import type { Service as Subject } from "../../../../../index";
import type { IStoreCreateFunnelInput } from "@sps/rbac/models/subject/sdk/model";
export class Service {
  constructor(protected readonly subject: Subject) {}
  async execute(actorId: string, funnel: IStoreCreateFunnelInput) {
    if ("funnelId" in funnel)
      throw new Error(
        "Validation error. Omit the funnel identifier when creating a funnel",
      );
    const options =
      await this.subject.ecommerceModuleStoreFindByIdCrmModuleTaskOptions.execute(
        actorId,
        funnel.storeId,
        false,
      );

    const saved =
      await this.subject.modules.ecommerce.storesToCrmModuleFunnels.save(
        funnel,
        async (definition) => {
          this.subject.storeFunnelAccess.validateFunnelStages(
            definition,
            undefined,
            options,
            funnel.kind,
          );
        },
        () =>
          this.subject.storeFunnelAccess.lockFunnelAccess(
            actorId,
            funnel.storeId,
          ),
      );
    return { kind: "save" as const, data: saved };
  }
}
