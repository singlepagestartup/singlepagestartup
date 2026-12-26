import { trackRepositoryRead } from "@sps/shared-backend-api";
import { randomUUID } from "node:crypto";
import { and, eq, gt, inArray, isNull, lte, ne, or, sql } from "drizzle-orm";
import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";
import {
  PageSearchDocument,
  PageSearchScan,
} from "@sps/host/models/page/backend/repository/database";

type SearchDocument = Omit<typeof PageSearchDocument.$inferInsert, "scanId">;
type SearchScan = typeof PageSearchScan.$inferSelect;

interface IApplyBatch {
  scan: SearchScan;
  cursor: SearchScan["cursor"];
  documents: SearchDocument[];
  revoked: string[];
  failed: boolean;
  complete: boolean;
}

interface ISearchCandidates extends Record<string, unknown> {
  candidates: { pathname: string; language: string }[];
  partial: boolean;
}

const candidateLimit = 12;

export class SearchRepository {
  private initialized = false;

  constructor(private readonly db: PostgresJsDatabase) {}

  async candidates(terms: string[]): Promise<ISearchCandidates> {
    await trackRepositoryRead(PageSearchDocument, this.db);
    await trackRepositoryRead(PageSearchScan, this.db);
    const query = sql`ARRAY[${sql.join(
      terms.map((term) => sql`${term}`),
      sql`, `,
    )}]::text[]`;
    const score = sql`(
      SELECT sum(
        (${PageSearchDocument.titleTerms} @> ARRAY[term])::int * 4 +
        (${PageSearchDocument.pathTerms} @> ARRAY[term])::int * 2 +
        (${PageSearchDocument.bodyTerms} @> ARRAY[term])::int
      )
      FROM unnest(${query}) AS word(term)
    )`;
    const [result] = await this.db.execute<ISearchCandidates>(sql`
      SELECT
        coalesce((
          SELECT jsonb_agg(
            jsonb_build_object('pathname', matches.pathname, 'language', matches.language)
            ORDER BY matches.score DESC, matches.pathname
          )
          FROM (
            SELECT ${PageSearchDocument.pathname} AS pathname,
                   ${PageSearchDocument.language} AS language,
                   ${score} AS score
            FROM ${PageSearchDocument}
            WHERE ${PageSearchDocument.terms} && ${query}
            ORDER BY score DESC, pathname
            LIMIT ${candidateLimit}
          ) AS matches
        ), '[]'::jsonb) AS candidates,
        coalesce((
          SELECT ${PageSearchScan.partial}
          FROM ${PageSearchScan}
          WHERE ${PageSearchScan.id}
        ), true) AS partial
    `);
    return result;
  }

  async claim(): Promise<SearchScan | undefined> {
    if (!this.initialized) {
      await this.db.insert(PageSearchScan).values({}).onConflictDoNothing();
      this.initialized = true;
    }
    const [scan] = await this.db
      .update(PageSearchScan)
      .set({
        leaseId: randomUUID(),
        leaseUntil: sql`clock_timestamp() + interval '45 seconds'`,
      })
      .where(
        and(
          eq(PageSearchScan.id, true),
          lte(PageSearchScan.nextAt, sql`clock_timestamp()`),
          or(
            isNull(PageSearchScan.leaseUntil),
            lte(PageSearchScan.leaseUntil, sql`clock_timestamp()`),
          ),
        ),
      )
      .returning();
    return scan;
  }

  async applyBatch({
    scan,
    cursor,
    documents,
    revoked,
    failed,
    complete,
  }: IApplyBatch) {
    await this.db.transaction(async (tx) => {
      const hadFailures = scan.failed || failed;
      const [updated] = await tx
        .update(PageSearchScan)
        .set({
          cursor,
          leaseId: null,
          leaseUntil: null,
          failed: !complete && hadFailures,
          partial: hadFailures || (scan.partial && !complete),
          scanId: complete ? randomUUID() : scan.scanId,
          nextAt: complete
            ? sql`clock_timestamp() + interval '5 minutes'`
            : sql`clock_timestamp()`,
        })
        .where(
          and(
            eq(PageSearchScan.id, true),
            eq(PageSearchScan.leaseId, scan.leaseId!),
            gt(PageSearchScan.leaseUntil, sql`clock_timestamp()`),
          ),
        )
        .returning({ id: PageSearchScan.id });
      if (!updated) {
        return;
      }

      if (documents.length) {
        await tx
          .insert(PageSearchDocument)
          .values(
            documents.map((document) => ({ ...document, scanId: scan.scanId })),
          )
          .onConflictDoUpdate({
            target: [PageSearchDocument.language, PageSearchDocument.pathname],
            set: {
              titleTerms: sql`excluded.title_terms`,
              pathTerms: sql`excluded.path_terms`,
              bodyTerms: sql`excluded.body_terms`,
              scanId: scan.scanId,
            },
          });
      }
      if (revoked.length) {
        await tx
          .delete(PageSearchDocument)
          .where(inArray(PageSearchDocument.pathname, revoked));
      }
      if (complete && !hadFailures) {
        await tx
          .delete(PageSearchDocument)
          .where(ne(PageSearchDocument.scanId, scan.scanId));
      }
    });
  }

  async retry(scan: SearchScan) {
    await this.db
      .update(PageSearchScan)
      .set({
        leaseId: null,
        leaseUntil: null,
        partial: true,
        nextAt: sql`clock_timestamp() + interval '30 seconds'`,
      })
      .where(
        and(
          eq(PageSearchScan.id, true),
          eq(PageSearchScan.leaseId, scan.leaseId!),
        ),
      );
  }
}
