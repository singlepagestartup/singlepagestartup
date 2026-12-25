import "reflect-metadata";
import { injectFromBase, injectable } from "inversify";
import {
  activeRecord,
  DatabaseRepository,
  withConsistencyTransaction,
  trackRepositoryRead,
} from "@sps/shared-backend-api";
import type { IChunkOwnership } from "@sps/knowledge/models/chunk/backend/app/api/src/lib/repository";
import { Table } from "@sps/knowledge/models/source/backend/repository/database";
import { Table as SourceFile } from "@sps/knowledge/relations/sources-to-file-storage-module-files/backend/repository/database";
import { Table as SourceChunk } from "@sps/knowledge/relations/sources-to-chunks/backend/repository/database";
import { and, asc, eq, inArray, isNull, isNotNull, ne, sql } from "drizzle-orm";

type IndexAttempts = NonNullable<(typeof Table.$inferSelect)["indexAttempts"]>;

@injectable()
@injectFromBase()
export class Repository extends DatabaseRepository<typeof Table> {
  static readonly chunkOwnership: IChunkOwnership = {
    visible(id, includeUnlinked) {
      // Creation precedes the first link. Search always requires a live source.
      const linked = sql`exists (
        select 1 from ${SourceChunk} join ${Table} on ${Table.id} = ${SourceChunk.sourceId}
        where ${SourceChunk.chunkId} = ${id} and ${SourceChunk.deletedAt} is null and ${activeRecord(Table)}
      )`;
      return includeUnlinked
        ? sql`(not exists (select 1 from ${SourceChunk} where ${SourceChunk.chunkId} = ${id}) or ${linked})`
        : linked;
    },
    track: (db) => trackRepositoryRead(SourceChunk, db),
    async linked(db, id) {
      // Hidden associations still own the text until permanent removal.
      await trackRepositoryRead(
        SourceChunk,
        db,
        { and: [{ column: "chunkId", method: "eq", value: id }] },
        { endpoints: false },
      );
      const [link] = await db
        .select({ id: SourceChunk.id })
        .from(SourceChunk)
        .where(eq(SourceChunk.chunkId, id))
        .limit(1);
      return Boolean(link);
    },
  };

  // Capture ownership under the Source lock before FK cascades remove the links.
  async retainedChildren(id: string) {
    await trackRepositoryRead(Table, this.db, {
      and: [{ column: "id", method: "eq", value: id }],
    });
    await this.db
      .select({ id: Table.id })
      .from(Table)
      .where(eq(Table.id, id))
      .for("update");
    await trackRepositoryRead(
      SourceFile,
      this.db,
      { and: [{ column: "sourceId", method: "eq", value: id }] },
      { endpoints: false },
    );
    const links = await this.db
      .select({
        variant: SourceFile.variant,
        fileStorageModuleFileId: SourceFile.fileStorageModuleFileId,
      })
      .from(SourceFile)
      .where(eq(SourceFile.sourceId, id))
      .orderBy(asc(SourceFile.fileStorageModuleFileId))
      .for("update");
    await trackRepositoryRead(
      SourceChunk,
      this.db,
      { and: [{ column: "sourceId", method: "eq", value: id }] },
      { endpoints: false },
    );
    const chunks = await this.db
      .select({ id: SourceChunk.chunkId })
      .from(SourceChunk)
      .where(eq(SourceChunk.sourceId, id))
      .for("update");
    return { links, chunkIds: chunks.map(({ id }) => id) };
  }

  async attachedSources(fileId: string) {
    // Invalidation includes hidden owners. Otherwise restore can publish stale file content.
    await trackRepositoryRead(
      SourceFile,
      this.db,
      {
        and: [
          { column: "fileStorageModuleFileId", method: "eq", value: fileId },
        ],
      },
      { endpoints: false },
    );
    await trackRepositoryRead(Table, this.db);
    return this.db
      .select()
      .from(Table)
      .where(
        inArray(
          Table.id,
          this.db
            .select({ id: SourceFile.sourceId })
            .from(SourceFile)
            .where(
              and(
                eq(SourceFile.fileStorageModuleFileId, fileId),
                isNull(SourceFile.deletedAt),
              ),
            ),
        ),
      )
      .orderBy(asc(Table.id))
      .for("update");
  }

