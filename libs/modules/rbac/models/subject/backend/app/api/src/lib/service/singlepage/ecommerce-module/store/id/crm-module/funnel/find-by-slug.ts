import type { ICrmWorkspaceFunnelBySlugQuery } from "@sps/rbac/models/subject/sdk/model/src/lib/crm-workspace";
import type { Service as Subject } from "../../../../../index";

export class Service {
  constructor(protected readonly subject: Subject) {}

  async execute(actorId: string, input: ICrmWorkspaceFunnelBySlugQuery) {
    await this.subject.storeAccess.access(actorId, input.storeId);
    return this.subject.modules.ecommerce.storesToCrmModuleFunnels.getBySlug(
      input,
    );
  }
}
