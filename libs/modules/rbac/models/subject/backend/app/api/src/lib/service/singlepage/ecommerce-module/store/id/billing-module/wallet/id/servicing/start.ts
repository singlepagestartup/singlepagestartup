import type { z } from "zod";
import type * as Input from "@sps/rbac/models/subject/sdk/model";
import { StartServicing } from "../../../../../../../billing/accounts/start-servicing";

export class Service extends StartServicing {
  execute(
    actorId: string,
    input: z.output<typeof Input.startStoreWalletServicingSchema>,
  ) {
    return this.start(actorId, input);
  }
}
