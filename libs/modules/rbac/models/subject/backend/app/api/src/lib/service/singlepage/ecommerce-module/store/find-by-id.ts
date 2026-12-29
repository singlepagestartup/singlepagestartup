import type { IStoreMembership } from "@sps/rbac/models/subject/sdk/model";
import type { Service as Subject } from "../../index";

export class Service {
  constructor(protected readonly subject: Subject) {}

  async execute(
    actorId: string,
    storeId: string,
    tasks?: boolean,
  ): Promise<IStoreMembership> {
    const access = this.subject.storeAccess;
    const grants = await access.grants({ subjectId: actorId, storeId });
    if (
      !grants.some(
        ({ variant }) =>
          access.isManager(variant) || (tasks && variant === "crm-worker"),
      )
    ) {
      throw new Error("Permission error. Store access is required");
    }
    const store = await this.subject.modules.ecommerce.store.findById({
      id: storeId,
    });
    if (!store) throw new Error("Not Found error. Store is unavailable");
    return {
      id: store.id,
      title: store.title?.ru || store.title?.en || store.adminTitle,
      slug: store.slug,
      variants: [...new Set(grants.map(({ variant }) => variant))].sort(),
    };
  }
}
