import type { Service as OrderWork } from "../index";

export class Service {
  constructor(protected readonly work: Pick<OrderWork, "artifact">) {}

  async execute(
    actorId: string,
    orderId: string,
    artifactId: string,
    method: "GET" | "HEAD",
    storeId?: string,
  ) {
    return this.work.artifact(actorId, orderId, artifactId, method, storeId);
  }
}
