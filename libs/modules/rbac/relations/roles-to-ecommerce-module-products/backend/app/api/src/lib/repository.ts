import { eq } from "drizzle-orm";
import {
  trackRepositoryRead,
  DatabaseRepository,
  registerRecordEndpoint,
} from "@sps/shared-backend-api";
import { Table as Product } from "@sps/ecommerce/models/product/backend/repository/database";
import "reflect-metadata";
import { injectFromBase, injectable } from "inversify";

import { Table } from "@sps/rbac/relations/roles-to-ecommerce-module-products/backend/repository/database";

registerRecordEndpoint(Table, Table.ecommerceModuleProductId, Product);

@injectable()
@injectFromBase()
export class Repository extends DatabaseRepository<typeof Table> {
  async hasStoredRole(roleId: string) {
    await trackRepositoryRead(Table, this.db, {
      and: [{ column: "roleId", method: "eq", value: roleId }],
    });
    return Boolean(await this.db.$count(Table, eq(Table.roleId, roleId)));
  }
}
