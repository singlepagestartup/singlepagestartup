import type { Repository } from "../../repository";
import "reflect-metadata";
import { injectFromBase, injectable } from "inversify";
import { CRUDService } from "@sps/shared-backend-api";
import { Table } from "@sps/social/relations/profiles-to-knowledge-module-sources-to-ecommerce-module-stores-to-products/backend/repository/database";

@injectable()
@injectFromBase()
export class Service extends CRUDService<typeof Table.$inferSelect> {
  scopeHistory(alias: string) {
    return (this.repository as Repository).scopeHistory(alias);
  }
}
