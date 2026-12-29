import type { Context } from "hono";
import { startStoreWalletServicingSchema } from "@sps/rbac/models/subject/sdk/model";
import type { Service as StartStoreWalletServicing } from "../../../../../../../../../service/singlepage/ecommerce-module/store/id/billing-module/wallet/id/servicing/start";
import {
  readWalletInput,
  walletRequestError,
} from "../../../../../../../billing-module/wallet/input";

export class Handler {
  constructor(private readonly operation: StartStoreWalletServicing) {}

  async execute(c: Context): Promise<Response> {
    try {
      const { actorId, input } = await readWalletInput(
        c,
        startStoreWalletServicingSchema,
      );
      const data = await this.operation.execute(actorId, input);
      return c.json({ data });
    } catch (error) {
      throw walletRequestError(error);
    }
  }
}
