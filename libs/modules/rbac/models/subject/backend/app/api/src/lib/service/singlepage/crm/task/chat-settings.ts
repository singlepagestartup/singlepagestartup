import type { IModel as Chat } from "@sps/social/models/chat/sdk/model";
import type { ITaskWorkflow as ITask } from "@sps/rbac/models/subject/sdk/model/src/lib/crm-task";

import type { Service as Subject } from "../../index";
import { Service as ChatGrants } from "../../../startup/social-module/chat/grants";
import { criteria, inIds } from "../../ecommerce/customer-work/utils";

export interface IScope {
  storeId: string;
  taskId: string;
  chatId: string;
  mainThreadId: string;
  customerId: string;
  assigneeId: ITask["assigneeId"];
  assignedAgentId?: string | null;
  sharedCustomerChannel: boolean;
  chatMembership?: { variant: "owner" };
  storeMembership?: { variant: "owner" };
}

export class Service {
  constructor(private readonly subject: Subject) {}

  async presentation(subjectId: string, chatId: string) {
    const scope = await this.scope(subjectId, chatId);
    if (!scope) {
      return {};
    }
    const protectedProfileIds = await this.protectedProfiles(scope, chatId);
    return {
      chatMembership: scope.chatMembership,
      storeMembership: scope.storeMembership,
      mainThreadId: scope.mainThreadId,
      protectedProfileIds,
    };
  }

  async serviceTask(actorId: string, chatId: string) {
    const links =
      await this.subject.modules.social.threadsToCrmModuleTasks.channels({
        chatId,
      });
    const [link] = links;
    if (links.some((row) => row.crmModuleTaskId !== link.crmModuleTaskId))
      return undefined;
    const task =
      link &&
      (await this.subject.modules.crm.task.findById({
        id: link.crmModuleTaskId,
      }));
    if (!task) return undefined;
    const funnel = await this.subject.modules.crm.task.getFunnel({
      storeId: task.storeId,
      taskId: task.id,
    });
    if (funnel.kind !== "individual-service") return undefined;
    return {
      status: task.status,
      assigneeKind: task.assigneeKind,
      assigneeId: task.assigneeId === actorId ? actorId : undefined,
      storeMembership: await this.subject.taskChat.serviceChatMembership(
        actorId,
        task,
      ),
    };
  }

  async sharedCustomerThread(task: ITask, chatId: string) {
    const links =
      await this.subject.modules.social.threadsToCrmModuleTasks.channels({
        chatId,
        taskId: task.id,
      });
    const primary = links[0]?.threadId;
    if (!primary) return undefined;
    const threads = await this.subject.modules.social.chatsToThreads.find(
      criteria({ chatId }),
    );
    if (
      threads.some(
        ({ threadId, variant }) =>
          !links.some((link) => link.threadId === threadId) &&
          variant !== "order-support",
      )
    ) {
      return { taskId: task.id, threadId: primary };
    }
    return undefined;
  }

  async scope(subjectId: string, chatId: string): Promise<IScope | null> {
    const links =
      await this.subject.modules.social.threadsToCrmModuleTasks.channels({
        chatId,
      });
    if (
      !links.length ||
      links.some((link) => link.crmModuleTaskId !== links[0].crmModuleTaskId)
    ) {
      return null;
    }
    const task = await this.subject.modules.crm.task.findById({
      id: links[0].crmModuleTaskId,
    });
    if (!task) {
      return null;
    }
    const channel = await this.subject.customerWork.workspaceChannel(task);
    if (channel?.chatId !== chatId) {
      return null;
    }
    const sharedCustomerChannel = Boolean(
      await this.sharedCustomerThread(task, chatId),
    );
    if (sharedCustomerChannel && task.customerId !== subjectId) {
      return null;
    }
    const subject = this.subject;
    const storeMembership = sharedCustomerChannel
      ? undefined
      : await subject.storeEmployees.ownerMembership(subjectId, task.storeId);
    const chatMembership = storeMembership
      ? undefined
      : await this.subject.chatOwnership.ownerMembership(subjectId, chatId);
    if (!storeMembership) {
      if (!chatMembership) return null;
      if (
        task.customerId !== subjectId &&
        !(await subject.taskChat.canParticipateInChat(subjectId, task, chatId))
      ) {
        return null;
      }
    }
    const funnel = await this.subject.modules.crm.task.getFunnel({
      storeId: task.storeId,
      taskId: task.id,
    });
    return {
      taskId: task.id,
      storeId: task.storeId,
      assignedAgentId:
        funnel.kind === "individual-service" ? task.assignedAgentId : undefined,
      chatId,
      mainThreadId: channel.threadId,
      chatMembership,
      storeMembership,
      sharedCustomerChannel,
      customerId: task.customerId,
      assigneeId: task.assigneeId,
    };
  }

