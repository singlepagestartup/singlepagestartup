import "reflect-metadata";
import { injectFromBase, injectable } from "inversify";
import {
  DatabaseRepository,
  withConsistencyTransaction,
} from "@sps/shared-backend-api";
import { Table } from "@sps/ecommerce/relations/stores-to-crm-module-funnels/backend/repository/database";
@injectable()
@injectFromBase()
export class Repository extends DatabaseRepository<typeof Table> {
  transaction<T>(operation: () => Promise<T>) {
    return withConsistencyTransaction(this.db, operation);
  }
  async claim(storeId: string, funnelId: string, base: string) {
    for (let i = 1; ; i++) {
      const slug = i === 1 ? base : base + "-" + i;
      const [row] = await this.db
        .insert(Table)
        .values({ storeId, funnelId, slug })
        .onConflictDoNothing({ target: [Table.storeId, Table.slug] })
        .returning();
      if (row) return row;
    }
  }
}
