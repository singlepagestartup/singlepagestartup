import { getTableColumns } from "drizzle-orm";
import "reflect-metadata";
import { injectFromBase, injectable } from "inversify";
import {
  DatabaseRepository,
  type IReadProjection,
} from "@sps/shared-backend-api";
import { Table } from "@sps/rbac/relations/subjects-to-billing-module-transactions/backend/repository/database";
@injectable()
@injectFromBase()
export class Repository extends DatabaseRepository<typeof Table> {
  workReceiptProjection(alias: string) {
    return this.scopedProjection(
      alias,
      undefined,
      false,
      this.readScope,
      getTableColumns(this.Table),
    ) as unknown as IReadProjection<typeof Table.$inferSelect>;
  }
}
