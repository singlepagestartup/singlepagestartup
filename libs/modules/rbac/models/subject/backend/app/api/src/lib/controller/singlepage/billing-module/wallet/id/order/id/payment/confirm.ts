import type { Context } from "hono";
import { confirmWalletPaymentSchema } from "@sps/rbac/models/subject/sdk/model";
import type { Service as ConfirmWalletPayment } from "../../../../../../../../service/singlepage/billing-module/wallet/id/order/id/payment/confirm";
import { readWalletInput, walletRequestError } from "../../../../input";

export class Handler {
  constructor(private readonly operation: ConfirmWalletPayment) {}

  async execute(c: Context): Promise<Response> {
    try {
      const { actorId, input } = await readWalletInput(
        c,
        confirmWalletPaymentSchema,
      );
      const data = await this.operation.execute(actorId, input);
      return c.json({ data });
    } catch (error) {
      throw walletRequestError(error);
    }
  }
}
