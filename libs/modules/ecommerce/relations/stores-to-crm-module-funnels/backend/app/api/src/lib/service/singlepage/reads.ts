import {
  and,
  eq,
  count,
  countDistinct,
  exists,
  desc,
  inArray,
  lt,
  notLike,
  or,
  sql,
} from "drizzle-orm";
import { STORE_EMPLOYEE_TRAINING_KEY_PREFIX } from "@sps/crm/models/task/sdk/model";
import {
  readPageCursor,
  type TFunnelKind,
} from "@sps/crm/models/funnel/sdk/model";
import type { IListFunnels } from "@sps/ecommerce/relations/stores-to-crm-module-funnels/sdk/model";

import type { Service as StoreFunnels } from "./index";

export class Service {
  private readonly sources;
  constructor(private readonly service: StoreFunnels) {
    this.sources = {
      store: service.module.store.readProjection("scope_stores"),
      funnel: service.modules.crm.funnel.readProjection("scope_funnels"),
      link: service.readProjection("scope_links"),
      funnelTask:
        service.modules.crm.funnelsToTasks.readProjection("scope_funnel_tasks"),
      task: service.modules.crm.task.readProjection("scope_tasks"),
      offerFunnel:
        service.module.storesToProductsToCrmModuleFunnels.readProjection(
          "scope_product_funnels",
        ),
    };
  }
  private async trackScope(storeId?: string) {
    await Promise.all([
      this.sources.store.track(
        storeId
          ? { and: [{ column: "id", method: "eq", value: storeId }] }
          : undefined,
      ),
      this.sources.funnel.track(),
      this.sources.link.track(
        storeId
          ? { and: [{ column: "storeId", method: "eq", value: storeId }] }
          : undefined,
      ),
    ]);
  }
  async owner(
    storeId: string,
    search: { id: string } | { slug: string },
    lock = false,
  ) {
    if (lock && !(await this.lockVisibleStore(storeId, "share")))
      return undefined;
    await this.trackScope(storeId);
    const query = this.service.readQueries
      .select()
      .from(this.sources.link.records)
      .where(
        and(
          exists(
            this.service.readQueries
              .select({ id: this.sources.store.records.id })
              .from(this.sources.store.records)
              .where(
                eq(
                  this.sources.store.records.id,
                  this.sources.link.records.storeId,
                ),
              ),
          ),
          exists(
            this.service.readQueries
              .select({ id: this.sources.funnel.records.id })
              .from(this.sources.funnel.records)
              .where(
                eq(
                  this.sources.funnel.records.id,
                  this.sources.link.records.funnelId,
                ),
              ),
          ),
          eq(this.sources.link.records.storeId, storeId),
          "id" in search
            ? eq(this.sources.link.records.funnelId, search.id)
            : eq(this.sources.link.records.slug, search.slug),
        ),
      );
    const [row] = await (lock ? query.for("share") : query);
    return row;
  }
  async lockStore(id: string, mode: "share" | "key share" = "key share") {
    if (!(await this.lockVisibleStore(id, mode)))
      throw new Error("Not Found error. Store does not exist");
  }

