import { createModule } from "../module";
import { createModules } from "@sps/social/backend/app/api/src/lib/modules";
import "reflect-metadata";
import { injectFromBase, injectable } from "inversify";
import { CRUDService } from "@sps/shared-backend-api";
import { Table } from "@sps/social/relations/threads-to-messages/backend/repository/database";

import type { Repository } from "../../repository";

@injectable()
@injectFromBase()
export class Service extends CRUDService<(typeof Table)["$inferSelect"]> {
  declare repository: Repository;

  append({ data }: { data: Parameters<Repository["append"]>[0] }) {
    return this.module.message.recordLink(() => this.repository.append(data));
  }

  recentThrough(threadId: string, placementId: string, limit: number) {
    return this.repository.recentThrough(threadId, placementId, limit);
  }

  protected override insert(data: Record<string, unknown>) {
    return this.module.message.recordLink(() => super.insert(data));
  }

  get modules() {
    return this.appAssembly.getOrCreate(createModules);
  }

  get module() {
    return this.appAssembly.getOrCreate(createModule);
  }
}
