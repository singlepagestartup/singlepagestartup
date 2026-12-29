import type { z } from "zod";
import type * as Input from "@sps/rbac/models/subject/sdk/model";
import { EndServicing } from "../../../../../../../../billing/accounts/end-servicing";

export class Service extends EndServicing {
  execute(
    actorId: string,
    input: z.output<typeof Input.endStoreWalletServicingSchema>,
  ) {
    return this.end(actorId, input);
  }
}
