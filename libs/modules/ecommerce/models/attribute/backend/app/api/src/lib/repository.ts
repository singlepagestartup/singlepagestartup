import "reflect-metadata";
import { injectFromBase, injectable } from "inversify";
import { DatabaseRepository } from "@sps/shared-backend-api";
import { Table } from "@sps/ecommerce/models/attribute/backend/repository/database";

@injectable()
@injectFromBase()
export class Repository extends DatabaseRepository<typeof Table> {
  static assertWritable(
    record: { variant?: unknown; bankPrice?: unknown } | null,
  ) {
    if (record?.variant === "bank-price" || record?.bankPrice != null) {
      throw new Error(
        "Conflict error. Publish a new bank price to change its terms",
      );
    }
  }

  protected override async beforeLifecycleChange(
    _action: "delete" | "restore" | "destroy",
    record: typeof Table.$inferSelect,
  ) {
    Repository.assertWritable(record);
  }
}
