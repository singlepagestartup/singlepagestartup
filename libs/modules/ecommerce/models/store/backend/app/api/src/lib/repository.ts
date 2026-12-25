import "reflect-metadata";
import { eq } from "drizzle-orm";
import { Table as StoreFunnel } from "@sps/ecommerce/relations/stores-to-crm-module-funnels/backend/repository/database";
import { injectFromBase, injectable } from "inversify";
import {
  trackRepositoryRead,
  DatabaseRepository,
} from "@sps/shared-backend-api";
import { Table } from "@sps/ecommerce/models/store/backend/repository/database";

@injectable()
@injectFromBase()
export class Repository extends DatabaseRepository<typeof Table> {
  protected override async beforeLifecycleChange(
    action: "delete" | "restore" | "destroy",
    record: typeof Table.$inferSelect,
  ) {
    if (action !== "delete") return;
    // The association retains the funnel even before the first task exists.
    await trackRepositoryRead(
      StoreFunnel,
      this.db,
      { and: [{ column: "storeId", method: "eq", value: record.id }] },
      { endpoints: false },
    );
    const [linked] = await this.db
      .select({ id: StoreFunnel.id })
      .from(StoreFunnel)
      .where(eq(StoreFunnel.storeId, record.id))
      .limit(1);
    if (linked)
      throw new Error(
        "Conflict error. A store with a retained funnel cannot be deleted",
      );
  }
}
