import type { Context } from "hono";
import { createStoreRevenueAccountSchema } from "@sps/rbac/models/subject/sdk/model";
import type { Service as CreateStoreRevenueAccount } from "../../../../../../../service/singlepage/ecommerce-module/store/id/billing-module/revenue-account/create";
import {
  readWalletInput,
  walletRequestError,
} from "../../../../../billing-module/wallet/input";

export class Handler {
  constructor(private readonly operation: CreateStoreRevenueAccount) {}

  async execute(c: Context): Promise<Response> {
    try {
      const { actorId, input } = await readWalletInput(
        c,
        createStoreRevenueAccountSchema,
      );
      const data = await this.operation.execute(actorId, input);
      return c.json({ data });
    } catch (error) {
      throw walletRequestError(error);
    }
  }
}
