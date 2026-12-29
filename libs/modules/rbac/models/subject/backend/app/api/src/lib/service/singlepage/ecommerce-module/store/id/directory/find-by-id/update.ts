import type { IStoreCatalogDirectoryUpdate } from "@sps/rbac/models/subject/sdk/model";
import type { Service as Subject } from "../../../../../index";
export class Service {
  constructor(protected readonly subject: Subject) {}
  async execute(
    actorId: string,
    storeId: string,
    recordId: string,
    input: IStoreCatalogDirectoryUpdate,
    token?: string,
  ) {
    return this.subject.storeCatalogDirectories.update(
      actorId,
      storeId,
      recordId,
      input,
      token,
    );
  }
}
