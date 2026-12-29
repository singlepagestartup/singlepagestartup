import "reflect-metadata";
import { injectFromBase, injectable } from "inversify";
import {
  activeRecord,
  DatabaseRepository,
  type IReadProjection,
  trackRepositoryRead,
  withConsistencyTransaction,
} from "@sps/shared-backend-api";
import {
  and,
  asc,
  desc,
  eq,
  gt,
  isNull,
  inArray,
  lt,
  lte,
  notLike,
  or,
  sql,
} from "drizzle-orm";
import { Table } from "@sps/crm/models/task/backend/repository/database";
import {
  readPageCursor,
  updatedPage,
  type IPageInput,
} from "@sps/crm/models/funnel/sdk/model";
import {
  STORE_EMPLOYEE_TRAINING_KEY_PREFIX,
  type TTaskStatus,
} from "@sps/crm/models/task/sdk/model";

interface ITaskQuery extends IPageInput {
  stageId?: string;
  current?: boolean;
  status?: TTaskStatus;
  search?: string;
  overdue?: boolean;
}

@injectable()
@injectFromBase()
export class Repository extends DatabaseRepository<typeof Table> {
  // Conversation classification must survive archival and narrowed visibility.
  openingHistory(alias: string) {
    return this.scopedProjection(alias, undefined, true, null, {
      id: Table.id,
      openingKey: Table.openingKey,
    }) as unknown as IReadProjection<
      Pick<typeof Table.$inferSelect, "id" | "openingKey">
    >;
  }

  transaction<T>(operation: () => Promise<T>) {
    return withConsistencyTransaction(this.db, operation);
  }

  async lockOpening(storeId: string, openingKey: string) {
    const key = `crm:open:${storeId}:${openingKey}`;
    await this.db.execute(
      sql`select pg_advisory_xact_lock(hashtextextended(${key}, 0))`,
    );
  }

  async scoped({ taskId }: { taskId: string }, lock = false) {
    await trackRepositoryRead(Table, this.db, {
      and: [{ column: "id", method: "eq", value: taskId }],
    });
    const query = this.db
      .select()
      .from(Table)
      .where(and(activeRecord(Table), eq(Table.id, taskId)));
    if (lock) {
      const [row] = await query.for("update");
      return row;
    }

    const [row] = await query;
    return row;
  }

  async list(
    input: ITaskQuery,
    now: Date,
    ids: string[],
    matchingSearchIds: string[],
  ) {
    const limit = input.limit ?? 50;
    const predicates = [
      inArray(Table.id, ids),
      notLike(Table.openingKey, `${STORE_EMPLOYEE_TRAINING_KEY_PREFIX}%`),
    ];
    if (input.stageId) {
      predicates.push(eq(Table.stageId, input.stageId));
    }
    if (input.current) {
      predicates.push(
        or(eq(Table.status, "active"), eq(Table.status, "waiting"))!,
      );
    }
    if (input.status) {
      predicates.push(eq(Table.status, input.status));
    }
    if (input.search) {
      const needle = input.search.toLowerCase();
      predicates.push(
        or(
          sql`position(${needle} in lower(${Table.stageId})) > 0`,
          sql`position(${needle} in ${Table.id}::text) > 0`,
          inArray(Table.id, matchingSearchIds),
        )!,
      );
    }
    if (input.overdue === true) {
      predicates.push(lte(Table.deadlineAt, now));
    }
    if (input.overdue === false) {
      predicates.push(or(isNull(Table.deadlineAt), gt(Table.deadlineAt, now))!);
    }
    if (input.cursor) {
      const position = readPageCursor(input.cursor);
      predicates.push(
        or(
          lt(Table.updatedAt, position.updatedAt),
          and(
            eq(Table.updatedAt, position.updatedAt),
            lt(Table.id, position.id),
          ),
        )!,
      );
    }

    await trackRepositoryRead(Table, this.db);
    const rows = await this.db
      .select()
      .from(Table)
      .where(and(activeRecord(Table), ...predicates))
      .orderBy(desc(Table.updatedAt), desc(Table.id))
      .limit(limit + 1);
    return updatedPage(rows, limit);
  }

  async due(ids: string[], limit: number, now: Date) {
    await trackRepositoryRead(Table, this.db);
    return this.db
      .select()
      .from(Table)
      .where(
        and(
          activeRecord(Table),
          inArray(Table.id, ids),
          eq(Table.status, "waiting"),
          lte(Table.nextActionAt, now),
        ),
      )
      .orderBy(asc(Table.nextActionAt), asc(Table.id))
      .limit(limit);
  }

  async dueForWorker(limit: number, now: Date) {
    await trackRepositoryRead(Table, this.db);
    return this.db
      .select()
      .from(Table)
      .where(
        and(
          activeRecord(Table),
          eq(Table.status, "waiting"),
          lte(Table.nextActionAt, now),
        ),
      )
      .orderBy(asc(Table.nextActionAt), asc(Table.id))
      .limit(limit);
  }

  async open(data: typeof Table.$inferInsert) {
    const [task] = await this.db.insert(Table).values(data).returning();
    return task;
  }

  async revise(id: string, data: Partial<typeof Table.$inferInsert>) {
    const [task] = await this.db
      .update(Table)
      .set(data)
      .where(and(activeRecord(Table), eq(Table.id, id)))
      .returning();
    return task;
  }
}
