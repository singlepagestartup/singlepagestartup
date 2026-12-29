import type { z } from "zod";
import type * as Input from "@sps/rbac/models/subject/sdk/model";
import { AccountOperation } from "../../../../../../billing/accounts/operation";
import { StoreWallet as Assignment } from "../../../../../../../startup/billing/accounts/access/store-wallet";

export class Service extends AccountOperation {
  execute(
    actorId: string,
    {
      walletId,
      storeId,
      assignmentId,
    }: z.output<typeof Input.endStoreWalletAssignmentSchema>,
  ) {
    return this.lock(actorId, [walletId], [storeId], async () => {
      const current = await new Assignment(this.subject).check(
        actorId,
        storeId,
        walletId,
      );
      if (!current.some((row) => row.id === assignmentId)) {
        throw new Error("Permission error. Assignment unavailable");
      }
      await this.assignments.endAssignment({ id: assignmentId });
      return { id: assignmentId };
    });
  }
}
