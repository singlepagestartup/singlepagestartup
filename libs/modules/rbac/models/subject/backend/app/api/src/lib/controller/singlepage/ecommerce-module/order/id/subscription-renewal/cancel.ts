import type { Context } from "hono";
import { cancelSubscriptionRenewalSchema } from "@sps/rbac/models/subject/sdk/model";
import type { Service as CancelSubscriptionRenewal } from "../../../../../../service/singlepage/ecommerce-module/order/id/subscription-renewal/cancel";
import {
  readWalletInput,
  walletRequestError,
} from "../../../../billing-module/wallet/input";

export class Handler {
  constructor(private readonly operation: CancelSubscriptionRenewal) {}

  async execute(c: Context): Promise<Response> {
    try {
      const { actorId, input } = await readWalletInput(
        c,
        cancelSubscriptionRenewalSchema,
      );
      const data = await this.operation.execute(actorId, input);
      return c.json({ data });
    } catch (error) {
      throw walletRequestError(error);
    }
  }
}
