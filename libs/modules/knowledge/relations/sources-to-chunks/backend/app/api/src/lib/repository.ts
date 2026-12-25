import "reflect-metadata";
import { injectFromBase, injectable } from "inversify";
import {
  DatabaseRepository,
  trackRepositoryRead,
} from "@sps/shared-backend-api";
import { Table } from "@sps/knowledge/relations/sources-to-chunks/backend/repository/database";
import { asc, eq, inArray } from "drizzle-orm";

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

  async linked(id: string) {
    // Reindexing must preserve chunks held by a hidden source or placement.
    await trackRepositoryRead(
      Table,
      this.db,
      {
        and: [{ column: "chunkId", method: "eq", value: id }],
      },
      { endpoints: false },
    );
    const [link] = await this.db
      .select({ id: Table.id })
      .from(Table)
      .where(eq(Table.chunkId, id))
      .limit(1);
    return Boolean(link);
  }
}
