import type { Context } from "hono";
import { confirmStoreWalletPaymentSchema } from "@sps/rbac/models/subject/sdk/model";
import type { Service as ConfirmStoreWalletPayment } from "../../../../../../../../../../../service/singlepage/ecommerce-module/store/id/billing-module/wallet/id/order/id/payment/confirm";
import {
  readWalletInput,
  walletRequestError,
} from "../../../../../../../../../billing-module/wallet/input";

export class Handler {
  constructor(private readonly operation: ConfirmStoreWalletPayment) {}

  async execute(c: Context): Promise<Response> {
    try {
      const { actorId, input } = await readWalletInput(
        c,
        confirmStoreWalletPaymentSchema,
      );
      const data = await this.operation.execute(actorId, input);
      return c.json({ data });
    } catch (error) {
      throw walletRequestError(error);
    }
  }
}
