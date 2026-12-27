import type { Context } from "hono";
import { publishOfferPriceSchema } from "@sps/rbac/models/subject/sdk/model";
import type { Service as PublishOfferPrice } from "../../../../../../../../service/singlepage/ecommerce-module/store/id/offer/id/price/create";
import {
  readWalletInput,
  walletRequestError,
} from "../../../../../../billing-module/wallet/input";

export class Handler {
  constructor(private readonly operation: PublishOfferPrice) {}

  async execute(c: Context): Promise<Response> {
    try {
      const { actorId, input } = await readWalletInput(
        c,
        publishOfferPriceSchema,
      );
      const data = await this.operation.execute(actorId, input);
      return c.json({ data });
    } catch (error) {
      throw walletRequestError(error);
    }
  }
}
