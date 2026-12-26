import "reflect-metadata";
import { injectFromBase, injectable } from "inversify";
import {
  activeRecord,
  DatabaseRepository,
  trackRepositoryRead,
} from "@sps/shared-backend-api";
import { Table } from "@sps/social/models/profile/backend/repository/database";
import { and, eq } from "drizzle-orm";

@injectable()
@injectFromBase()
export class Repository extends DatabaseRepository<typeof Table> {
  withAvatarLock<T>(id: string, operation: () => Promise<T>) {
    return this.inTransaction(async () => {
      await trackRepositoryRead(Table, this.db, {
        and: [{ column: "id", method: "eq", value: id }],
      });
      await this.db
        .select({ id: Table.id })
        .from(Table)
        .where(and(activeRecord(Table), eq(Table.id, id)))
        .for("update");
      return operation();
    });
  }

  advanceAvatarRevision(id: string, previousUpdatedAt: Date) {
    const updatedAt = new Date(
      Math.max(Date.now(), previousUpdatedAt.getTime() + 1),
    );
    return this.updateFirstByField("id", id, { updatedAt });
  }
}
