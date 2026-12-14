import { createModules } from "@sps/blog/backend/app/api/src/lib/modules";
import "reflect-metadata";
import { injectFromBase, injectable } from "inversify";
import { CRUDService } from "@sps/shared-backend-api";
import { Table } from "@sps/blog/relations/articles-to-file-storage-module-files/backend/repository/database";
import type { Repository } from "../../repository";

@injectable()
@injectFromBase()
export class Service extends CRUDService<(typeof Table)["$inferSelect"]> {
  declare repository: Repository;

  get modules() {
    return this.appAssembly.getOrCreate(createModules);
  }

  privatePlacements(articleId: string, fileId?: string) {
    return this.repository.privatePlacements(articleId, fileId);
  }

  placementsForFiles(fileIds: string[]) {
    return this.repository.placementsForFiles(fileIds);
  }

  isPublicationAttachment(fileId: string) {
    return this.repository.isPublicationAttachment(fileId);
  }
}
