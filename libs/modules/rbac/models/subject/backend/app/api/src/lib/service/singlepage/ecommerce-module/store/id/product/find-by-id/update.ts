import type { IStoreProductUpdate } from "@sps/rbac/models/subject/sdk/model";
import type { Service as Subject } from "../../../../../index";
export class Service {
  constructor(protected readonly subject: Subject) {}
  async execute(
    actorId: string,
    scope: { storeId: string; productId: string },
    input: IStoreProductUpdate,
  ) {
    return this.subject.storeProducts.update(actorId, scope, input, true);
  }
}
