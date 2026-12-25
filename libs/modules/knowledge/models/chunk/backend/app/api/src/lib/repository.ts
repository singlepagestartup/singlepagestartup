import "reflect-metadata";
import { injectFromBase, injectable } from "inversify";
import {
  activeRecord,
  DatabaseRepository,
  trackRepositoryRead,
} from "@sps/shared-backend-api";
import { Table } from "@sps/knowledge/models/chunk/backend/repository/database";
import { and, eq, sql, type SQL } from "drizzle-orm";

export interface IChunkOwnership {
  visible(id: typeof Table.id, includeUnlinked: boolean): SQL;
  track(db: Repository["db"]): Promise<void>;
  linked(db: Repository["db"], id: string): Promise<boolean>;
}

@injectable()
@injectFromBase()
export class Repository extends DatabaseRepository<typeof Table> {
  ownership?: IChunkOwnership;

  protected override async trackRead(
    filters?: Parameters<typeof trackRepositoryRead>[2],
  ) {
    await super.trackRead(filters);
    await this.ownership?.track(this.db);
  }

  protected override get readScope() {
    return this.ownership?.visible(Table.id, true) ?? sql`false`;
  }

  async purgeUnlinked(id: string) {
    await trackRepositoryRead(Table, this.db, {
      and: [{ column: "id", method: "eq", value: id }],
    });
    await this.db
      .select({ id: Table.id })
      .from(Table)
      .where(eq(Table.id, id))
      .for("update");
    if (!this.ownership) throw new Error("Missing Knowledge chunk ownership");
    if (!(await this.ownership.linked(this.db, id)))
      await this.purgeForMaintenance(id);
  }

  async hasEmbeddingIndex(ids: string[], embeddingIndex?: string) {
    if (!ids.length) {
      return false;
    }
    await trackRepositoryRead(Table, this.db, {
      and: [{ column: "id", method: "inArray", value: ids }],
    });
    const matchesIndex = embeddingIndex
      ? sql`${Table.metadata}->>'embeddingIndex' = ${embeddingIndex}`
      : sql`${Table.metadata}->>'embeddingIndex' IS NULL`;
    const [row] = await this.db
      .select({ id: Table.id })
      .from(Table)
      .where(
        and(
          activeRecord(Table),
          sql`${Table.id} = ANY(${sql.param(ids)}::uuid[])`,
          matchesIndex,
        ),
      )
      .limit(1);
    return Boolean(row);
  }

  async search(props: {
    ids?: string[];
    excludeIds?: string[];
    embedding: number[];
    topK: number;
    minSimilarity?: number;
    materialized?: boolean;
    embeddingIndex?: string;
  }) {
    if (props.ids && !props.ids.length) return [];
    await trackRepositoryRead(
      Table,
      this.db,
      props.ids
        ? { and: [{ column: "id", method: "inArray", value: props.ids }] }
        : undefined,
    );
    const vector = `[${props.embedding.join(",")}]`;
    const distance = sql<number>`${Table.embedding} <=> ${vector}::vector`;
    const byId = props.ids
      ? sql`${Table.id} = ANY(${sql.param(props.ids)}::uuid[])`
      : sql`TRUE`;
    const indexScope = props.embeddingIndex
      ? sql`${byId} AND ${Table.metadata}->>'embeddingIndex' = ${props.embeddingIndex}`
      : sql`${byId} AND ${Table.metadata}->>'embeddingIndex' IS NULL`;
    // Scoped IDs already come from visible links in this read snapshot.
    // In a global search, reject orphaned candidates before ranking their text.
    if (!props.ids) {
      await this.ownership?.track(this.db);
    }
    const scope = and(
      activeRecord(Table),
      indexScope,
      props.ids
        ? undefined
        : (this.ownership?.visible(Table.id, false) ?? sql`false`),
      props.excludeIds?.length
        ? sql`NOT (${Table.id} = ANY(${sql.param(props.excludeIds)}::uuid[]))`
        : undefined,
    );
    if (props.materialized) {
      const rows = await this.db.execute(sql`WITH candidates AS MATERIALIZED (
        SELECT id, text, chunk_index AS "chunkIndex", metadata, embedding FROM ${Table}
        WHERE ${scope}
      ) SELECT id, text, "chunkIndex", metadata, (embedding <=> ${vector}::vector) AS distance,
        (1 - (embedding <=> ${vector}::vector)) AS similarity FROM candidates
        WHERE (1 - (embedding <=> ${vector}::vector)) >= ${props.minSimilarity ?? -1}
        ORDER BY embedding <=> ${vector}::vector LIMIT ${props.topK}`);
      return rows.map((row) => ({
        ...row,
        distance: Number(row.distance),
        similarity: Number(row.similarity),
      })) as {
        id: string;
        text: string;
        chunkIndex: number;
        metadata: Record<string, unknown>;
        distance: number;
        similarity: number;
      }[];
    }
    const rows = await this.db
      .select({
        id: Table.id,
        text: Table.text,
        chunkIndex: Table.chunkIndex,
        metadata: Table.metadata,
        distance,
        similarity: sql<number>`1 - (${distance})`,
      })
      .from(Table)
      .where(
        sql`${scope} AND (1 - (${distance})) >= ${props.minSimilarity ?? -1}`,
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
