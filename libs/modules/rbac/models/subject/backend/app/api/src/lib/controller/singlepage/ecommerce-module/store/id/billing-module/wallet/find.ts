import type { Context } from "hono";
import { storeWalletsSchema } from "@sps/rbac/models/subject/sdk/model";
import type { Service as StoreWallets } from "../../../../../../../service/singlepage/ecommerce-module/store/id/billing-module/wallet/find";
import {
  readWalletInput,
  walletRequestError,
} from "../../../../../billing-module/wallet/input";

export class Handler {
  constructor(private readonly operation: StoreWallets) {}

  async execute(c: Context): Promise<Response> {
    try {
      const { actorId, input } = await readWalletInput(c, storeWalletsSchema);
      const data = await this.operation.execute(actorId, input);
      return c.json({ data });
    } catch (error) {
      throw walletRequestError(error);
    }
  }
}
