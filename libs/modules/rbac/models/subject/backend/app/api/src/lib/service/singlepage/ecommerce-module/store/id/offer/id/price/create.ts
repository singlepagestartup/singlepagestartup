import type { z } from "zod";
import type * as Input from "@sps/rbac/models/subject/sdk/model";
import { AccountOperation } from "../../../../../../billing/accounts/operation";
import { StoreOwner } from "../../../../../../../startup/billing/accounts/access/store-owner";

export class Service extends AccountOperation {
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
