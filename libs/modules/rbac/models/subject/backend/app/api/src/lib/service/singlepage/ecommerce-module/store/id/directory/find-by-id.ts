import type { TStoreCatalogDirectoryKind } from "@sps/rbac/models/subject/sdk/model";
import type { Service as Subject } from "../../../../index";
export class Service {
  constructor(protected readonly subject: Subject) {}
  async execute(
    actorId: string,
    storeId: string,
    kind: TStoreCatalogDirectoryKind,
    recordId: string,
    token?: string,
  ) {
    return this.subject.storeCatalogDirectories.detail(
      actorId,
      storeId,
      kind,
      recordId,
      token,
    );
  }
}
