import type { Service as Workspace } from "./index";
import type {
  ICrmWorkspaceInputs,
  ICrmWorkspaceResults,
} from "@sps/rbac/models/subject/sdk/model";
export class Service {
  constructor(protected readonly workspace: Workspace) {}
  async execute(
    actorId: string,
    input: ICrmWorkspaceInputs["openOrderWork"],
  ): Promise<ICrmWorkspaceResults["openOrderWork"]> {
    return this.workspace.subject.repository.withSubjectLock(
      { subjectId: actorId, savepoint: true },
      async () => {
        const { participantIds = [], ...scope } = input;
        const canManageTasks = await this.workspace.checkParticipants(
          actorId,
          scope.storeId,
          participantIds,
        );
        const task =
          await this.workspace.subject.customerWork.openWorkspaceOrder({
            ...scope,
            actorId,
            canManageTasks,
          });
        await this.workspace.assertTaskAccess(task, actorId, canManageTasks);
        await this.workspace.attachTaskParticipants(
          actorId,
          task,
          participantIds,
        );
        return { kind: "open-order-work", data: { id: task.id } };
      },
    );
  }
}
