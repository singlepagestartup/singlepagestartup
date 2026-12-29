import type { Service as Subject } from "../../index";
import { criteria, inIds } from "../../ecommerce/customer-work/utils";

export interface IScope {
  subjectId: string;
  chatId: string;
  targetProfileId?: string;
}

export class Service {
  constructor(protected readonly subject: Subject) {}

  withLock<T>(chatId: string, operation: () => Promise<T>) {
    return this.subject.repository.withChatSettingsLock(chatId, operation);
  }

  async execute({ subjectId, chatId, targetProfileId }: IScope, lock = false) {
    const membership = this.subject.modules.social.profilesToChats;
    const assignments = this.subject.module.subjectsToSocialModuleProfiles;
    const ownership = this.subject.module.subjectsToSocialModuleChats;
    const ownerFilter = criteria({
      subjectId,
      socialModuleChatId: chatId,
      variant: "owner",
    });
    const owners = await ownership.find(ownerFilter);
    if (owners.length !== 1) {
      return [];
    }
    const query = criteria({
      chatId,
      ...(targetProfileId && { profileId: targetProfileId }),
    });
    let placements = await membership.find(query);
    if (lock) {
      await ownership.lockRecord(owners[0].id);
      for (const edge of placements) {
        await membership.lockRecord(edge.id);
      }
      if (!(await this.subject.chatOwnership.isOwner(subjectId, chatId))) {
        return [];
      }
      placements = await membership.find(query);
    }
    const ids = [
      ...new Set(
        placements
          .filter((entry) => entry.variant !== "hidden")
          .map((entry) => entry.profileId),
      ),
    ];
    if (!ids.length) {
      return [];
    }
    const profiles = await this.subject.modules.social.profile.find(
      inIds("id", ids, { variant: "artificial-intelligence" }),
    );
    if (!profiles.length) {
      return [];
    }
    const active = profiles.map(({ id }) => id);
    const filter = inIds("socialModuleProfileId", active);
    let links = await assignments.find(filter);
    if (lock) {
      for (const link of links) {
        await assignments.lockRecord(link.id);
      }
      links = await assignments.find(filter);
    }
    const managed = new Set(
      links
        .filter(
          (link) =>
            link.variant === "assistant" && link.subjectId === subjectId,
        )
        .map(({ socialModuleProfileId }) => socialModuleProfileId),
    );
    if (!managed.size) {
      return [];
    }
    const agentIds = links
      .filter(
        (link) =>
          managed.has(link.socialModuleProfileId) &&
          ["default", "ai-chat", "telegram-personal-ai-agent"].includes(
            link.variant,
          ),
      )
      .map((link) => link.subjectId);
    if (!agentIds.length) {
      return [];
    }
    const agents = await this.subject.find(
      inIds("id", agentIds, { variant: "agent" }),
    );
    const permitted = new Set(agents.map(({ id }) => id));
    const employees =
      await this.subject.module.subjectsToEcommerceModuleStores.find(
        inIds("subjectId", agentIds, { variant: "crm-agent" }),
      );
    for (const grant of employees) {
      permitted.delete(grant.subjectId);
    }
    return profiles.filter((profile) => {
      const current = links.filter(
        ({ socialModuleProfileId }) => socialModuleProfileId === profile.id,
      );
      const identities = current.filter((link) =>
        ["default", "ai-chat", "telegram-personal-ai-agent"].includes(
          link.variant,
        ),
      );
      return (
        managed.has(profile.id) &&
        current.length === 2 &&
        identities.length === 1 &&
        permitted.has(identities[0].subjectId)
      );
    });
  }
}
