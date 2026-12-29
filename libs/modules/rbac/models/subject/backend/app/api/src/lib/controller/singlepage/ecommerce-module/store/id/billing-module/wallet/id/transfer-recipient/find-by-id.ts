import type { Context } from "hono";
import { storeWalletTransferRecipientSchema } from "@sps/rbac/models/subject/sdk/model";
import type { Service as StoreWalletTransferRecipientFindById } from "../../../../../../../../../service/singlepage/ecommerce-module/store/id/billing-module/wallet/id/transfer-recipient/find-by-id";
import {
  readWalletInput,
  walletRequestError,
} from "../../../../../../../billing-module/wallet/input";

export class Handler {
  constructor(
    private readonly operation: StoreWalletTransferRecipientFindById,
  ) {}

  async execute(c: Context): Promise<Response> {
    try {
      const { actorId, input } = await readWalletInput(
        c,
        storeWalletTransferRecipientSchema,
      );
      const data = await this.operation.execute(actorId, input);
      return c.json({ data });
    } catch (error) {
      throw walletRequestError(error);
    }
  }
}
