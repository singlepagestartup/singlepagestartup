import { createModule } from "../module";
import { createModules } from "@sps/social/backend/app/api/src/lib/modules";
import "reflect-metadata";
import { injectFromBase, injectable } from "inversify";
import { CRUDService, wouldExposeContents } from "@sps/shared-backend-api";
import type { Repository } from "../../repository";
import { Table } from "@sps/social/models/chat/backend/repository/database";

@injectable()
@injectFromBase()
export class Service extends CRUDService<(typeof Table)["$inferSelect"]> {
  declare repository: Repository;

  protected override async beforeLifecycleChange(
    action: "delete" | "restore" | "destroy",
    chat: typeof Table.$inferSelect,
  ) {
    if (
      action === "destroy" &&
      (await wouldExposeContents(this.repository.db, Table, chat.id))
    ) {
      throw new Error(
        "Conflict error. Restore the chat and remove its remaining messages, actions or threads first",
      );
    }
  }

  get modules() {
    return this.appAssembly.getOrCreate(createModules);
  }

  get module() {
    return this.appAssembly.getOrCreate(createModule);
  }
}
