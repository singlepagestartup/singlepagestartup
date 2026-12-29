import type { Context } from "hono";
import { allocateOrderPayoutSchema } from "@sps/rbac/models/subject/sdk/model";
import type { Service as AllocateOrderPayout } from "../../../../../../../../service/singlepage/ecommerce-module/store/id/order/id/payout-allocation/create";
import {
  readWalletInput,
  walletRequestError,
} from "../../../../../../billing-module/wallet/input";

export class Handler {
  constructor(private readonly operation: AllocateOrderPayout) {}

  async execute(c: Context): Promise<Response> {
    try {
      const { actorId, input } = await readWalletInput(
        c,
        allocateOrderPayoutSchema,
      );
      const data = await this.operation.execute(actorId, input);
      return c.json({ data });
    } catch (error) {
      throw walletRequestError(error);
    }
  }
}
