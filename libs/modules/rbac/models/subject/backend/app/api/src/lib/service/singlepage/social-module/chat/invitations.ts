import { Service as ProfileOwnership } from "../../../startup/social-module/profile/ownership";
import { criteria, inIds } from "../../ecommerce/customer-work/utils";
import type { Service as Subject } from "../../index";

export interface IInvitationScope {
  subjectId: string;
  agentIds: readonly string[];
}

export class Service {
  constructor(protected readonly subject: Subject) {}

  async searchEmployees(
    subjectId: string,
    chatId: string,
    query: string,
    limit: number,
  ) {
    if (!(await this.privateEmployeeChat(subjectId, chatId))) return [];
    return this.subject.storeEmployees.searchDirectEmployees(
      subjectId,
      query,
      limit,
    );
  }

  async privateEmployeeChat(subjectId: string, chatId: string) {
    const { social } = this.subject.modules;
    const chat = await social.chat.findById({ id: chatId });
    if (chat?.variant !== "default" || chat.sourceSystemId) {
      return undefined;
    }

    const [members, placements, tasks, messages, owners] = await Promise.all([
      social.profilesToChats.find(criteria({ chatId })),
      social.chatsToThreads.find(criteria({ chatId })),
      social.threadsToCrmModuleTasks.channelBindings({ chatId }),
      social.chatsToMessages.find(criteria({ chatId })),
      this.subject.module.subjectsToSocialModuleChats.find(
        criteria({ socialModuleChatId: chatId }),
      ),
    ]);
    if (
      owners.length !== 1 ||
      owners[0].variant !== "owner" ||
      owners[0].subjectId !== subjectId ||
      members.length !== 1 ||
      members[0].variant !== "default" ||
      placements.length !== 1 ||
      placements[0].variant !== "default" ||
      tasks.length ||
      messages.length
    )
      return undefined;

    const { profileId } = members[0];
    const { threadId } = placements[0];
    const [ownsProfile, chats, history] = await Promise.all([
      new ProfileOwnership(this.subject).owns(subjectId, profileId),
      social.chatsToThreads.find(criteria({ threadId })),
      social.threadsToMessages.find(criteria({ threadId })),
    ]);
    if (
      !ownsProfile ||
      chats.length !== 1 ||
      chats[0].chatId !== chatId ||
      history.length
    )
      return undefined;

    return members[0];
  }

  async execute({ subjectId, agentIds }: IInvitationScope) {
    const allowed = new Set(agentIds);
    if (!allowed.size) {
      return allowed;
    }
    const module = this.subject.module;
    const profiles = module.subjectsToSocialModuleProfiles;
    const [grants, links] = await Promise.all([
      module.subjectsToEcommerceModuleStores.find(inIds("subjectId", allowed)),
      profiles.find(inIds("subjectId", allowed)),
    ]);
    for (const grant of grants) {
      if (grant.variant !== "hidden" && grant.variant !== "default") {
        allowed.delete(grant.subjectId);
      }
    }
    const related = links.filter(
      (link) =>
        allowed.has(link.subjectId) &&
        ["default", "ai-chat", "telegram-personal-ai-agent"].includes(
          link.variant,
        ),
    );
    if (!related.length) {
      return allowed;
    }
    const managers = await profiles.find(
      inIds(
        "socialModuleProfileId",
        related.map((link) => link.socialModuleProfileId),
        { variant: "assistant" },
      ),
    );
    for (const link of related) {
      const current = managers.filter(
        (entry) => entry.socialModuleProfileId === link.socialModuleProfileId,
      );
      if (
        current.some((entry) => entry.subjectId !== subjectId) ||
        (link.variant === "telegram-personal-ai-agent" && current.length !== 1)
      ) {
        allowed.delete(link.subjectId);
      }
    }
    return allowed;
  }
}
