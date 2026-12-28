import type { Service as Workspace } from "./index";
import type {
  ICrmWorkspaceInputs,
  ICrmWorkspaceResults,
} from "@sps/rbac/models/subject/sdk/model";
export class Service {
  constructor(protected readonly workspace: Workspace) {}
  async execute(
    actorId: string,
    employee: ICrmWorkspaceInputs["createEmployee"],
  ): Promise<ICrmWorkspaceResults["createEmployee"]> {
    const data = await this.workspace.employees.create(actorId, employee);
    return { kind: "create-employee", data };
  }
}
