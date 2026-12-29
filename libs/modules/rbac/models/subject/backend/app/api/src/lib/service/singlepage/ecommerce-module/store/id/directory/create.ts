import type { IStoreCatalogDirectoryCreate } from "@sps/rbac/models/subject/sdk/model";
import type { Service as Subject } from "../../../../index";
export class Service {
  constructor(protected readonly subject: Subject) {}
  async execute(
    actorId: string,
    storeId: string,
    input: IStoreCatalogDirectoryCreate,
  ) {
    return this.subject.storeCatalogDirectories.create(actorId, storeId, input);
  }
}
