import "reflect-metadata";
import { injectFromBase, injectable } from "inversify";
import { DatabaseRepository } from "@sps/shared-backend-api";
import { Table } from "@sps/ecommerce/relations/attributes-to-billing-module-currencies/backend/repository/database";

@injectable()
@injectFromBase()
export class Repository extends DatabaseRepository<typeof Table> {
  static assertWritable(variant?: unknown) {
    if (variant === "bank-base-currency" || variant === "bank-quote-currency") {
      throw new Error(
        "Conflict error. Currency and offer links of a published bank price are immutable",
      );
    }
  }

  protected override async beforeLifecycleChange(
    _action: "delete" | "restore" | "destroy",
    record: typeof Table.$inferSelect,
  ) {
    Repository.assertWritable(record.variant);
  }
}
