import type { Context } from "hono";
import { updateStoreWalletCurrencyPolicySchema } from "@sps/rbac/models/subject/sdk/model";
import type { Service as UpdateStoreWalletCurrencyPolicy } from "../../../../../../../../../service/singlepage/ecommerce-module/store/id/billing-module/wallet/id/currency-policy/update";
import {
  readWalletInput,
  walletRequestError,
} from "../../../../../../../billing-module/wallet/input";

export class Handler {
  constructor(private readonly operation: UpdateStoreWalletCurrencyPolicy) {}

  async execute(c: Context): Promise<Response> {
    try {
      const { actorId, input } = await readWalletInput(
        c,
        updateStoreWalletCurrencyPolicySchema,
      );
      const data = await this.operation.execute(actorId, input);
      return c.json({ data });
    } catch (error) {
      throw walletRequestError(error);
    }
  }
}
