import type { Service as Subject } from "../../../../../../../../../index";
import type {
  IStoreFulfillInput,
  IStoreFulfillResult,
} from "@sps/rbac/models/subject/sdk/model";
export class Service {
  constructor(protected readonly subject: Subject) {}
  async execute(
    actorId: string,
    fulfillment: IStoreFulfillInput,
  ): Promise<IStoreFulfillResult> {
    const data = await this.subject.orderWork.fulfill(actorId, fulfillment);
    return { kind: "fulfill", data };
  }
}
