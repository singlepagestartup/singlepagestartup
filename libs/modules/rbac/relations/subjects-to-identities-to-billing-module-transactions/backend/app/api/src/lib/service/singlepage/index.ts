import "reflect-metadata";
import type { Repository } from "../../repository";
import { injectFromBase, injectable } from "inversify";
import { CRUDService } from "@sps/shared-backend-api";
import { Table } from "@sps/rbac/relations/subjects-to-identities-to-billing-module-transactions/backend/repository/database";

@injectable()
@injectFromBase()
export class Service extends CRUDService<typeof Table.$inferSelect> {
  declare repository: Repository;
  bind(...args: Parameters<Repository["bindProviderConnection"]>) {
    return this.repository.bindProviderConnection(...args);
  }
}
