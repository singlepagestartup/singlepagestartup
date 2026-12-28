import type { Service as Workspace } from "./index";
import type {
  ICrmWorkspaceInputs,
  ICrmWorkspaceResults,
} from "@sps/rbac/models/subject/sdk/model";
export class Service {
  constructor(protected readonly workspace: Workspace) {}
  async execute(
    actorId: string,
    input: ICrmWorkspaceInputs["addOffer"],
  ): Promise<ICrmWorkspaceResults["addOffer"]> {
    return this.workspace.subject.repository.withSubjectLock(
      { subjectId: actorId, savepoint: true },
      async () => {
        const { participantIds = [], ...scope } = input;
        await this.workspace.checkParticipants(
          actorId,
          scope.storeId,
          participantIds,
        );
        const result = await this.workspace.subject.customerWork.execute(
          actorId,
          { ...scope, operation: "add", selection: { quantity: 1 } },
        );
        const task = await this.workspace.subject.modules.crm.task.get({
          storeId: scope.storeId,
          taskId: result.taskId,
        });
        return {
          kind: "start-work",
          data: await this.workspace.attachTaskParticipants(
            actorId,
            task,
            participantIds,
          ),
        };
      },
    );
  }
}
