import type { z } from "zod";
import type * as Input from "@sps/rbac/models/subject/sdk/model";
import { CurrencyPolicy } from "../../../../../../../billing/accounts/currency-policy";

export class Service extends CurrencyPolicy {
  execute(
    actorId: string,
    input: z.output<typeof Input.updateStoreWalletCurrencyPolicySchema>,
  ) {
    return this.update(actorId, input);
  }
}
