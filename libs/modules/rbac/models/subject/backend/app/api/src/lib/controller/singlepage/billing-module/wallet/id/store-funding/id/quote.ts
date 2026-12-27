import type { Context } from "hono";
import { quoteWalletFundingSchema } from "@sps/rbac/models/subject/sdk/model";
import type { Service as QuoteWalletFunding } from "../../../../../../../service/singlepage/billing-module/wallet/id/store-funding/id/quote";
import { readWalletInput, walletRequestError } from "../../../input";

export class Handler {
  constructor(private readonly operation: QuoteWalletFunding) {}

  async execute(c: Context): Promise<Response> {
    try {
      const { actorId, input } = await readWalletInput(
        c,
        quoteWalletFundingSchema,
      );
      const data = await this.operation.execute(actorId, input);
      return c.json({ data });
    } catch (error) {
      throw walletRequestError(error);
    }
  }
}
