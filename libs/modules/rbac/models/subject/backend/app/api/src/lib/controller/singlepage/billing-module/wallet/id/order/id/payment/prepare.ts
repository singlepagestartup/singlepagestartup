import type { Context } from "hono";
import { prepareWalletPaymentSchema } from "@sps/rbac/models/subject/sdk/model";
import type { Service as PrepareWalletPayment } from "../../../../../../../../service/singlepage/billing-module/wallet/id/order/id/payment/prepare";
import { readWalletInput, walletRequestError } from "../../../../input";

export class Handler {
  constructor(private readonly operation: PrepareWalletPayment) {}

  async execute(c: Context): Promise<Response> {
    try {
      const { actorId, input } = await readWalletInput(
        c,
        prepareWalletPaymentSchema,
      );
      const data = await this.operation.execute(actorId, input);
      return c.json({ data });
    } catch (error) {
      throw walletRequestError(error);
    }
  }
}
