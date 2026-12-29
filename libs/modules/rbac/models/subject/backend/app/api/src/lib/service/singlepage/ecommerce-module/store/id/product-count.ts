import type { IStoreProductCount } from "@sps/rbac/models/subject/sdk/model";
import type { Service as Subject } from "../../../index";

export class Service {
  constructor(protected readonly subject: Subject) {}

  async execute(actorId: string, storeId: string): Promise<IStoreProductCount> {
    const { canReadCosts } = await this.subject.storeAccess.access(
      actorId,
      storeId,
    );
    const products = await this.subject.catalogRead.storeProductCounts(
      [storeId],
      canReadCosts ? [storeId] : [],
    );
    return { count: products[0]?.count ?? 0 };
  }
}
