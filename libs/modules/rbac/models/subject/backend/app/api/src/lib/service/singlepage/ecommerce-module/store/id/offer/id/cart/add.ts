import type { Service as Subject } from "../../../../../../index";
import type {
  IStoreAddOfferInput,
  IStoreAddOfferResult,
} from "@sps/rbac/models/subject/sdk/model";
export class Service {
  constructor(protected readonly subject: Subject) {}
  async execute(
    actorId: string,
    input: IStoreAddOfferInput,
  ): Promise<IStoreAddOfferResult> {
    return this.subject.repository.withSubjectLock(
      { subjectId: actorId, savepoint: true },
      async () => {
        const { participantIds = [], ...scope } = input;
        await this.subject.taskChat.checkParticipants(
          actorId,
          scope.storeId,
          participantIds,
        );
        const result = await this.subject.customerWork.execute(actorId, {
          ...scope,
          operation: "add",
          selection: { quantity: 1 },
        });
        const task = await this.subject.modules.crm.task.get({
          storeId: scope.storeId,
          taskId: result.taskId,
        });
        return {
          kind: "start-work",
          data: await this.subject.taskChat.attachTaskParticipants(
            actorId,
            task,
            participantIds,
          ),
        };
      },
    );
  }
}