  async clearHiddenIndex(id: string, content: string, contentHash: string) {
    await this.db
      .update(Table)
      .set({
        content,
        contentHash,
        description: null,
        indexedContentHash: null,
        lastIndexedAt: null,
      })
      .where(and(eq(Table.id, id), isNotNull(Table.deletedAt)));
  }

  private checkIndexAttemptQuery(
    props?: Parameters<DatabaseRepository<typeof Table>["find"]>[0],
  ) {
    for (const clauses of [
      props?.params?.filters?.and,
      props?.params?.orderBy?.and,
    ]) {
      if (!Array.isArray(clauses)) {
        continue;
      }
      if (
        clauses.some(
          (clause) =>
            typeof clause?.column === "string" &&
            clause.column.split("->>")[0] === "indexAttempts",
        )
      ) {
        throw new Error(
          "Validation error. Unknown public Knowledge Source column",
        );
      }
    }
  }

  override async find(
    props?: Parameters<DatabaseRepository<typeof Table>["find"]>[0],
  ) {
    this.checkIndexAttemptQuery(props);
    return super.find(props);
  }

  override async count(
    props?: Parameters<DatabaseRepository<typeof Table>["count"]>[0],
  ) {
    this.checkIndexAttemptQuery(props);
    return super.count(props);
  }

  async indexAttempts(sourceId: string): Promise<IndexAttempts> {
    await trackRepositoryRead(Table, this.db, {
      and: [{ column: "id", method: "eq", value: sourceId }],
    });
    const [row] = await this.db
      .select({ attempts: Table.indexAttempts })
      .from(Table)
      .where(and(activeRecord(Table), eq(Table.id, sourceId)));
    return row?.attempts ?? {};
  }

  async saveIndexAttempts(sourceId: string, attempts: IndexAttempts) {
    await this.db
      .update(Table)
      .set({ indexAttempts: attempts })
      .where(and(activeRecord(Table), eq(Table.id, sourceId)));
  }

  transaction<T>(operation: (tx: typeof this.db) => Promise<T>) {
    return withConsistencyTransaction(this.db, () => operation(this.db));
  }
  readSnapshot<T>(operation: (tx: typeof this.db) => Promise<T>) {
    return this.db.transaction(operation, {
      isolationLevel: "repeatable read",
      accessMode: "read only",
    });
  }

  async lock(ids: string[]) {
    if (!ids.length) return [];
    await trackRepositoryRead(Table, this.db, {
      and: [{ column: "id", method: "inArray", value: ids }],
    });
    return this.db
      .select()
      .from(Table)
      .where(and(activeRecord(Table), inArray(Table.id, [...new Set(ids)])))
      .orderBy(asc(Table.id))
      .for("update");
  }

  async lockSlug(slug: string) {
    await this.db.execute(sql`SELECT pg_advisory_xact_lock(hashtext(${slug}))`);
  }
  async freshHeaders(ids: string[], includeCustomerMemory = false) {
    if (!ids.length) return [];
    await trackRepositoryRead(Table, this.db, {
      and: [{ column: "id", method: "inArray", value: ids }],
    });
    return this.db
      .select({
        id: Table.id,
        title: Table.title,
        contentHash: Table.contentHash,
        indexedContentHash: Table.indexedContentHash,
      })
      .from(Table)
      .where(
        and(
          activeRecord(Table),
          sql`${Table.id} = ANY(${sql.param(ids)}::uuid[]) AND ${Table.indexedContentHash} = ${Table.contentHash}`,
          includeCustomerMemory
            ? undefined
            : ne(Table.variant, "customer-memory"),
        ),
      );
  }

  async privateSourceIds() {
    await trackRepositoryRead(Table, this.db, {
      and: [{ column: "variant", method: "eq", value: "customer-memory" }],
    });
    const rows = await this.db
      .select({ id: Table.id })
      .from(Table)
      .where(and(activeRecord(Table), eq(Table.variant, "customer-memory")));
    return rows.map(({ id }) => id);
  }
}
