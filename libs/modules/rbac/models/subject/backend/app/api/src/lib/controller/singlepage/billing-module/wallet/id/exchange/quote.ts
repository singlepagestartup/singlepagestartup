import type { Context } from "hono";
import { quoteWalletExchangeSchema } from "@sps/rbac/models/subject/sdk/model";
import type { Service as QuoteWalletExchange } from "../../../../../../service/singlepage/billing-module/wallet/id/exchange/quote";
import { readWalletInput, walletRequestError } from "../../input";

export class Handler {
  constructor(private readonly operation: QuoteWalletExchange) {}

  async execute(c: Context): Promise<Response> {
    try {
      const { actorId, input } = await readWalletInput(
        c,
        quoteWalletExchangeSchema,
      );
      const data = await this.operation.execute(actorId, input);
      return c.json({ data });
    } catch (error) {
      throw walletRequestError(error);
    }
  }
}
