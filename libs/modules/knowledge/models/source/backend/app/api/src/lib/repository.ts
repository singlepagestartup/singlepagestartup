import "reflect-metadata";
import { injectFromBase, injectable } from "inversify";
import {
  activeRecord,
  DatabaseRepository,
  withConsistencyTransaction,
  trackRepositoryRead,
} from "@sps/shared-backend-api";
import { Table } from "@sps/knowledge/models/source/backend/repository/database";
import { Table as SourceFile } from "@sps/knowledge/relations/sources-to-file-storage-module-files/backend/repository/database";
import { Table as SourceChunk } from "@sps/knowledge/relations/sources-to-chunks/backend/repository/database";
import { and, asc, eq, inArray, isNull, isNotNull, ne, sql } from "drizzle-orm";

import { Table as Chunk } from "@sps/knowledge/models/chunk/backend/repository/database";

type IndexAttempts = NonNullable<(typeof Table.$inferSelect)["indexAttempts"]>;

@injectable()
@injectFromBase()
export class Repository extends DatabaseRepository<typeof Table> {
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

  /** Rank only current, public index entries, without loading Source text. */
  async searchPublicIndex(props: {
    embedding: number[];
    topK: number;
    minSimilarity?: number;
    embeddingIndex?: string;
  }) {
    await trackRepositoryRead(SourceChunk, this.db);
    const vector = `[${props.embedding.join(",")}]`;
    const distance = sql<number>`${Chunk.embedding} <=> ${vector}::vector`;
    const rows = await this.db
      .select({
        id: Chunk.id,
        text: Chunk.text,
        chunkIndex: Chunk.chunkIndex,
        metadata: Chunk.metadata,
        distance,
        similarity: sql<number>`1 - (${distance})`,
        sourceId: Table.id,
        sourceTitle: Table.title,
        sourceVersion: Table.contentHash,
      })
      .from(Chunk)
      .innerJoin(SourceChunk, eq(SourceChunk.chunkId, Chunk.id))
      .innerJoin(Table, eq(Table.id, SourceChunk.sourceId))
      .where(
        and(
          activeRecord(Chunk),
          isNull(SourceChunk.deletedAt),
          activeRecord(Table),
          eq(Table.indexedContentHash, Table.contentHash),
          ne(Table.variant, "customer-memory"),
          props.embeddingIndex
            ? sql`${Chunk.metadata}->>'embeddingIndex' = ${props.embeddingIndex}`
            : sql`${Chunk.metadata}->>'embeddingIndex' IS NULL`,
          sql`1 - (${distance}) >= ${props.minSimilarity ?? -1}`,
        ),
      )
      .orderBy(distance)
      .limit(props.topK);
    return rows.map((row) => ({
      ...row,
      distance: Number(row.distance),
      similarity: Number(row.similarity),
    }));
  }
}
