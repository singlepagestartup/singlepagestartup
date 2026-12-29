import type { IStoreCrmModuleTaskCount } from "@sps/rbac/models/subject/sdk/model";
import type { Service as Subject } from "../../../../index";

export class Service {
  constructor(protected readonly subject: Subject) {}

  async execute(
    actorId: string,
    storeId: string,
  ): Promise<IStoreCrmModuleTaskCount> {
    await this.subject.storeAccess.access(actorId, storeId);
    const count =
      await this.subject.modules.ecommerce.storesToCrmModuleFunnels.storeTaskCount(
        storeId,
      );
    return { count };
  }
}
