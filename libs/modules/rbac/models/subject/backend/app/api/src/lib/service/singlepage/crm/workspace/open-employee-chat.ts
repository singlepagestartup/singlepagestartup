import type { Service as Workspace } from "./index";
import type {
  ICrmWorkspaceInputs,
  ICrmWorkspaceResults,
} from "@sps/rbac/models/subject/sdk/model";
export class Service {
  constructor(protected readonly workspace: Workspace) {}
  async execute(
    actorId: string,
    employee: ICrmWorkspaceInputs["openEmployeeChat"],
  ): Promise<ICrmWorkspaceResults["openEmployeeChat"]> {
    const data = await this.workspace.employees.open(actorId, employee);
    return { kind: "open-employee-chat", data };
  }
}
