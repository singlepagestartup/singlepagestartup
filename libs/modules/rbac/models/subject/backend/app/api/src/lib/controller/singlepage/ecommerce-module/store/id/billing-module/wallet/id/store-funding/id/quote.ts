import type { Context } from "hono";
import { quoteStoreWalletFundingSchema } from "@sps/rbac/models/subject/sdk/model";
import type { Service as QuoteStoreWalletFunding } from "../../../../../../../../../../service/singlepage/ecommerce-module/store/id/billing-module/wallet/id/store-funding/id/quote";
import {
  readWalletInput,
  walletRequestError,
} from "../../../../../../../../billing-module/wallet/input";

export class Handler {
  constructor(private readonly operation: QuoteStoreWalletFunding) {}

  async execute(c: Context): Promise<Response> {
    try {
      const { actorId, input } = await readWalletInput(
        c,
        quoteStoreWalletFundingSchema,
      );
      const data = await this.operation.execute(actorId, input);
      return c.json({ data });
    } catch (error) {
      throw walletRequestError(error);
    }
  }
}
