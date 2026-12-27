import type { z } from "zod";
import type * as Input from "@sps/rbac/models/subject/sdk/model";
import { History } from "../../../../../../billing/accounts/history";

export class Service extends History {
  execute(
    actorId: string,
    input: z.output<typeof Input.storeWalletHistorySchema>,
  ) {
    return this.read(actorId, input);
  }
}
