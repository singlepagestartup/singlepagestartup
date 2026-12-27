import type { z } from "zod";
import type * as Input from "@sps/rbac/models/subject/sdk/model";
import { withConsistencySnapshot } from "@sps/shared-backend-api";
import { AccountOperation } from "./operation";
import { StoreOwner } from "../../../startup/billing/accounts/access/store-owner";
export class PublishOfferPrice extends AccountOperation {
  execute(
    actorId: string,
    { bid, ask, ...terms }: z.output<typeof Input.publishOfferPriceSchema>,
  ) {
    return this.lock(actorId, [], [terms.storeId], async () => {
      await new StoreOwner(this.subject).check(actorId, terms.storeId);
      const row = await this.bank.publish({
        ...terms,
        bid: bid ?? undefined,
        ask: ask ?? undefined,
      });
      return { id: row.id };
    });
  }
}

export class OfferPriceHistory extends AccountOperation {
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
