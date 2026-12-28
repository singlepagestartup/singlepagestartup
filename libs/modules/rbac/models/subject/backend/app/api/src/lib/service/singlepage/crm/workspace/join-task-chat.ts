import type { Service as Workspace } from "./index";
import type {
  ICrmWorkspaceInputs,
  ICrmWorkspaceResults,
} from "@sps/rbac/models/subject/sdk/model";
export class Service {
  constructor(protected readonly workspace: Workspace) {}
  async execute(
    actorId: string,
    input: ICrmWorkspaceInputs["joinTaskChat"],
  ): Promise<ICrmWorkspaceResults["joinTaskChat"]> {
    return this.workspace.subject.repository.withSubjectLock(
      { subjectId: actorId, savepoint: true },
      async () => {
        const task = await this.workspace.assertTaskScope(
          actorId,
          input.storeId,
          input.taskId,
        );
        return {
          kind: "join-task-chat",
          data: await this.workspace.attachTaskParticipants(actorId, task, []),
        };
      },
    );
  }
}
