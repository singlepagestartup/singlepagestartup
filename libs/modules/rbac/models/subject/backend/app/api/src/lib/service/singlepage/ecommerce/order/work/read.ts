import type { Service as OrderWork } from "./index";
import type { IOrderWorkScope } from "@sps/rbac/models/subject/sdk/model/src/lib/order-work";

export class Service {
  constructor(protected readonly work: Pick<OrderWork, "read">) {}

  async execute(actorId: string, input: IOrderWorkScope & { orderId: string }) {
    return this.work.read(actorId, input);
  }
}
