import type { Context } from "hono";
import { quoteWalletTransferSchema } from "@sps/rbac/models/subject/sdk/model";
import type { Service as QuoteWalletTransfer } from "../../../../../../service/singlepage/billing-module/wallet/id/transfer/quote";
import { readWalletInput, walletRequestError } from "../../input";

export class Handler {
  constructor(private readonly operation: QuoteWalletTransfer) {}

  async execute(c: Context): Promise<Response> {
    try {
      const { actorId, input } = await readWalletInput(
        c,
        quoteWalletTransferSchema,
      );
      const data = await this.operation.execute(actorId, input);
      return c.json({ data });
    } catch (error) {
      throw walletRequestError(error);
    }
  }
}
