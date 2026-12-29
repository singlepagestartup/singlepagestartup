import type { Service as Subject } from "../../../../index";
export class Service {
  constructor(protected readonly subject: Subject) {}
  async execute(
    actorId: string,
    storeId: string,
    offset: number,
    limit: number,
    search?: string,
  ) {
    return this.subject.storeProducts.list(
      actorId,
      storeId,
      offset,
      limit,
      search,
    );
  }
}
