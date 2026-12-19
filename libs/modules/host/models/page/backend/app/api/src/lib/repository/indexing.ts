import { randomUUID } from "node:crypto";
import { trackRepositoryRead } from "@sps/shared-backend-api";
import {
  and,
  asc,
  count,
  eq,
  gt,
  inArray,
  isNotNull,
  isNull,
  lte,
  ne,
  or,
  sql,
} from "drizzle-orm";
import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";
import {
  PageIndexingDocument,
  PageIndexingScan,
} from "@sps/host/models/page/backend/repository/database";

export type IndexingDocument = Omit<
  typeof PageIndexingDocument.$inferSelect,
  "origin"
>;
export type IndexingSummary = NonNullable<
  typeof PageIndexingScan.$inferSelect.summary
>;

export interface IIndexingLease {
  id: string;
  baselined: boolean;
  retryAt: Date | null;
}

interface ISaveProgress {
  documents?: IndexingDocument[];
  summary?: IndexingSummary;
  retryAt?: Date | null;
  completed?: { scanId: string; scheduledDate?: string };
}

// A lease fences all writes, including the result of an external request.
// Each network batch renews it before performing its bounded requests.
const leaseEnd = sql`clock_timestamp() + interval '90 seconds'`;

export class IndexingRepository {
  constructor(
    private readonly db: PostgresJsDatabase,
    private readonly origin: string,
  ) {}

  async state() {
    await trackRepositoryRead(PageIndexingScan, this.db);
    const [state] = await this.db
      .select()
      .from(PageIndexingScan)
      .where(eq(PageIndexingScan.origin, this.origin));
    const pending = and(
      eq(PageIndexingDocument.origin, this.origin),
      isNotNull(PageIndexingDocument.observedHash),
      sql`${PageIndexingDocument.observedHash} IS DISTINCT FROM ${PageIndexingDocument.referenceHash}`,
    );
    await trackRepositoryRead(PageIndexingDocument, this.db);
    const [amount] = await this.db
      .select({ count: count() })
      .from(PageIndexingDocument)
      .where(pending);
    await trackRepositoryRead(PageIndexingDocument, this.db);
    const paths = await this.db
      .select({ pathname: PageIndexingDocument.pathname })
      .from(PageIndexingDocument)
      .where(pending)
      .orderBy(asc(PageIndexingDocument.pathname))
      .limit(50);
    return {
      state,
      pending: amount.count,
      paths: paths.map(({ pathname }) => pathname),
    };
  }

  async claim(
    version: number,
    scheduledDate?: string,
  ): Promise<IIndexingLease | undefined> {
    return this.db.transaction(async (tx) => {
      await tx
        .insert(PageIndexingScan)
        .values({ origin: this.origin, version })
        .onConflictDoNothing();
      const id = randomUUID();
      const rows = await tx
        .update(PageIndexingScan)
        .set({ leaseId: id, leaseUntil: leaseEnd })
        .where(
          and(
            eq(PageIndexingScan.origin, this.origin),
            or(
              isNull(PageIndexingScan.leaseUntil),
              lte(PageIndexingScan.leaseUntil, sql`clock_timestamp()`),
            ),
            scheduledDate
              ? or(
                  ne(PageIndexingScan.version, version),
                  isNull(PageIndexingScan.scheduledDate),
                  ne(PageIndexingScan.scheduledDate, scheduledDate),
                )
              : undefined,
          ),
        )
        .returning();
      const state = rows[0];
      if (!state) {
        return;
      }
      if (state.version !== version) {
        await tx
          .delete(PageIndexingDocument)
          .where(eq(PageIndexingDocument.origin, this.origin));
        await tx
          .update(PageIndexingScan)
          .set({ version, baselined: false, scheduledDate: null })
          .where(eq(PageIndexingScan.origin, this.origin));
      }
      return {
        id,
        baselined: state.version === version && state.baselined,
        retryAt: state.retryAt,
      };
    });
  }

  async documents(paths: string[]): Promise<IndexingDocument[]> {
    if (!paths.length) {
      return [];
    }
    await trackRepositoryRead(PageIndexingDocument, this.db);
    return this.db
      .select()
      .from(PageIndexingDocument)
      .where(
        and(
          eq(PageIndexingDocument.origin, this.origin),
          inArray(PageIndexingDocument.pathname, paths),
        ),
      );
  }

  async save(lease: IIndexingLease, progress: ISaveProgress = {}) {
    await this.db.transaction(async (tx) => {
      const [row] = await tx
        .update(PageIndexingScan)
        .set({
          leaseUntil: leaseEnd,
          ...(progress.summary && { summary: progress.summary }),
          ...(progress.retryAt !== undefined && { retryAt: progress.retryAt }),
          ...(progress.completed && {
            baselined: true,
            ...(progress.completed.scheduledDate && {
              scheduledDate: progress.completed.scheduledDate,
            }),
          }),
        })
        .where(
          and(
            eq(PageIndexingScan.origin, this.origin),
            eq(PageIndexingScan.leaseId, lease.id),
            gt(PageIndexingScan.leaseUntil, sql`clock_timestamp()`),
          ),
        )
        .returning({ origin: PageIndexingScan.origin });
      if (!row) {
        throw new Error("IndexNow lease expired");
      }
      if (progress.documents?.length) {
        await tx
          .insert(PageIndexingDocument)
          .values(
            progress.documents.map((document) => ({
              ...document,
              origin: this.origin,
            })),
          )
          .onConflictDoUpdate({
            target: [
              PageIndexingDocument.origin,
              PageIndexingDocument.pathname,
            ],
            set: {
              observedHash: sql`excluded.observed_hash`,
              referenceHash: sql`excluded.reference_hash`,
              baselinePending: sql`excluded.baseline_pending`,
              scanId: sql`excluded.scan_id`,
            },
          });
      }
      if (progress.completed) {
        await tx
          .delete(PageIndexingDocument)
          .where(
            and(
              eq(PageIndexingDocument.origin, this.origin),
              ne(PageIndexingDocument.scanId, progress.completed.scanId),
            ),
          );
      }
    });
  }

  async release(lease: IIndexingLease) {
    await this.db
      .update(PageIndexingScan)
      .set({ leaseId: null, leaseUntil: null })
      .where(
        and(
          eq(PageIndexingScan.origin, this.origin),
          eq(PageIndexingScan.leaseId, lease.id),
        ),
      );
  }
}
