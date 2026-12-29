import type { Service as Subject } from "../../../../../index";

export class Service {
  constructor(protected readonly subject: Subject) {}

  async execute(actorId: string, storeId: string) {
    await this.subject.storeAccess.taskAccess(actorId, storeId);
    const { offers } = await this.subject.storeCatalogue.catalogue(
      storeId,
      false,
    );
    return offers;
  }
}
