import type { Service as Subject } from "../../index";

export class Service {
  constructor(protected readonly subject: Subject) {}

  async storeAgent(storeId: string, subjectId: string) {
    const grants = await this.subject.storeAccess.grants({ subjectId });
    if (
      !grants.some(
        (grant) =>
          grant.variant === "crm-agent" &&
          grant.ecommerceModuleStoreId === storeId,
      ) ||
      grants.some(({ variant }) => variant === "assistant")
    ) {
      return undefined;
    }
    const agent = await this.subject.findById({ id: subjectId });
    if (agent?.variant !== "agent") {
      return undefined;
    }
    const profile = await this.subject.storeEmployees.agentProfile(subjectId);
    const name = profile
      ? this.subject.storeEmployees.name(profile)
      : agent.slug;
    return {
      id: subjectId,
      name,
      kind: "ai" as const,
      profileId: profile?.id,
      profile,
    };
  }
}
