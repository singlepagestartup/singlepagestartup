import type { Service as Subject } from "../../../../index";
export class Service {
  constructor(protected readonly subject: Subject) {}
  async execute(
    actorId: string,
    scope: { storeId: string; productId: string },
    ordersOffset?: number,
  ) {
    return this.subject.storeProducts.detail(
      actorId,
      scope,
      ordersOffset,
      ordersOffset === undefined,
    );
  }
}
