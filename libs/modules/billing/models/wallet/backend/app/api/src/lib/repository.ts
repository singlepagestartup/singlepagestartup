import "reflect-metadata";
import { injectFromBase, injectable } from "inversify";
import { DatabaseRepository } from "@sps/shared-backend-api";
import { Table } from "@sps/billing/models/wallet/backend/repository/database";

@injectable()
@injectFromBase()
export class Repository extends DatabaseRepository<typeof Table> {
  guardRemoval?: (db: Repository["db"], id: string) => Promise<void>;

  protected override async beforeLifecycleChange(
    action: "delete" | "restore" | "destroy",
    record: typeof Table.$inferSelect,
  ) {
    if (action === "restore") {
      return;
    }
    if (!this.guardRemoval) {
      throw new Error("Configuration error. Missing wallet removal guard");
    }
    await this.guardRemoval(this.db, record.id);
  }
}
