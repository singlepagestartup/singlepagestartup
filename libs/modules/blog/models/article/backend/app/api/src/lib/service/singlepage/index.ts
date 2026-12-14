import { createModule } from "../module";
import { createModules } from "@sps/blog/backend/app/api/src/lib/modules";
import "reflect-metadata";
import { injectFromBase, injectable } from "inversify";
import { CRUDService } from "@sps/shared-backend-api";
import { Table } from "@sps/blog/models/article/backend/repository/database";
import type { Repository } from "../../repository";

@injectable()
@injectFromBase()
export class Service extends CRUDService<(typeof Table)["$inferSelect"]> {
  declare repository: Repository;

  get modules() {
    return this.appAssembly.getOrCreate(createModules);
  }

  get module() {
    return this.appAssembly.getOrCreate(createModule);
  }

  withArticleWriteLock<T>(id: string, operation: () => Promise<T>) {
    return this.repository.inTransaction(async () => {
      await this.repository.lockForWrite(id);
      return operation();
    });
  }

  override delete(props: { id: string }) {
    return this.withArticleWriteLock(props.id, async () => {
      await this.module.articlesToWebsiteBuilderModuleWidgets.preservePrivateWidgets(
        props.id,
      );
      return super.delete(props);
    });
  }
}
