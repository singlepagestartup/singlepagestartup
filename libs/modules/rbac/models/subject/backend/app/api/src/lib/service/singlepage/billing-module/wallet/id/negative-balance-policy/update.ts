import type { z } from "zod";
import type * as Input from "@sps/rbac/models/subject/sdk/model";
import type { AccountServices } from "../../../../../startup/billing/accounts/access";

export class Service {
  constructor(protected readonly subject: AccountServices) {}

  execute(
    _actorId: string,
    input: z.output<typeof Input.updateWalletNegativeBalancePolicySchema>,
  ) {
    return this.subject.modules.billing.wallet.updateNegativeBalancePolicy(
      input.walletId,
      input.allowNegativeBalance,
    );
  }
}