  private async lockVisibleStore(id: string, mode: "share" | "key share") {
    await this.sources.store.track({
      and: [{ column: "id", method: "eq", value: id }],
    });
    const [row] = await this.service.readQueries
      .select({ id: this.sources.store.records.id })
      .from(this.sources.store.records)
      .where(eq(this.sources.store.records.id, id))
      .for(mode);
    return row;
  }
  private read() {
    return this.service.readQueries
      .select({
        row: {
          id: this.sources.funnel.records.id,
          name: this.sources.funnel.records.name,
          createdAt: this.sources.funnel.records.createdAt,
          updatedAt: this.sources.funnel.records.updatedAt,
          kind: this.sources.funnel.records.kind,
          definition: this.sources.funnel.records.definition,
          bindings: this.sources.funnel.records.bindings,
          revision: this.sources.funnel.records.revision,
          deletedAt: this.sources.funnel.records.deletedAt,
        },
        storeId: this.sources.link.records.storeId,
        slug: this.sources.link.records.slug,
      })
      .from(this.sources.link.records)
      .innerJoin(
        this.sources.store.records,
        eq(this.sources.store.records.id, this.sources.link.records.storeId),
      )
      .innerJoin(
        this.sources.funnel.records,
        eq(this.sources.funnel.records.id, this.sources.link.records.funnelId),
      );
  }
  async storeTaskCount(storeId: string) {
    await Promise.all([
      this.trackScope(storeId),
      this.sources.funnelTask.track(),
      this.sources.task.track(),
    ]);
    const [row] = await this.service.readQueries
      .select({ count: countDistinct(this.sources.task.records.id) })
      .from(this.sources.link.records)
      .innerJoin(
        this.sources.funnelTask.records,
        eq(
          this.sources.funnelTask.records.funnelId,
          this.sources.link.records.funnelId,
        ),
      )
      .innerJoin(
        this.sources.task.records,
        eq(
          this.sources.task.records.id,
          this.sources.funnelTask.records.taskId,
        ),
      )
      .innerJoin(
        this.sources.store.records,
        eq(this.sources.store.records.id, this.sources.link.records.storeId),
      )
      .innerJoin(
        this.sources.funnel.records,
        eq(this.sources.funnel.records.id, this.sources.link.records.funnelId),
      )
      .where(
        and(
          eq(this.sources.link.records.storeId, storeId),
          eq(this.sources.funnelTask.records.variant, "primary"),
          notLike(
            this.sources.task.records.openingKey,
            `${STORE_EMPLOYEE_TRAINING_KEY_PREFIX}%`,
          ),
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
      this.sources.funnelTask.track(),
      this.sources.task.track(),
      this.trackScope(criteria.storeId),
    ]);
    return this.service.readQueries
      .select({
        taskId: this.sources.funnelTask.records.taskId,
        funnelId: this.sources.link.records.funnelId,
        storeId: this.sources.link.records.storeId,
      })
      .from(this.sources.funnelTask.records)
      .innerJoin(
        this.sources.task.records,
        eq(
          this.sources.task.records.id,
          this.sources.funnelTask.records.taskId,
        ),
      )
      .innerJoin(
        this.sources.link.records,
        eq(
          this.sources.link.records.funnelId,
          this.sources.funnelTask.records.funnelId,
        ),
      )
      .innerJoin(
        this.sources.store.records,
        eq(this.sources.store.records.id, this.sources.link.records.storeId),
      )
      .innerJoin(
        this.sources.funnel.records,
        eq(this.sources.funnel.records.id, this.sources.link.records.funnelId),
      )
      .where(
        and(
          criteria.primaryOnly
            ? eq(this.sources.funnelTask.records.variant, "primary")
            : undefined,
          criteria.taskIds
            ? inArray(this.sources.funnelTask.records.taskId, criteria.taskIds)
            : undefined,
          criteria.storeId
            ? eq(this.sources.link.records.storeId, criteria.storeId)
            : undefined,
          criteria.funnelId
            ? eq(this.sources.link.records.funnelId, criteria.funnelId)
            : undefined,
        ),
      );
  }

  async list(input: IListFunnels) {
    const limit = input.limit ?? 50;
    const predicates = [eq(this.sources.link.records.storeId, input.storeId)];
    if (input.kind) {
      predicates.push(eq(this.sources.funnel.records.kind, input.kind));
    }

    if (input.search) {
      predicates.push(
        sql`(strpos(lower(${this.sources.funnel.records.name}), lower(${input.search})) > 0 or strpos(lower(${this.sources.link.records.slug}), lower(${input.search})) > 0)`,
      );
    }

    const matches = and(...predicates);
    if (input.cursor) {
      const position = readPageCursor(input.cursor);
      predicates.push(
        or(
          lt(this.sources.funnel.records.updatedAt, position.updatedAt),
          and(
            eq(this.sources.funnel.records.updatedAt, position.updatedAt),
            lt(this.sources.funnel.records.id, position.id),
          ),
        )!,
      );
    }

    await this.trackScope(input.storeId);
    const [rows, [summary]] = await Promise.all([
      this.read()
        .where(and(...predicates))
        .orderBy(
          desc(this.sources.funnel.records.updatedAt),
          desc(this.sources.funnel.records.id),
        )
        .limit(limit + 1)
        .offset(input.offset ?? 0),
      this.service.readQueries
        .select({ total: count() })
        .from(this.read().where(matches).as("visible_funnels")),
    ]);
    return { rows, total: summary.total };
  }

  async candidates(storeId: string, kind: TFunnelKind) {
    await this.trackScope(storeId);
    const rows = await this.read().where(
      and(
        eq(this.sources.link.records.storeId, storeId),
        eq(this.sources.funnel.records.kind, kind),
      ),
    );
    return rows;
  }

  async productAssignments(funnelIds: string[]) {
    if (!funnelIds.length) return new Set<string>();
    await this.sources.offerFunnel.track({
      and: [{ column: "funnelId", method: "inArray", value: funnelIds }],
    });
    const rows = await this.service.readQueries
      .selectDistinct({ id: this.sources.offerFunnel.records.funnelId })
      .from(this.sources.offerFunnel.records)
      .where(
        and(inArray(this.sources.offerFunnel.records.funnelId, funnelIds)),
      );
    return new Set(rows.map(({ id }) => id));
  }

  async candidatesForForm(formId: string) {
    await this.trackScope();
    const rows = await this.read().where(
      and(
        eq(this.sources.funnel.records.kind, "consultation"),
        sql`jsonb_exists(${this.sources.funnel.records.bindings}->'formIds', ${formId})`,
      ),
    );
    return rows;
  }
}
