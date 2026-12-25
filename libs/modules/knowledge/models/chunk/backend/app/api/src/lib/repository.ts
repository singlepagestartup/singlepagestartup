import "reflect-metadata";
import { injectFromBase, injectable } from "inversify";
import {
  activeRecord,
  DatabaseRepository,
  trackRepositoryRead,
} from "@sps/shared-backend-api";
import { Table } from "@sps/knowledge/models/chunk/backend/repository/database";
import { and, eq, sql } from "drizzle-orm";

@injectable()
@injectFromBase()
export class Repository extends DatabaseRepository<typeof Table> {
  async lock(id: string) {
    await trackRepositoryRead(Table, this.db, {
      and: [{ column: "id", method: "eq", value: id }],
    });
    await this.db
      .select({ id: Table.id })
      .from(Table)
      .where(eq(Table.id, id))
      .for("update");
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
    ids: string[];
    embedding: number[];
    topK: number;
    minSimilarity?: number;
    embeddingIndex?: string;
  }) {
    if (!props.ids.length) return [];
    await trackRepositoryRead(Table, this.db, {
      and: [{ column: "id", method: "inArray", value: props.ids }],
    });
    const vector = `[${props.embedding.join(",")}]`;
    const scope = and(
      activeRecord(Table),
      sql`${Table.id} = ANY(${sql.param(props.ids)}::uuid[])`,
      props.embeddingIndex
        ? sql`${Table.metadata}->>'embeddingIndex' = ${props.embeddingIndex}`
        : sql`${Table.metadata}->>'embeddingIndex' IS NULL`,
    );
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
}