  async threadPresentation(
    chatId: string,
    scope: { threadId: string; taskId: string },
    viewerProfileId?: string,
  ) {
    const [thread, task] = await Promise.all([
      this.subject.modules.social.thread.findById({ id: scope.threadId }),
      this.subject.modules.crm.task.findById({ id: scope.taskId }),
    ]);
    if (!thread || !task) {
      throw new Error("Not Found error. The task discussion is unavailable");
    }
    const chat: Chat = {
      id: chatId,
      slug: chatId,
      adminTitle: thread.title ?? "",
      title: thread.title,
      description: null,
      className: null,
      sourceSystemId: null,
      variant: "customer-work",
      createdAt: thread.createdAt,
      updatedAt: thread.updatedAt,
    };
    if (!viewerProfileId) {
      return { chat };
    }
    const profileIds = await this.protectedProfiles(task, chatId);
    const participants = await this.subject.modules.social.profile.find(
      inIds("id", [...profileIds, viewerProfileId]),
    );
    return { chat, participants };
  }

  async protectedProfiles(
    task: Pick<ITask, "customerId" | "assigneeId"> & {
      assignedAgentId?: string | null;
    },
    chatId: string,
  ) {
    const subjectIds = [task.customerId];
    if (task.assignedAgentId) subjectIds.push(task.assignedAgentId);
    if (task.assigneeId) {
      subjectIds.push(task.assigneeId);
    }
    const [profiles, members] = await Promise.all([
      this.subject.module.subjectsToSocialModuleProfiles.find(
        inIds("subjectId", subjectIds),
      ),
      this.subject.modules.social.profilesToChats.find(criteria({ chatId })),
    ]);
    const owned = new Set(
      profiles.map(({ socialModuleProfileId }) => socialModuleProfileId),
    );
    return [
      ...new Set(
        members.map(({ profileId }) => profileId).filter((id) => owned.has(id)),
      ),
    ];
  }

  async assertThreadChange(scope: IScope, threadId: string, remove: boolean) {
    if (remove && scope.mainThreadId === threadId) {
      throw new Error(
        "Forbidden error. The primary task discussion must remain in the chat",
      );
    }
    const { social } = this.subject.modules;
    const [link, placements] = await Promise.all([
      social.threadsToCrmModuleTasks.forThread(threadId),
      social.chatsToThreads.find(criteria({ threadId })),
    ]);
    if (
      !link &&
      scope.sharedCustomerChannel &&
      placements.length === 1 &&
      placements[0].chatId === scope.chatId
    ) {
      return;
    }
    if (
      link?.crmModuleTaskId !== scope.taskId ||
      link.chatId !== scope.chatId ||
      placements.length !== 1 ||
      placements[0].chatId !== scope.chatId
    ) {
      throw new Error("Not Found error. Task discussion is unavailable");
    }
    if (remove) {
      const messages = await social.threadsToMessages.find(
        criteria({ threadId }),
      );
      for (const { messageId } of messages) {
        if (
          await this.subject.customerWork.pendingForMessage({
            messageId,
            threadId,
          })
        ) {
          throw new Error(
            "Conflict error. A task reply is pending in this discussion",
          );
        }
      }
    }
  }

  async addParticipant(
    scope: IScope,
    actorId: string,
    selection: { profileId?: string; agentSubjectId?: string },
  ) {
    return this.subject.modules.crm.task.withTask(scope, async () => {
      await this.assertOwnerScope(scope, actorId);
      const candidates = await this.subject.taskChat.taskChatCandidates(
        scope.storeId,
        scope.assignedAgentId,
      );
      const candidate = candidates.find((item) =>
        selection.agentSubjectId
          ? item.agent &&
            item.subjectId === selection.agentSubjectId &&
            !selection.profileId
          : item.profileId === selection.profileId,
      );
      if (!candidate) {
        throw new Error("Validation error. Choose an employee of this store");
      }
      const relation = this.subject.modules.social.profilesToChats;
      const key = { chatId: scope.chatId, profileId: candidate.profileId };
      const [existing] = await relation.find(criteria(key));
      if (existing?.variant === "participant") {
        return existing;
      }
      const membership = existing
        ? await relation.update({
            id: existing.id,
            data: { variant: "participant" },
          })
        : await relation.create({ data: { ...key, variant: "participant" } });
      await new ChatGrants(this.subject).grantScoped(
        candidate.subjectId,
        scope.chatId,
      );
      return membership;
    });
  }

  async removeParticipant(scope: IScope, actorId: string, profileId: string) {
    return this.subject.modules.crm.task.withTask(scope, async (task) => {
      await this.assertOwnerScope(scope, actorId);
      const protectedIds = await this.protectedProfiles(task, scope.chatId);
      if (protectedIds.includes(profileId)) {
        throw new Error(
          "Forbidden error. The customer and current assignee must remain in the task chat",
        );
      }
      const relation = this.subject.modules.social.profilesToChats;
      const members = await relation.find(
        criteria({ chatId: scope.chatId, profileId }),
      );
      if (!members.length) {
        throw new Error("Not Found error. Chat participant is unavailable");
      }
      for (const member of members) {
        await relation.delete({ id: member.id });
      }
      return members;
    });
  }

  private async assertOwnerScope(scope: IScope, actorId: string) {
    const current = await this.scope(actorId, scope.chatId);
    if (current?.taskId !== scope.taskId || current.storeId !== scope.storeId) {
      throw new Error("Forbidden error. Chat owner access is required");
    }
  }
}
