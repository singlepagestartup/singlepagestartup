import type { Context } from "hono";
import { storeWalletAssignmentsSchema } from "@sps/rbac/models/subject/sdk/model";
import type { Service as StoreWalletAssignments } from "../../../../../../../service/singlepage/ecommerce-module/store/id/billing-module/wallet-assignment/find";
import {
  readWalletInput,
  walletRequestError,
} from "../../../../../billing-module/wallet/input";

export class Handler {
  constructor(private readonly operation: StoreWalletAssignments) {}

  async execute(c: Context): Promise<Response> {
    try {
      const { actorId, input } = await readWalletInput(
        c,
        storeWalletAssignmentsSchema,
      );
      const data = await this.operation.execute(actorId, input);
      return c.json({ data });
    } catch (error) {
      throw walletRequestError(error);
    }
  }
}
