import type { Context } from "hono";
import { orderPaymentsSchema } from "@sps/rbac/models/subject/sdk/model";
import type { Service as OrderPayments } from "../../../../../../service/singlepage/ecommerce-module/order/id/payment/find";
import {
  readWalletInput,
  walletRequestError,
} from "../../../../billing-module/wallet/input";

export class Handler {
  constructor(private readonly operation: OrderPayments) {}

  async execute(c: Context): Promise<Response> {
    try {
      const { actorId, input } = await readWalletInput(c, orderPaymentsSchema);
      const data = await this.operation.execute(actorId, input);
      return c.json({ data });
    } catch (error) {
      throw walletRequestError(error);
    }
  }
}
