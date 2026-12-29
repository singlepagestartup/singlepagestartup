import type { IStoreOrderPage } from "@sps/rbac/models/subject/sdk/model";
import type { Service as Subject } from "../../../../index";
import { Service as OrderContents } from "../../../../../startup/ecommerce/store/order-contents";

export class Service {
  constructor(protected readonly subject: Subject) {}

  async execute(
    actorId: string,
    input: {
      storeId: string;
      offset: number;
      limit: number;
      search?: string;
      customerId?: string;
    },
  ): Promise<IStoreOrderPage> {
    const { canReadCosts } = await this.subject.storeAccess.access(
      actorId,
      input.storeId,
    );
    const { items, total } =
      await this.subject.storeOrdersRead.storeOrders(input);
    let summaries: Awaited<ReturnType<OrderContents["summaries"]>> | undefined;
    if (input.customerId) {
      summaries = await new OrderContents(this.subject).summaries(
        input.storeId,
        items,
        canReadCosts,
      );
    }
    return {
      items: items.map(({ id, status, createdAt }) => ({
        id,
        status,
        createdAt: createdAt.toISOString(),
        ...summaries?.get(id),
      })),
      total,
      nextOffset:
        input.offset + input.limit < total
          ? input.offset + input.limit
          : undefined,
    };
  }
}
