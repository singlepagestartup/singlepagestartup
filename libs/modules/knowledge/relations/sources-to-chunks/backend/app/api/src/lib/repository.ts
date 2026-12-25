import "reflect-metadata";
import { injectFromBase, injectable } from "inversify";
import {
  activeRecord,
  DatabaseRepository,
  trackRepositoryRead,
} from "@sps/shared-backend-api";
import { Table } from "@sps/knowledge/relations/sources-to-chunks/backend/repository/database";
import { and, asc, inArray, sql } from "drizzle-orm";

@injectable()
@injectFromBase()
export class Repository extends DatabaseRepository<typeof Table> {
  async removeDerivedLinks(sourceIds: string[]) {
    if (!sourceIds.length) return [];
    // Reindexing supersedes even hidden links to the old version.
    await trackRepositoryRead(
      Table,
      this.db,
      { and: [{ column: "sourceId", method: "inArray", value: sourceIds }] },
      { endpoints: false },
    );
    const links = await this.db
      .select({ id: Table.id, chunkId: Table.chunkId })
      .from(Table)
      .where(inArray(Table.sourceId, sourceIds))
      .orderBy(asc(Table.id))
      .for("update");
    for (const link of links) await this.purgeForMaintenance(link.id);
    return links.map(({ chunkId }) => chunkId);
  }

  async forChunkIds(ids: string[]) {
    if (!ids.length) return [];
    await trackRepositoryRead(Table, this.db, {
      and: [{ column: "chunkId", method: "inArray", value: ids }],
    });
    return this.db
      .select()
      .from(Table)
      .where(
        and(
          activeRecord(Table),
          sql`${Table.chunkId} = ANY(${sql.param(ids)}::uuid[])`,
        ),
      );
  }
}
