import type { Service as Subject } from "../../../../index";
import type { IChannelOptions } from "./index";
import type { IStorefrontOpenConsultationInput } from "@sps/rbac/models/subject/sdk/model";

export class Service {
  constructor(protected readonly subject: Pick<Subject, "storefront">) {}
  async execute(
    customerId: string,
    input: IStorefrontOpenConsultationInput,
    options: IChannelOptions,
  ) {
    return this.subject.storefront.openConsultation(customerId, input, options);
  }
}
