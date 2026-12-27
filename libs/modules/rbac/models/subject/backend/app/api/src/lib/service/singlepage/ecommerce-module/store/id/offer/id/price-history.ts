import type { z } from "zod";
import type * as Input from "@sps/rbac/models/subject/sdk/model";
import { AccountOperation } from "../../../../../billing/accounts/operation";

export class Service extends AccountOperation {
  async execute(
    actorId: string,
    input: z.output<typeof Input.offerPriceHistorySchema>,
  ) {
    if (
      input.from &&
      input.to &&
      Date.parse(input.from) >= Date.parse(input.to)
    ) {
      throw new Error(
        "Validation error. The price-history period must end after it starts",
      );
    }
    const versions = await this.bank.history(input);
    return this.overview.offers(versions);
  }
}
