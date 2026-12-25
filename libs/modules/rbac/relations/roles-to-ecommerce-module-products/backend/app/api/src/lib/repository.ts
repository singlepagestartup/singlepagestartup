import { and, inArray } from "drizzle-orm";
import { Table as Product } from "@sps/ecommerce/models/product/backend/repository/database";
import { Repository as RoleRepository } from "@sps/rbac/models/role/backend/app/api/src/lib/repository";
import "reflect-metadata";
import { injectFromBase, injectable } from "inversify";
import {
  activeRecord,
  DatabaseRepository,
  registerRecordEndpoint,
} from "@sps/shared-backend-api";
import { Table } from "@sps/rbac/relations/roles-to-ecommerce-module-products/backend/repository/database";

registerRecordEndpoint(Table, Table.ecommerceModuleProductId, Product);

@injectable()
@injectFromBase()
export class Repository extends DatabaseRepository<typeof Table> {
  protected override async selectDumpRecords(
    rows: (typeof Table.$inferSelect)[],
  ) {
    if (!rows.length) {
      return rows;
    }
    const localRoles = await RoleRepository.installationRoleIds(this.db);
    // Product IDs have no foreign key here. Seed needs a product to remap the ID.
    const ids = new Set(rows.map((row) => row.ecommerceModuleProductId));
    const products = await this.db
      .select({ id: Product.id })
      .from(Product)
      .where(and(activeRecord(Product), inArray(Product.id, [...ids])));
    const existing = new Set(products.map((row) => row.id));
    return rows.filter(
      (row) =>
        !localRoles.has(row.roleId) &&
        existing.has(row.ecommerceModuleProductId),
    );
  }
}
