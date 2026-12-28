import "reflect-metadata";
import {
  and,
  eq,
  count,
  countDistinct,
  getTableColumns,
  desc,
  inArray,
  lt,
  notLike,
  or,
  sql,
} from "drizzle-orm";
import { injectFromBase, injectable } from "inversify";
import {
  activeRecord,
  DatabaseRepository,
  trackRepositoryRead,
  withConsistencyTransaction,
} from "@sps/shared-backend-api";
import { Table as Funnel } from "@sps/crm/models/funnel/backend/repository/database";
import { Table as FunnelTask } from "@sps/crm/relations/funnels-to-tasks/backend/repository/database";
import { Table as Task } from "@sps/crm/models/task/backend/repository/database";
import { STORE_EMPLOYEE_TRAINING_KEY_PREFIX } from "@sps/crm/models/task/sdk/model";
import {
  readPageCursor,
  type TFunnelKind,
} from "@sps/crm/models/funnel/sdk/model";
import { Table } from "@sps/ecommerce/relations/stores-to-crm-module-funnels/backend/repository/database";
import { Table as Store } from "@sps/ecommerce/models/store/backend/repository/database";
import { Table as OfferFunnel } from "@sps/ecommerce/relations/stores-to-products-to-crm-module-funnels/backend/repository/database";
import type { IListFunnels } from "@sps/ecommerce/relations/stores-to-crm-module-funnels/sdk/model";

@injectable()
@injectFromBase()
export class Repository extends DatabaseRepository<typeof Table> {
  transaction<T>(operation: () => Promise<T>) {
    return withConsistencyTransaction(this.db, operation);
  }
  private async trackScope(storeId?: string) {
    await Promise.all([
      trackRepositoryRead(
        Store,
        this.db,
        storeId
          ? {
              and: [{ column: "id", method: "eq", value: storeId }],
            }
          : undefined,
      ),
      trackRepositoryRead(Funnel, this.db),
      trackRepositoryRead(
        Table,
        this.db,
        storeId
          ? {
              and: [{ column: "storeId", method: "eq", value: storeId }],
            }
          : undefined,
      ),
    ]);
  }

  private activeStore() {
    return and(eq(Store.id, Table.storeId), activeRecord(Store));
  }

  private activeFunnel() {
    return and(eq(Funnel.id, Table.funnelId), activeRecord(Funnel));
  }

  async owner(
    storeId: string,
    search: { id: string } | { slug: string },
    lock = false,
  ) {
    await this.trackScope(storeId);
    const query = this.db
      .select(getTableColumns(Table))
      .from(Table)
      .innerJoin(Store, this.activeStore())
      .innerJoin(Funnel, this.activeFunnel())
      .where(
        and(
          activeRecord(Table),
          eq(Table.storeId, storeId),
          "id" in search
            ? eq(Table.funnelId, search.id)
            : eq(Table.slug, search.slug),
        ),
      );
    const [row] = await (lock
      ? query.for("share", { of: [Store, Table] })
      : query);
    return row;
  }
  async lockStore(id: string) {
    await trackRepositoryRead(Store, this.db, {
      and: [{ column: "id", method: "eq", value: id }],
    });
    const [row] = await this.db
      .select({ id: Store.id })
      .from(Store)
      .where(and(activeRecord(Store), eq(Store.id, id)))
      .for("key share");
    if (!row) throw new Error("Not Found error. Store does not exist");
  }
  async claim(storeId: string, funnelId: string, base: string) {
    for (let i = 1; ; i++) {
      const slug = i === 1 ? base : base + "-" + i;
      const [row] = await this.db
        .insert(Table)
        .values({ storeId, funnelId, slug })
        .onConflictDoNothing({ target: [Table.storeId, Table.slug] })
        .returning();
      if (row) return row;
    }
  }
  private read() {
    return this.db
      .select({ row: Funnel, storeId: Table.storeId, slug: Table.slug })
      .from(Table)
      .innerJoin(Store, this.activeStore())
      .innerJoin(Funnel, this.activeFunnel());
  }
  async storeTaskCount(storeId: string) {
    await Promise.all([
      this.trackScope(storeId),
      trackRepositoryRead(FunnelTask, this.db),
      trackRepositoryRead(Task, this.db),
    ]);
    const [row] = await this.db
      .select({ count: countDistinct(Task.id) })
      .from(Table)
      .innerJoin(
        FunnelTask,
        and(activeRecord(FunnelTask), eq(FunnelTask.funnelId, Table.funnelId)),
      )
      .innerJoin(Task, and(activeRecord(Task), eq(Task.id, FunnelTask.taskId)))
      .innerJoin(Store, this.activeStore())
      .innerJoin(Funnel, this.activeFunnel())
      .where(
        and(
          activeRecord(Table),
          eq(Table.storeId, storeId),
          eq(FunnelTask.variant, "primary"),
          notLike(Task.openingKey, `${STORE_EMPLOYEE_TRAINING_KEY_PREFIX}%`),
        ),
      );
    return row.count;
  }

