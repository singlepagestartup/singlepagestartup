import type { Service as Subject } from "../../../../index";
import type { IChannelOptions } from "./index";
import type { IStorefrontOrderRecommendationInput } from "@sps/rbac/models/subject/sdk/model";

export class Service {
  constructor(protected readonly subject: Pick<Subject, "storefront">) {}
  async execute(
    customerId: string,
    input: IStorefrontOrderRecommendationInput,
    options: IChannelOptions,
  ) {
    return this.subject.storefront.orderRecommendation(
      customerId,
      input,
      options,
    );
  }
}
