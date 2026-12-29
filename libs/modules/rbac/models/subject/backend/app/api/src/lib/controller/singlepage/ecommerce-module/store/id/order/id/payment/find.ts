import type { Context } from "hono";
import { storeOrderPaymentsSchema } from "@sps/rbac/models/subject/sdk/model";
import type { Service as StoreOrderPayments } from "../../../../../../../../service/singlepage/ecommerce-module/store/id/order/id/payment/find";
import {
  readWalletInput,
  walletRequestError,
} from "../../../../../../billing-module/wallet/input";

export class Handler {
  constructor(private readonly operation: StoreOrderPayments) {}

  async execute(c: Context): Promise<Response> {
    try {
      const { actorId, input } = await readWalletInput(
        c,
        storeOrderPaymentsSchema,
      );
      const data = await this.operation.execute(actorId, input);
      return c.json({ data });
    } catch (error) {
      throw walletRequestError(error);
    }
  }
}
