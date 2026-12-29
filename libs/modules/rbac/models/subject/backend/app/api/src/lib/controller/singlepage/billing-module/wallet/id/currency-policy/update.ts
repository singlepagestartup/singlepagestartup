import type { Context } from "hono";
import { updateWalletCurrencyPolicySchema } from "@sps/rbac/models/subject/sdk/model";
import type { Service as UpdateWalletCurrencyPolicy } from "../../../../../../service/singlepage/billing-module/wallet/id/currency-policy/update";
import { readWalletInput, walletRequestError } from "../../input";

export class Handler {
  constructor(private readonly operation: UpdateWalletCurrencyPolicy) {}

  async execute(c: Context): Promise<Response> {
    try {
      const { actorId, input } = await readWalletInput(
        c,
        updateWalletCurrencyPolicySchema,
      );
      const data = await this.operation.execute(actorId, input);
      return c.json({ data });
    } catch (error) {
      throw walletRequestError(error);
    }
  }
}
