import type { Service as OrderWork } from "../../index";
import { isSupportedChatAttachment } from "@sps/shared-utils";

export class Service {
  constructor(
    protected readonly work: Pick<
      OrderWork,
      "withKnowledgeArtifact" | "artifact"
    >,
  ) {}

  async execute(customerId: string, orderId: string, artifactId: string) {
    return this.work.withKnowledgeArtifact(
      customerId,
      orderId,
      artifactId,
      true,
      async (personal, profileId, origin) => {
        const file = await this.work.artifact(
          customerId,
          orderId,
          artifactId,
          "GET",
        );
        if (
          !isSupportedChatAttachment({ name: file.name, type: file.mimeType })
        ) {
          throw new Error(
            "Validation error. This result format cannot be indexed",
          );
        }
        const sourceId = await personal.saveOrderArtifact(
          customerId,
          profileId,
          origin,
          new File([Uint8Array.from(file.bytes)], file.name, {
            type: file.mimeType,
          }),
        );
        return { profileId, sourceId };
      },
    );
  }
}
