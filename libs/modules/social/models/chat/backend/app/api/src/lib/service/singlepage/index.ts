import { createModule } from "../module";
import { createModules } from "@sps/social/backend/app/api/src/lib/modules";
import "reflect-metadata";
import { injectFromBase, injectable } from "inversify";
import { CRUDService } from "@sps/shared-backend-api";
import type { Repository } from "../../repository";
import { Table } from "@sps/social/models/chat/backend/repository/database";

@injectable()
@injectFromBase()
export class Service extends CRUDService<(typeof Table)["$inferSelect"]> {
  declare repository: Repository;

  async destroyContents(
    chatId: string,
    removeMembershipAccess: () => Promise<void>,
  ) {
    const { messages, actions, threads } =
      await this.repository.lockExclusiveContents(chatId);
    await removeMembershipAccess();
    const files = await this.repository.detachFiles(chatId, messages);
    for (const id of messages) {
      await this.module.message.destroyWithChat(id);
    }
    for (const id of actions) {
      await this.module.action.destroyWithChat(id);
    }
    for (const id of threads) {
      await this.module.thread.destroyWithChat(id);
    }
    return files;
  }

  get modules() {
    return this.appAssembly.getOrCreate(createModules);
  }

  get module() {
    return this.appAssembly.getOrCreate(createModule);
  }
}
