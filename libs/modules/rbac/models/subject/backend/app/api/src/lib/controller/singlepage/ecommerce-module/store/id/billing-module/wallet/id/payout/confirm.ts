import type { Context } from "hono";
import { confirmStoreWalletPayoutSchema } from "@sps/rbac/models/subject/sdk/model";
import type { Service as ConfirmStoreWalletPayout } from "../../../../../../../../../service/singlepage/ecommerce-module/store/id/billing-module/wallet/id/payout/confirm";
import {
  readWalletInput,
  walletRequestError,
} from "../../../../../../../billing-module/wallet/input";

export class Handler {
  constructor(private readonly operation: ConfirmStoreWalletPayout) {}

  async execute(c: Context): Promise<Response> {
    try {
      const { actorId, input } = await readWalletInput(
        c,
        confirmStoreWalletPayoutSchema,
      );
      const data = await this.operation.execute(actorId, input);
      return c.json({ data });
    } catch (error) {
      throw walletRequestError(error);
    }
  }
}
