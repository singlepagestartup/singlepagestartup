import type { Service as Subject } from "../../../../../../index";
import type {
  IStoreOpenOrderWorkInput,
  IStoreOpenOrderWorkResult,
} from "@sps/rbac/models/subject/sdk/model";
export class Service {
  constructor(protected readonly subject: Subject) {}
  async execute(
    actorId: string,
    input: IStoreOpenOrderWorkInput,
  ): Promise<IStoreOpenOrderWorkResult> {
    return this.subject.repository.withSubjectLock(
      { subjectId: actorId, savepoint: true },
      async () => {
        const { participantIds = [], ...scope } = input;
        const canManageTasks = await this.subject.taskChat.checkParticipants(
          actorId,
          scope.storeId,
          participantIds,
        );
        const task = await this.subject.customerWork.openWorkspaceOrder({
          ...scope,
          actorId,
          canManageTasks,
        });
        await this.subject.storeTaskAccess.assertTaskAccess(
          task,
          actorId,
          canManageTasks,
        );
        await this.subject.taskChat.attachTaskParticipants(
          actorId,
          task,
          participantIds,
        );
        return { kind: "open-order-work", data: { id: task.id } };
      },
    );
  }
}
