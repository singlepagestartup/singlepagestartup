import type { Service as Workspace } from "./index";
import type {
  ICrmWorkspaceInputs,
  ICrmWorkspaceResults,
} from "@sps/rbac/models/subject/sdk/model";
export class Service {
  constructor(protected readonly workspace: Workspace) {}
  async execute(
    actorId: string,
    fulfillment: ICrmWorkspaceInputs["fulfill"],
  ): Promise<ICrmWorkspaceResults["fulfill"]> {
    const data = await this.workspace.subject.orderWork.fulfill(
      actorId,
      fulfillment,
    );
    return { kind: "fulfill", data };
  }
}
