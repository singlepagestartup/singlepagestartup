import type { Context } from "hono";
import { endStoreWalletServicingSchema } from "@sps/rbac/models/subject/sdk/model";
import type { Service as EndStoreWalletServicing } from "../../../../../../../../../../service/singlepage/ecommerce-module/store/id/billing-module/wallet/id/servicing/id/end";
import {
  readWalletInput,
  walletRequestError,
} from "../../../../../../../../billing-module/wallet/input";

export class Handler {
  constructor(private readonly operation: EndStoreWalletServicing) {}

  async execute(c: Context): Promise<Response> {
    try {
      const { actorId, input } = await readWalletInput(
        c,
        endStoreWalletServicingSchema,
      );
      const data = await this.operation.execute(actorId, input);
      return c.json({ data });
    } catch (error) {
      throw walletRequestError(error);
    }
  }
}
