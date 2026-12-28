import type { Service as OrderWork } from "../../index";

export class Service {
  constructor(
    protected readonly work: Pick<OrderWork, "withKnowledgeArtifact">,
  ) {}

  async execute(customerId: string, orderId: string, artifactId: string) {
    return this.work.withKnowledgeArtifact(
      customerId,
      orderId,
      artifactId,
      false,
      async (personal, profileId, origin) => {
        await personal.removeOrderArtifact(customerId, profileId, origin);
        return { profileId, sourceId: null };
      },
    );
  }
}
