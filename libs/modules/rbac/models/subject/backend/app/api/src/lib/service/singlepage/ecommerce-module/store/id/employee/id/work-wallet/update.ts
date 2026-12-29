import type { Service as Subject } from "../../../../../../index";
import type {
  IStoreSetEmployeeWorkWalletInput,
  IStoreSetEmployeeWorkWalletResult,
} from "@sps/rbac/models/subject/sdk/model";
export class Service {
  constructor(protected readonly subject: Subject) {}
  async execute(
    actorId: string,
    employee: IStoreSetEmployeeWorkWalletInput,
  ): Promise<IStoreSetEmployeeWorkWalletResult> {
    const { storeId, subjectId, walletId } = employee;
    await this.subject.storeEmployees.assertAgent(actorId, storeId, subjectId);
    const data = await this.subject.workPayment.setAgentPayoutWallet(
      storeId,
      subjectId,
      walletId,
    );
    return {
      kind: "set-employee-work-wallet",
      data: { id: subjectId, ...data },
    };
  }
}
