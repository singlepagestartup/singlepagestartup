import type { Context } from "hono";
import { confirmStoreWalletFundingSchema } from "@sps/rbac/models/subject/sdk/model";
import type { Service as ConfirmStoreWalletFunding } from "../../../../../../../../../../service/singlepage/ecommerce-module/store/id/billing-module/wallet/id/store-funding/id/confirm";
import {
  readWalletInput,
  walletRequestError,
} from "../../../../../../../../billing-module/wallet/input";

export class Handler {
  constructor(private readonly operation: ConfirmStoreWalletFunding) {}

  async execute(c: Context): Promise<Response> {
    try {
      const { actorId, input } = await readWalletInput(
        c,
        confirmStoreWalletFundingSchema,
      );
      const data = await this.operation.execute(actorId, input);
      return c.json({ data });
    } catch (error) {
      throw walletRequestError(error);
    }
  }
}
