import type { Context } from "hono";
import { offerPriceHistorySchema } from "@sps/rbac/models/subject/sdk/model";
import type { Service as OfferPriceHistory } from "../../../../../../../service/singlepage/ecommerce-module/store/id/offer/id/price-history";
import {
  readWalletInput,
  walletRequestError,
} from "../../../../../billing-module/wallet/input";

export class Handler {
  constructor(private readonly operation: OfferPriceHistory) {}

  async execute(c: Context): Promise<Response> {
    try {
      const { actorId, input } = await readWalletInput(
        c,
        offerPriceHistorySchema,
      );
      const data = await this.operation.execute(actorId, input);
      return c.json({ data });
    } catch (error) {
      throw walletRequestError(error);
    }
  }
}
