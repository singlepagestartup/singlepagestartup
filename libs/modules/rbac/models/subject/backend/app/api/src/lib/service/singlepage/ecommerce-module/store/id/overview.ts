import type { IStoreOverview } from "@sps/rbac/models/subject/sdk/model";
import type { Service as Subject } from "../../../index";

export class Service {
  constructor(protected readonly subject: Subject) {}

  async execute(actorId: string, storeId: string): Promise<IStoreOverview> {
    const { canReadCosts } = await this.subject.storeAccess.access(
      actorId,
      storeId,
    );
    const [products, orderCount, taskCount] = await Promise.all([
      this.subject.catalogRead.storeProductCounts(
        [storeId],
        canReadCosts ? [storeId] : [],
      ),
      this.subject.storeOrdersRead.storeOrderCount(storeId),
      this.subject.modules.ecommerce.storesToCrmModuleFunnels.storeTaskCount(
        storeId,
      ),
    ]);
    return { productCount: products[0]?.count ?? 0, orderCount, taskCount };
  }
}
