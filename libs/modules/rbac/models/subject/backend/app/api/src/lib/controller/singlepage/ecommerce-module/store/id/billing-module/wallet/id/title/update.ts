import type { Context } from "hono";
import { updateStoreWalletTitleSchema } from "@sps/rbac/models/subject/sdk/model";
import type { Service as UpdateStoreWalletTitle } from "../../../../../../../../../service/singlepage/ecommerce-module/store/id/billing-module/wallet/id/title/update";
import {
  readWalletInput,
  walletRequestError,
} from "../../../../../../../billing-module/wallet/input";

export class Handler {
  constructor(private readonly operation: UpdateStoreWalletTitle) {}

  async execute(c: Context): Promise<Response> {
    try {
      const { actorId, input } = await readWalletInput(
        c,
        updateStoreWalletTitleSchema,
      );
      const data = await this.operation.execute(actorId, input);
      return c.json({ data });
    } catch (error) {
      throw walletRequestError(error);
    }
  }
}
