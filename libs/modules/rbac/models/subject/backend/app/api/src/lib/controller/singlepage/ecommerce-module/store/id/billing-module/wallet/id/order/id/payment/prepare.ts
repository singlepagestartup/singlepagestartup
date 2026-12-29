import type { Context } from "hono";
import { prepareStoreWalletPaymentSchema } from "@sps/rbac/models/subject/sdk/model";
import type { Service as PrepareStoreWalletPayment } from "../../../../../../../../../../../service/singlepage/ecommerce-module/store/id/billing-module/wallet/id/order/id/payment/prepare";
import {
  readWalletInput,
  walletRequestError,
} from "../../../../../../../../../billing-module/wallet/input";

export class Handler {
  constructor(private readonly operation: PrepareStoreWalletPayment) {}

  async execute(c: Context): Promise<Response> {
    try {
      const { actorId, input } = await readWalletInput(
        c,
        prepareStoreWalletPaymentSchema,
      );
      const data = await this.operation.execute(actorId, input);
      return c.json({ data });
    } catch (error) {
      throw walletRequestError(error);
    }
  }
}
