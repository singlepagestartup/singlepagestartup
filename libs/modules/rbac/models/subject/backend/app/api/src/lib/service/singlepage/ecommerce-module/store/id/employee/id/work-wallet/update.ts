import type { Service as Subject } from "../../../../../../index";
import type {
  IStoreSetEmployeeWorkWalletInput,
  IStoreSetEmployeeWorkWalletResult,
} from "@sps/rbac/models/subject/sdk/model";

export class Service {
  constructor(protected readonly subject: Subject) {}

  protected async authorize(
    actorId: string,
    storeId: string,
    subjectId: string,
  ) {
    const memberships = this.subject.module.subjectsToEcommerceModuleStores;
    await memberships.lockMemberships(actorId, [storeId]);
    await memberships.lockMemberships(subjectId, [storeId]);
    await this.subject.storeEmployees.assertAgent(actorId, storeId, subjectId);
  }

  async execute(
    actorId: string,
    employee: IStoreSetEmployeeWorkWalletInput,
  ): Promise<IStoreSetEmployeeWorkWalletResult> {
    const { storeId, subjectId, walletId } = employee;
    const data = await this.subject.workPayment.setAgentPayoutWallet(
      storeId,
      subjectId,
      walletId,
      () => this.authorize(actorId, storeId, subjectId),
    );
    return {
      kind: "set-employee-work-wallet",
      data: { id: subjectId, ...data },
    };
  }
}
