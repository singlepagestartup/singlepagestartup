import type { Service as Workspace } from "./index";
import type {
  ICrmWorkspaceInputs,
  ICrmWorkspaceResults,
} from "@sps/rbac/models/subject/sdk/model";
export class Service {
  constructor(protected readonly workspace: Workspace) {}
  async execute(
    actorId: string,
    employee: ICrmWorkspaceInputs["createEmployeeThread"],
  ): Promise<ICrmWorkspaceResults["createEmployeeThread"]> {
    const data = await this.workspace.employees.createThread(actorId, employee);
    return { kind: "create-employee-thread", data };
  }
}
