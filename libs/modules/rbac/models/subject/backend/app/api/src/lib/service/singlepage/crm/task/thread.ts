import { type ITaskWorkflow as ITask } from "@sps/rbac/models/subject/sdk/model/src/lib/crm-task";
import type { ICrmWorkspaceThreadQuery } from "@sps/rbac/models/subject/sdk/model/src/lib/crm-workspace";
import type { Service as Subject } from "../../index";
import { Service as ChatGrants } from "../../../startup/social-module/chat/grants";

export class Service {
  constructor(protected readonly subject: Subject) {}

  async assertThread(task: ITask, scope: ICrmWorkspaceThreadQuery) {
    const channel = await this.subject.customerWork.workspaceChannel(task);
    if (channel?.chatId !== scope.chatId) {
      throw new Error("Not Found error. The task conversation is unavailable");
    }
    if (channel.threadId === scope.threadId) {
      return channel;
    }
    const { social } = this.subject.modules;
    const link = await social.threadsToCrmModuleTasks.forThread(scope.threadId);
    if (link?.crmModuleTaskId === task.id && link.chatId === scope.chatId) {
      const thread = await social.thread.findById({ id: scope.threadId });
      if (thread) {
        return { ...link, title: thread.title };
      }
    }
    throw new Error("Not Found error. The task conversation is unavailable");
  }

  async conversationTask(actorId: string, scope: ICrmWorkspaceThreadQuery) {
    const { canManageTasks } = await this.subject.storeAccess.taskAccess(
      actorId,
      scope.storeId,
    );
    const task = await this.subject.modules.crm.task.get(scope);
    await this.subject.storeTaskAccess.assertTaskAccess(
      task,
      actorId,
      canManageTasks,
    );
    const channel = await this.assertThread(task, scope);
    if (
      !(await this.subject.storeAccess.isStoreOwner(actorId, task.storeId)) &&
      !(await new ChatGrants(this.subject).canReadScoped(actorId, scope.chatId))
    ) {
      throw new Error("Not Found error. The task conversation is unavailable");
    }
    return { task, channel };
  }

  async taskOrderWork(task: ITask) {
    if (!task.orderId) {
      return null;
    }
    const work = await this.subject.modules.ecommerce.order.work.findByOrder(
      task.orderId,
    );
    if (
      work?.storeId !== task.storeId ||
      work.taskId !== task.id ||
      work.customerId !== task.customerId ||
      work.orderId !== task.orderId
    ) {
      return null;
    }
    return work;
  }
}
