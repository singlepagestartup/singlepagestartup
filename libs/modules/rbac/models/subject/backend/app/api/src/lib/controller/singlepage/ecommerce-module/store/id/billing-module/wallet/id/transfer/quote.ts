import type { Context } from "hono";
import { quoteStoreWalletTransferSchema } from "@sps/rbac/models/subject/sdk/model";
import type { Service as QuoteStoreWalletTransfer } from "../../../../../../../../../service/singlepage/ecommerce-module/store/id/billing-module/wallet/id/transfer/quote";
import {
  readWalletInput,
  walletRequestError,
} from "../../../../../../../billing-module/wallet/input";

export class Handler {
  constructor(private readonly operation: QuoteStoreWalletTransfer) {}

  async execute(c: Context): Promise<Response> {
    try {
      const { actorId, input } = await readWalletInput(
        c,
        quoteStoreWalletTransferSchema,
      );
      const data = await this.operation.execute(actorId, input);
      return c.json({ data });
    } catch (error) {
      throw walletRequestError(error);
    }
  }
}
