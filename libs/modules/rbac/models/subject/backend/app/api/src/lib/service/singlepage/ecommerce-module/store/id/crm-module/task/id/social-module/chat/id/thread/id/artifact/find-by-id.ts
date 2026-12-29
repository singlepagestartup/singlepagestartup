import type { ICrmWorkspaceThreadQuery } from "@sps/rbac/models/subject/sdk/model/src/lib/crm-workspace";
import type { Service as Subject } from "../../../../../../../../../../../../index";

export class Service {
  constructor(protected readonly subject: Subject) {}

  async execute(
    actorId: string,
    scope: ICrmWorkspaceThreadQuery,
    artifactId: string,
  ) {
    const { task } = await this.subject.storeTaskThread.conversationTask(
      actorId,
      scope,
    );
    const work = await this.subject.storeTaskThread.taskOrderWork(task);
    const file = await this.subject.storeOrderFiles.readOrderArtifact(
      work,
      artifactId,
    );
    const current = await this.subject.storeTaskThread.conversationTask(
      actorId,
      scope,
    );
    if (
      current.task.orderId !== task.orderId ||
      current.task.customerId !== task.customerId
    )
      throw new Error("Not Found error. The task result changed");
    return file;
  }
}
