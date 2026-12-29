import type { Context } from "hono";
import { updateWalletNegativeBalancePolicySchema } from "@sps/rbac/models/subject/sdk/model";
import type { Service as UpdateWalletNegativeBalancePolicy } from "../../../../../../service/singlepage/billing-module/wallet/id/negative-balance-policy/update";
import { readWalletInput, walletRequestError } from "../../input";

export class Handler {
  constructor(private readonly operation: UpdateWalletNegativeBalancePolicy) {}

  async execute(c: Context): Promise<Response> {
    try {
      const { actorId, input } = await readWalletInput(
        c,
        updateWalletNegativeBalancePolicySchema,
      );
      const data = await this.operation.execute(actorId, input);
      return c.json({ data });
    } catch (error) {
      throw walletRequestError(error);
    }
  }
}
