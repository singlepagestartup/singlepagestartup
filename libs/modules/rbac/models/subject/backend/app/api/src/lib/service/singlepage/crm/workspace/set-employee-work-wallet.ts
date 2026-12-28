import type { Service as Workspace } from "./index";
import type {
  ICrmWorkspaceInputs,
  ICrmWorkspaceResults,
} from "@sps/rbac/models/subject/sdk/model";
export class Service {
  constructor(protected readonly workspace: Workspace) {}
  async execute(
    actorId: string,
    employee: ICrmWorkspaceInputs["setEmployeeWorkWallet"],
  ): Promise<ICrmWorkspaceResults["setEmployeeWorkWallet"]> {
    const { storeId, subjectId, walletId } = employee;
    await this.workspace.employees.assertAgent(actorId, storeId, subjectId);
    const data = await this.workspace.subject.workPayment.setAgentPayoutWallet(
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
