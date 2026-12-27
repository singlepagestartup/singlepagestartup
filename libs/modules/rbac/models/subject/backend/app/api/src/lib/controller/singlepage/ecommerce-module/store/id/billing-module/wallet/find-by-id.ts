import type { Context } from "hono";
import { storeWalletSchema } from "@sps/rbac/models/subject/sdk/model";
import type { Service as StoreWallet } from "../../../../../../../service/singlepage/ecommerce-module/store/id/billing-module/wallet/find-by-id";
import {
  readWalletInput,
  walletRequestError,
} from "../../../../../billing-module/wallet/input";

export class Handler {
  constructor(private readonly operation: StoreWallet) {}

  async execute(c: Context): Promise<Response> {
    try {
      const { actorId, input } = await readWalletInput(c, storeWalletSchema);
      const data = await this.operation.execute(actorId, input);
      return c.json({ data });
    } catch (error) {
      throw walletRequestError(error);
    }
  }
}
