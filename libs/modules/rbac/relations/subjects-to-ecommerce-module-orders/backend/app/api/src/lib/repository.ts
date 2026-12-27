import "reflect-metadata";
import { injectFromBase, injectable } from "inversify";
import { and, eq } from "drizzle-orm";
import { activeRecord, DatabaseRepository } from "@sps/shared-backend-api";
import { Table } from "@sps/rbac/relations/subjects-to-ecommerce-module-orders/backend/repository/database";

@injectable()
@injectFromBase()
export class Repository extends DatabaseRepository<typeof Table> {
  async lockBuyer(subjectId: string, orderId: string) {
    await this.trackRead({
      and: [
        { column: "subjectId", method: "eq", value: subjectId },
        { column: "ecommerceModuleOrderId", method: "eq", value: orderId },
      ],
    });
    await this.db
      .select({ id: Table.id })
      .from(Table)
      .where(
        and(
          activeRecord(Table),
          eq(Table.subjectId, subjectId),
          eq(Table.ecommerceModuleOrderId, orderId),
        ),
      )
      .orderBy(Table.id)
      .for("share");
  }
}
