import type { Service as Subject } from "../../../../../../../../index";
import type {
  IStoreJoinTaskChatInput,
  IStoreJoinTaskChatResult,
} from "@sps/rbac/models/subject/sdk/model";
export class Service {
  constructor(protected readonly subject: Subject) {}
  async execute(
    actorId: string,
    input: IStoreJoinTaskChatInput,
  ): Promise<IStoreJoinTaskChatResult> {
    return this.subject.repository.withSubjectLock(
      { subjectId: actorId, savepoint: true },
      async () => {
        const task = await this.subject.storeTaskAccess.assertTaskScope(
          actorId,
          input.storeId,
          input.taskId,
        );
        return {
          kind: "join-task-chat",
          data: await this.subject.taskChat.attachTaskParticipants(
            actorId,
            task,
            [],
          ),
        };
      },
    );
  }
}
