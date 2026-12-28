import type { IStoreCustomerQuery } from "@sps/rbac/models/subject/sdk/model";
import type { Service as Subject } from "../../../../index";

export class Service {
  constructor(protected readonly subject: Subject) {}

  async execute(actorId: string, input: IStoreCustomerQuery) {
    await this.subject.storeAccess.access(actorId, input.storeId);
    const { items } = await this.subject.storeOrdersRead.storeCustomers({
      ...input,
      offset: 0,
      limit: 1,
    });
    if (!items.length) {
      throw new Error("Not Found error. Customer not found in this store");
    }
    return items[0];
  }
}
