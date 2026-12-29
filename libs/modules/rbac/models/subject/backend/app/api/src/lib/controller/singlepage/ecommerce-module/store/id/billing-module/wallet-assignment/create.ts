import type { Context } from "hono";
import { assignStoreWalletSchema } from "@sps/rbac/models/subject/sdk/model";
import type { Service as AssignStoreWallet } from "../../../../../../../service/singlepage/ecommerce-module/store/id/billing-module/wallet-assignment/create";
import {
  readWalletInput,
  walletRequestError,
} from "../../../../../billing-module/wallet/input";

export class Handler {
  constructor(private readonly operation: AssignStoreWallet) {}

  async execute(c: Context): Promise<Response> {
    try {
      const { actorId, input } = await readWalletInput(
        c,
        assignStoreWalletSchema,
      );
      const data = await this.operation.execute(actorId, input);
      return c.json({ data });
    } catch (error) {
      throw walletRequestError(error);
    }
  }
}
