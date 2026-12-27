import type { z } from "zod";
import type * as Input from "@sps/rbac/models/subject/sdk/model";
import { withConsistencySnapshot } from "@sps/shared-backend-api";
import { AccountOperation } from "../../../../../billing/accounts/operation";

export class Service extends AccountOperation {
  execute(
    actorId: string,
    { storeId }: z.output<typeof Input.storeWalletsSchema>,
  ) {
    return withConsistencySnapshot(() =>
      this.overview.storeWallets(actorId, storeId),
    );
  }
}
