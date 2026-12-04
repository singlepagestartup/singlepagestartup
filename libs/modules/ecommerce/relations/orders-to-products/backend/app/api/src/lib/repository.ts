import "reflect-metadata";
import { injectFromBase, injectable } from "inversify";
import { DatabaseRepository } from "@sps/shared-backend-api";
import { eq } from "drizzle-orm";
import { Table } from "@sps/ecommerce/relations/orders-to-products/backend/repository/database";

@injectable()
@injectFromBase()
export class Repository extends DatabaseRepository<typeof Table> {
  async lockLine(id: string) {
    await this.db
      .select({ id: Table.id })
      .from(Table)
      .where(eq(Table.id, id))
      .for("update");
  }
}