  async taskScopes(criteria: {
    primaryOnly?: boolean;
    taskIds?: string[];
    storeId?: string;
    funnelId?: string;
  }) {
    await Promise.all([
      trackRepositoryRead(FunnelTask, this.db),
      trackRepositoryRead(Task, this.db),
      this.trackScope(criteria.storeId),
    ]);
    return this.db
      .select({
        taskId: FunnelTask.taskId,
        funnelId: Table.funnelId,
        storeId: Table.storeId,
      })
      .from(FunnelTask)
      .innerJoin(Task, and(activeRecord(Task), eq(Task.id, FunnelTask.taskId)))
      .innerJoin(
        Table,
        and(activeRecord(Table), eq(Table.funnelId, FunnelTask.funnelId)),
      )
      .innerJoin(Store, this.activeStore())
      .innerJoin(Funnel, this.activeFunnel())
      .where(
        and(
          activeRecord(FunnelTask),
          criteria.primaryOnly ? eq(FunnelTask.variant, "primary") : undefined,
          criteria.taskIds
            ? inArray(FunnelTask.taskId, criteria.taskIds)
            : undefined,
          criteria.storeId ? eq(Table.storeId, criteria.storeId) : undefined,
          criteria.funnelId ? eq(Table.funnelId, criteria.funnelId) : undefined,
        ),
      );
  }

  async list(input: IListFunnels) {
    const limit = input.limit ?? 50;
    const predicates = [activeRecord(Table), eq(Table.storeId, input.storeId)];
    if (input.kind) {
      predicates.push(eq(Funnel.kind, input.kind));
    }

    if (input.search) {
      predicates.push(
        sql`(strpos(lower(${Funnel.name}), lower(${input.search})) > 0 or strpos(lower(${Table.slug}), lower(${input.search})) > 0)`,
      );
    }

    const matches = and(...predicates);
    if (input.cursor) {
      const position = readPageCursor(input.cursor);
      predicates.push(
        or(
          lt(Funnel.updatedAt, position.updatedAt),
          and(
            eq(Funnel.updatedAt, position.updatedAt),
            lt(Funnel.id, position.id),
          ),
        )!,
      );
    }

    await this.trackScope(input.storeId);
    const [rows, [summary]] = await Promise.all([
      this.read()
        .where(and(...predicates))
        .orderBy(desc(Funnel.updatedAt), desc(Funnel.id))
        .limit(limit + 1)
        .offset(input.offset ?? 0),
      this.db
        .select({ total: count() })
        .from(this.read().where(matches).as("visible_funnels")),
    ]);
    return { rows, total: summary.total };
  }

  async candidates(storeId: string, kind: TFunnelKind) {
    await this.trackScope(storeId);
    const rows = await this.read().where(
      and(
        activeRecord(Table),
        eq(Table.storeId, storeId),
        eq(Funnel.kind, kind),
      ),
    );
    return rows;
  }

  async trainingFunnels(storeId: string) {
    await this.trackScope(storeId);
    const rows = await this.read()
      .where(and(activeRecord(Table), eq(Table.storeId, storeId)))
      .orderBy(desc(Funnel.updatedAt), desc(Funnel.id));
    return rows;
  }

  async productAssignments(funnelIds: string[]) {
    if (!funnelIds.length) return new Set<string>();
    await trackRepositoryRead(OfferFunnel, this.db, {
      and: [{ column: "funnelId", method: "inArray", value: funnelIds }],
    });
    const rows = await this.db
      .selectDistinct({ id: OfferFunnel.funnelId })
      .from(OfferFunnel)
      .where(
        and(
          activeRecord(OfferFunnel),
          inArray(OfferFunnel.funnelId, funnelIds),
        ),
      );
    return new Set(rows.map(({ id }) => id));
  }

  async candidatesForForm(formId: string) {
    await this.trackScope();
    const rows = await this.read().where(
      and(
        activeRecord(Table),
        eq(Funnel.kind, "consultation"),
        sql`jsonb_exists(${Funnel.bindings}->'formIds', ${formId})`,
      ),
    );
    return rows;
  }
}
