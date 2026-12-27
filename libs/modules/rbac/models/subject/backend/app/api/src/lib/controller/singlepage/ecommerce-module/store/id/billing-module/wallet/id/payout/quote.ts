import type { Context } from "hono";
import { quoteStoreWalletPayoutSchema } from "@sps/rbac/models/subject/sdk/model";
import type { Service as QuoteStoreWalletPayout } from "../../../../../../../../../service/singlepage/ecommerce-module/store/id/billing-module/wallet/id/payout/quote";
import {
  readWalletInput,
  walletRequestError,
} from "../../../../../../../billing-module/wallet/input";

export class Handler {
  constructor(private readonly operation: QuoteStoreWalletPayout) {}

  async execute(c: Context): Promise<Response> {
    try {
      const { actorId, input } = await readWalletInput(
        c,
        quoteStoreWalletPayoutSchema,
      );
      const data = await this.operation.execute(actorId, input);
      return c.json({ data });
    } catch (error) {
      throw walletRequestError(error);
    }
  }
}
