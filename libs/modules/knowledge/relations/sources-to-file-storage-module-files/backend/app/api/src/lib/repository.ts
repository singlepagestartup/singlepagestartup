import "reflect-metadata";
import { injectFromBase, injectable } from "inversify";
import {
  type IReadProjection,
  activeRecord,
  DatabaseRepository,
  trackRepositoryRead,
} from "@sps/shared-backend-api";
import { Table } from "@sps/knowledge/relations/sources-to-file-storage-module-files/backend/repository/database";
import { and, eq } from "drizzle-orm";

@injectable()
@injectFromBase()
export class Repository extends DatabaseRepository<typeof Table> {
  indexBindings() {
    return this.scopedProjection("index_bindings", undefined, false, null, {
      sourceId: Table.sourceId,
      fileStorageModuleFileId: Table.fileStorageModuleFileId,
    }) as unknown as IReadProjection<
      Pick<typeof Table.$inferSelect, "sourceId" | "fileStorageModuleFileId">
    >;
  }

  async lockById(id: string) {
    await trackRepositoryRead(Table, this.db, {
      and: [{ column: "id", method: "eq", value: id }],
    });
    const records = await this.db
      .select()
      .from(Table)
      .where(and(activeRecord(Table), eq(Table.id, id)))
      .for("update");

    return records[0] || null;
  }
}
