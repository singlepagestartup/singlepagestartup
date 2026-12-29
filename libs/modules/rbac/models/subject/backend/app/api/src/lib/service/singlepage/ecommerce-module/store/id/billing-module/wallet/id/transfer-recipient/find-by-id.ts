import type { z } from "zod";
import type * as Input from "@sps/rbac/models/subject/sdk/model";
import { TransferRecipient } from "../../../../../../../billing/accounts/transfer-recipient";

export class Service extends TransferRecipient {
  execute(
    actorId: string,
    input: z.output<typeof Input.storeWalletTransferRecipientSchema>,
  ) {
    return this.read(actorId, input);
  }
}
