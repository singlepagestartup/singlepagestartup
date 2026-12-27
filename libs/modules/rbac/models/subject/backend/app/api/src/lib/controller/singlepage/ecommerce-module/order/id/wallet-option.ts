import type { Context } from "hono";
import { checkoutWalletOptionsSchema } from "@sps/rbac/models/subject/sdk/model";
import type { Service as CheckoutWalletOptions } from "../../../../../service/singlepage/ecommerce-module/order/id/wallet-option";
import {
  readWalletInput,
  walletRequestError,
} from "../../../billing-module/wallet/input";

export class Handler {
  constructor(private readonly operation: CheckoutWalletOptions) {}

  async execute(c: Context): Promise<Response> {
    try {
      const { actorId, input } = await readWalletInput(
        c,
        checkoutWalletOptionsSchema,
      );
      const data = await this.operation.execute(actorId, input);
      return c.json({ data });
    } catch (error) {
      throw walletRequestError(error);
    }
  }
}
