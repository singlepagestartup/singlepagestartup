import { createModule } from "../module";
import { createModules } from "@sps/knowledge/backend/app/api/src/lib/modules";
import "reflect-metadata";
import { injectFromBase, injectable } from "inversify";
import { CRUDService } from "@sps/shared-backend-api";
import { Table } from "@sps/knowledge/relations/sources-to-chunks/backend/repository/database";
import type { Repository } from "../../repository";

@injectable()
@injectFromBase()
export class Service extends CRUDService<(typeof Table)["$inferSelect"]> {
  get modules() {
    return this.appAssembly.getOrCreate(createModules);
  }

  get module() {
    return this.appAssembly.getOrCreate(createModule);
  }

  async removeUnlinkedChunks(ids: string[]) {
    const repository = this.repository as Repository;
    await this.module.chunk.removeUnreferenced(ids, (id) =>
      repository.linked(id),
    );
  }
  async forSources(sourceIds: string[]) {
    if (!sourceIds.length) return [];
    return this.find({
      params: {
        filters: {
          and: [{ column: "sourceId", method: "inArray", value: sourceIds }],
        },
      },
    });
  }
  async unlinkSources(sourceIds: string[]) {
    return (this.repository as Repository).removeDerivedLinks(sourceIds);
  }
}
