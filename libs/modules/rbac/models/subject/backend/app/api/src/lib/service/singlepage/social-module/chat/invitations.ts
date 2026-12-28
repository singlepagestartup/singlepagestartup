import { inIds } from "../../ecommerce/customer-work/utils";
import type { Service as Subject } from "../../index";

export interface IInvitationScope {
  subjectId: string;
  agentIds: readonly string[];
}

export class Service {
  constructor(protected readonly subject: Subject) {}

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
