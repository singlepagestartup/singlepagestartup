import { createModule } from "../module";
import { createModules } from "@sps/social/backend/app/api/src/lib/modules";
import "reflect-metadata";
import { injectFromBase, injectable } from "inversify";
import { CRUDService } from "@sps/shared-backend-api";
import type { Repository } from "../../repository";
import { Table } from "@sps/social/relations/chats-to-threads/backend/repository/database";

@injectable()
@injectFromBase()
export class Service extends CRUDService<(typeof Table)["$inferSelect"]> {
  private linked?: (threadId: string) => Promise<void>;

  configureLinked(listener: (threadId: string) => Promise<void>) {
    this.linked = listener;
  }

  protected override insert(data: Record<string, unknown>) {
    if (!this.linked) return super.insert(data);
    const linked = this.linked;
    return (this.repository as Repository).inTransaction(async () => {
      const row = await super.insert(data);
      await linked(row.threadId);
      return row;
    });
  }

  get modules() {
    return this.appAssembly.getOrCreate(createModules);
  }

  get module() {
    return this.appAssembly.getOrCreate(createModule);
  }
}
