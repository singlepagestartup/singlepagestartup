import {
  isStoreEmployeeTraining,
  type ITaskWorkflow as ITask,
} from "@sps/rbac/models/subject/sdk/model/src/lib/crm-task";
import type { Service as Subject } from "../../index";

export class Service {
  constructor(protected readonly subject: Subject) {}

  async assertTaskAccess(
    task: ITask,
    actorId: string,
    canManageTasks: boolean,
  ) {
    this.assertBusinessTask(task);
    if (
      canManageTasks ||
      (task.assigneeId === actorId && task.assigneeKind === "human")
    ) {
      return;
    }
    const channel = await this.subject.customerWork.workspaceChannel(task);
    if (
      channel &&
      (await this.subject.taskChat.canParticipateInChat(
        actorId,
        task,
        channel.chatId,
      ))
    ) {
      return;
    }
    throw new Error("Not Found error. CRM task is unavailable");
  }

  assertBusinessTask(task: ITask) {
    if (isStoreEmployeeTraining(task.openingKey)) {
      throw new Error("Not Found error. CRM task is unavailable");
    }
  }

  async assertTaskScope(actorId: string, storeId: string, taskId: string) {
    const { canManageTasks } = await this.subject.storeAccess.taskAccess(
      actorId,
      storeId,
    );
    const task = await this.subject.modules.crm.task.get({ storeId, taskId });
    await this.assertTaskAccess(task, actorId, canManageTasks);
    return task;
  }
}
