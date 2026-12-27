import type { Context } from "hono";
import { storeWalletHistorySchema } from "@sps/rbac/models/subject/sdk/model";
import type { Service as StoreWalletHistory } from "../../../../../../../../service/singlepage/ecommerce-module/store/id/billing-module/wallet/id/history";
import {
  readWalletInput,
  walletRequestError,
} from "../../../../../../billing-module/wallet/input";

export class Handler {
  constructor(private readonly operation: StoreWalletHistory) {}

  async execute(c: Context): Promise<Response> {
    try {
      const { actorId, input } = await readWalletInput(
        c,
        storeWalletHistorySchema,
      );
      const data = await this.operation.execute(actorId, input);
      return c.json({ data });
    } catch (error) {
      throw walletRequestError(error);
    }
  }
}
